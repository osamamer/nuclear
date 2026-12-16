import type { ArtistRef, Track, TrackRef } from '@nuclearplayer/model';

import {
  matchesBlacklistRule,
  useBlacklistStore,
} from '../../stores/blacklistStore';
import { trackRefToTrack } from '../../utils/trackRefToTrack';
import { discoveryHost } from '../discoveryHost';
import { metadataHost } from '../metadataHost';
import { providersHost } from '../providersHost';
import { fillMissingArtwork } from './artworkLookup';
import {
  activeMetadataProvider,
  fetchRelated,
  mapWithConcurrency,
  supportsRelatedDiscovery,
  weightedSample,
  withTimeout,
  type DiscoverPick,
} from './discoverEngine';
import type { TasteArtist, TasteProfile } from './tasteProfile';
import { normalizeName, songKeysOf } from './trackKeys';

export const EXPLORE_PICKS = 12;

const SEED_POOL_SIZE = 30;
const SEED_COUNT = 7;
const CANDIDATE_LIMIT = 20;
const TOP_TRACK_DEPTH = 10;
const LIBRARY_ARTIST_FACTOR = 0.6;
const CONTEXT_TRACKS = 10;
const PROVIDER_LIMIT = 40;
const ARTWORK_TIMEOUT_MS = 8000;

export const isSparseExplore = (result: ExploreResult | undefined) =>
  result?.status === 'ready' && result.picks.length < EXPLORE_PICKS / 2;

export type ExploreResult = {
  status: 'ready' | 'noTaste' | 'noSource';
  picks: DiscoverPick[];
  shownSongKeys: string[];
};

type ExploreOptions = {
  profile: TasteProfile;
  shownSongKeys?: string[];
  random?: () => number;
};

type Candidate = {
  artist: ArtistRef;
  score: number;
  because: string[];
};

export const songKeysOfTrack = (track: Track): string[] =>
  songKeysOf(
    track.artists.map((artist) => artist.name),
    track.title,
  );

export const createFreshnessCheck = (
  profile: TasteProfile,
  shown: Set<string>,
) => {
  const { rules } = useBlacklistStore.getState();
  return (track: Track): boolean =>
    songKeysOfTrack(track).every(
      (key) => !profile.knownSongKeys.has(key) && !shown.has(key),
    ) &&
    track.artists.every(({ name }) => {
      const key = normalizeName(name);
      return (
        !profile.heavyRotationKeys.has(key) &&
        !profile.rejectedArtistKeys.has(key)
      );
    }) &&
    !rules.some((rule) => matchesBlacklistRule(rule, track));
};

const collectCandidates = (
  relatedBySeed: { seed: TasteArtist; related: ArtistRef[] }[],
  profile: TasteProfile,
  random: () => number,
): Candidate[][] => {
  const candidates = new Map<string, Candidate>();
  relatedBySeed.forEach(({ seed, related }) => {
    related.forEach((artist, rank) => {
      const key = normalizeName(artist.name);
      if (
        profile.heavyRotationKeys.has(key) ||
        profile.rejectedArtistKeys.has(key)
      ) {
        return;
      }
      const closeness = 1 - (rank / related.length) * 0.6;
      const familiarity = profile.knownArtistKeys.has(key)
        ? LIBRARY_ARTIST_FACTOR
        : 1;
      const candidate = candidates.get(key) ?? {
        artist,
        score: 0,
        because: [],
      };
      candidate.score += closeness * familiarity * (0.8 + random() * 0.4);
      candidate.because.push(seed.name);
      candidates.set(key, candidate);
    });
  });

  return relatedBySeed.map(({ seed }) =>
    [...candidates.values()]
      .filter((candidate) => candidate.because[0] === seed.name)
      .sort((first, second) => second.score - first.score),
  );
};

const interleave = <T>(groups: T[][]): T[] => {
  const longest = Math.max(0, ...groups.map((group) => group.length));
  return Array.from({ length: longest }, (_, round) =>
    groups.flatMap((group) => group.slice(round, round + 1)),
  ).flat();
};

const pickTracks = async (
  candidate: Candidate,
  providerId: string,
  isFresh: (track: Track) => boolean,
  random: () => number,
): Promise<DiscoverPick[]> => {
  const topTracks = await withTimeout<TrackRef[]>(
    metadataHost.fetchArtistTopTracks(candidate.artist.source.id, providerId),
    [],
  );
  const fresh = topTracks
    .slice(0, TOP_TRACK_DEPTH)
    .map(trackRefToTrack)
    .filter(isFresh)
    .map((track, rank) => ({ track, weight: 1 / (rank + 1) }));
  const count = Math.min(3, Math.ceil(fresh.length / 2));
  return weightedSample(fresh, ({ weight }) => weight, count, random).map(
    ({ track }) => ({ track, because: candidate.because }),
  );
};

const uniqueSongs = (picks: DiscoverPick[]): DiscoverPick[] => {
  const seen = new Set<string>();
  return picks.filter(({ track }) => {
    const keys = songKeysOfTrack(track);
    const isRepeat = keys.some((key) => seen.has(key));
    keys.forEach((key) => seen.add(key));
    return !isRepeat;
  });
};

const exploreRelated = async (
  providerId: string,
  profile: TasteProfile,
  isFresh: (track: Track) => boolean,
  random: () => number,
): Promise<DiscoverPick[]> => {
  const playedKeys = new Set(
    profile.playedArtists.map(({ name }) => normalizeName(name)),
  );
  const pool = [
    ...profile.playedArtists,
    ...profile.artists.filter(
      ({ name }) =>
        profile.playedArtists.length < SEED_COUNT &&
        !playedKeys.has(normalizeName(name)),
    ),
  ].slice(0, SEED_POOL_SIZE);
  const seeds = weightedSample(
    pool,
    ({ weight }) => Math.sqrt(Math.max(weight, 0.01)),
    SEED_COUNT,
    random,
  );
  const relatedBySeed = await mapWithConcurrency(seeds, (seed) =>
    fetchRelated(seed, providerId),
  );
  const candidates = interleave(
    collectCandidates(relatedBySeed, profile, random),
  ).slice(0, CANDIDATE_LIMIT);
  const picks = await mapWithConcurrency(candidates, (candidate) =>
    pickTracks(candidate, providerId, isFresh, random),
  );
  return interleave(picks);
};

const exploreWithDiscoveryProvider = async (
  profile: TasteProfile,
  isFresh: (track: Track) => boolean,
  random: () => number,
): Promise<DiscoverPick[]> => {
  const context = weightedSample(
    profile.familiarTracks,
    () => 1,
    CONTEXT_TRACKS,
    random,
  );
  const tracks = await withTimeout(
    discoveryHost.getRecommendations(context, {
      variety: 0.7,
      limit: PROVIDER_LIMIT,
    }),
    [],
    20_000,
  );
  return tracks.filter(isFresh).map((track) => ({ track, because: [] }));
};

export const explore = async ({
  profile,
  shownSongKeys = [],
  random = Math.random,
}: ExploreOptions): Promise<ExploreResult> => {
  if (profile.artists.length === 0) {
    return { status: 'noTaste', picks: [], shownSongKeys };
  }

  const metadataProvider = activeMetadataProvider();
  const hasDiscoveryProvider = Boolean(
    providersHost.get(providersHost.getActive('discovery'), 'discovery'),
  );
  const canUseRelated = supportsRelatedDiscovery(metadataProvider);
  if (!canUseRelated && !hasDiscoveryProvider) {
    return { status: 'noSource', picks: [], shownSongKeys };
  }

  const findPicks = async (shown: string[]) => {
    const isFresh = createFreshnessCheck(profile, new Set(shown));
    const found =
      canUseRelated && metadataProvider
        ? await exploreRelated(metadataProvider.id, profile, isFresh, random)
        : await exploreWithDiscoveryProvider(profile, isFresh, random);
    return uniqueSongs(found).slice(0, EXPLORE_PICKS);
  };

  const unseen = await findPicks(shownSongKeys);
  const startsOver = unseen.length === 0 && shownSongKeys.length > 0;
  const found = startsOver ? await findPicks([]) : unseen;
  const tracks = await fillMissingArtwork(
    found.map(({ track }) => track),
    metadataProvider?.id,
    Date.now() + ARTWORK_TIMEOUT_MS,
  );
  const picks = found.map((pick, index) => ({
    ...pick,
    track: tracks[index],
  }));

  return {
    status: 'ready',
    picks,
    shownSongKeys: [
      ...(startsOver ? [] : shownSongKeys),
      ...picks.flatMap(({ track }) => songKeysOfTrack(track)),
    ],
  };
};
