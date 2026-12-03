import shuffle from 'lodash-es/shuffle';

import type { ArtistRef, Track, TrackRef } from '@nuclearplayer/model';

import { useQueueStore } from '../../stores/queueStore';
import { useSmartShuffleStore } from '../../stores/smartShuffleStore';
import { trackRefToTrack } from '../../utils/trackRefToTrack';
import { discoveryHost } from '../discoveryHost';
import { metadataHost } from '../metadataHost';
import { playbackManager } from '../playback';
import { providersHost } from '../providersHost';
import {
  activeMetadataProvider,
  fetchRelated,
  mapWithConcurrency,
  supportsRelatedDiscovery,
  weightedSample,
  withTimeout,
} from './discoverEngine';
import { createFreshnessCheck, songKeysOfTrack } from './explore';
import {
  buildTasteProfile,
  type TasteArtist,
  type TasteProfile,
} from './tasteProfile';
import { normalizeName } from './trackKeys';

export const SMART_SHUFFLE_EVERY = 3;
const MAX_RECOMMENDATIONS = 40;
const SEED_COUNT = 5;
const CANDIDATE_ARTISTS = 16;
const TOP_TRACK_DEPTH = 8;
const CONTEXT_TRACKS = 10;

const seedsFrom = (tracks: Track[]): TasteArtist[] => {
  const counts = new Map<string, TasteArtist>();
  tracks.forEach((track) => {
    const name = track.artists[0]?.name;
    if (!name) {
      return;
    }
    const key = normalizeName(name);
    const seed = counts.get(key) ?? { name, weight: 0, sources: ['playlists'] };
    seed.weight += 1;
    counts.set(key, seed);
  });
  return [...counts.values()];
};

const interleave = <T>(groups: T[][]): T[] => {
  const longest = Math.max(0, ...groups.map((group) => group.length));
  return Array.from({ length: longest }, (_, round) =>
    groups.flatMap((group) => group.slice(round, round + 1)),
  ).flat();
};

const fromRelated = async (
  tracks: Track[],
  providerId: string,
  profile: TasteProfile,
  isFresh: (track: Track) => boolean,
  count: number,
  random: () => number,
): Promise<Track[]> => {
  const ownArtists = seedsFrom(tracks);
  const ownArtistKeys = new Set(
    ownArtists.map(({ name }) => normalizeName(name)),
  );
  const seeds = weightedSample(
    ownArtists,
    ({ weight }) => weight,
    SEED_COUNT,
    random,
  );
  const relatedBySeed = await mapWithConcurrency(seeds, (seed) =>
    fetchRelated(seed, providerId),
  );
  const seen = new Set<string>();
  const candidates = interleave(
    relatedBySeed.map(({ related }) => related),
  ).filter((artist: ArtistRef) => {
    const key = normalizeName(artist.name);
    const isNew =
      !seen.has(key) &&
      !profile.rejectedArtistKeys.has(key) &&
      !ownArtistKeys.has(key);
    seen.add(key);
    return isNew;
  });
  const perArtist = Math.max(
    1,
    Math.ceil(count / Math.max(1, candidates.length)),
  );
  const picks = await mapWithConcurrency(
    candidates.slice(0, CANDIDATE_ARTISTS),
    async (artist) => {
      const topTracks = await withTimeout<TrackRef[]>(
        metadataHost.fetchArtistTopTracks(artist.source.id, providerId),
        [],
      );
      const fresh = topTracks
        .slice(0, TOP_TRACK_DEPTH)
        .map(trackRefToTrack)
        .filter(isFresh);
      return weightedSample(fresh, () => 1, perArtist, random);
    },
  );
  return interleave(picks);
};

const fromDiscoveryProvider = async (
  tracks: Track[],
  isFresh: (track: Track) => boolean,
  count: number,
  random: () => number,
) => {
  const context = weightedSample(tracks, () => 1, CONTEXT_TRACKS, random);
  const recommendations = await withTimeout(
    discoveryHost.getRecommendations(context, {
      variety: 0.4,
      limit: count * 2,
    }),
    [],
    20_000,
  );
  return recommendations.filter(isFresh);
};

const uniqueSongs = (tracks: Track[]) => {
  const seen = new Set<string>();
  return tracks.filter((track) => {
    const keys = songKeysOfTrack(track);
    const isRepeat = keys.some((key) => seen.has(key));
    keys.forEach((key) => seen.add(key));
    return !isRepeat;
  });
};

export const findSmartShuffleRecommendations = async (
  tracks: Track[],
  profile: TasteProfile,
  random: () => number = Math.random,
): Promise<Track[]> => {
  const count = Math.min(
    MAX_RECOMMENDATIONS,
    Math.floor(tracks.length / SMART_SHUFFLE_EVERY),
  );
  if (count === 0) {
    return [];
  }
  const owned = new Set(tracks.flatMap(songKeysOfTrack));
  const isFresh = createFreshnessCheck(profile, owned);
  const metadataProvider = activeMetadataProvider();
  const found =
    metadataProvider && supportsRelatedDiscovery(metadataProvider)
      ? await fromRelated(
          tracks,
          metadataProvider.id,
          profile,
          isFresh,
          count,
          random,
        )
      : providersHost.get(providersHost.getActive('discovery'), 'discovery')
        ? await fromDiscoveryProvider(tracks, isFresh, count, random)
        : [];
  return uniqueSongs(found).slice(0, count);
};

export const startSmartShuffle = async (
  tracks: Track[],
  playlistId?: string,
) => {
  playbackManager.playTracks(shuffle(tracks), playlistId);
  useSmartShuffleStore.setState({ isActive: true });
  const ownItemIds = useQueueStore.getState().items.map((item) => item.id);
  const profile = await buildTasteProfile();
  const recommendations = await findSmartShuffleRecommendations(
    tracks,
    profile,
  );
  useQueueStore
    .getState()
    .weaveInRecommendations(recommendations, ownItemIds, SMART_SHUFFLE_EVERY);
};

export const turnOnSmartShuffle = async () => {
  useSmartShuffleStore.setState({ isActive: true });
  const ownItems = useQueueStore
    .getState()
    .items.filter((item) => !item.isRecommendation);
  const profile = await buildTasteProfile();
  const recommendations = await findSmartShuffleRecommendations(
    ownItems.map((item) => item.track),
    profile,
  );
  if (!useSmartShuffleStore.getState().isActive) {
    return;
  }
  useQueueStore.getState().weaveInRecommendations(
    recommendations,
    ownItems.map((item) => item.id),
    SMART_SHUFFLE_EVERY,
  );
};

export const turnOffSmartShuffle = () => {
  useSmartShuffleStore.setState({ isActive: false });
  const recommendationIds = useQueueStore
    .getState()
    .items.filter((item) => item.isRecommendation)
    .map((item) => item.id);
  if (recommendationIds.length > 0) {
    useQueueStore.getState().removeByIds(recommendationIds);
  }
};
