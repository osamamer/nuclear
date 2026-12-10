import shuffle from 'lodash-es/shuffle';

import type { ArtistRef, Track, TrackRef } from '@nuclearplayer/model';

import { trackRefToTrack } from '../../utils/trackRefToTrack';
import { discoveryHost } from '../discoveryHost';
import { metadataHost } from '../metadataHost';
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
import type { TasteArtist, TasteProfile } from './tasteProfile';
import { normalizeName } from './trackKeys';

export const MIX_COUNT = 4;
const ANCHOR_POOL_SIZE = 16;
const SONGS_PER_MIX = 28;
const NEW_PER_MIX = SONGS_PER_MIX / 2;
const OWN_PER_MIX = SONGS_PER_MIX - NEW_PER_MIX;
const MIN_OWN_PER_MIX = 6;
const NEW_ARTISTS_PER_MIX = 10;
const TRACKS_PER_NEW_ARTIST = 2;
const TOP_TRACK_DEPTH = 10;
const OWN_BETWEEN_NEW = 1;

export type DailyMix = {
  id: string;
  artists: string[];
  tracks: Track[];
  newCount: number;
};

type MixPlan = {
  anchor: TasteArtist;
  artistKeys: Set<string>;
  artistNames: string[];
  newArtists: ArtistRef[];
};

type Options = {
  profile: TasteProfile;
  random?: () => number;
};

const primaryArtistKey = (track: Track) =>
  normalizeName(track.artists[0]?.name ?? '');

const uniqueSongs = (tracks: Track[]): Track[] => {
  const seen = new Set<string>();
  return tracks.filter((track) => {
    const keys = songKeysOfTrack(track);
    const isRepeat = keys.some((key) => seen.has(key));
    keys.forEach((key) => seen.add(key));
    return !isRepeat;
  });
};

export const weaveTracks = (
  own: Track[],
  recommended: Track[],
  ownBetween: number,
): Track[] => {
  const woven: Track[] = [];
  let remaining = [...recommended];
  own.forEach((track, index) => {
    woven.push(track);
    if ((index + 1) % ownBetween === 0 && remaining.length > 0) {
      woven.push(remaining[0]);
      remaining = remaining.slice(1);
    }
  });
  return [...woven, ...remaining];
};

const tracksByArtist = (library: Track[]) => {
  const grouped = new Map<string, Track[]>();
  uniqueSongs(library).forEach((track) => {
    const key = primaryArtistKey(track);
    grouped.set(key, [...(grouped.get(key) ?? []), track]);
  });
  return grouped;
};

const pickAnchors = (
  profile: TasteProfile,
  owned: Map<string, Track[]>,
  random: () => number,
) => {
  const pool = profile.artists
    .filter((artist) => owned.has(normalizeName(artist.name)))
    .slice(0, ANCHOR_POOL_SIZE);
  return weightedSample(
    pool,
    ({ weight }) => Math.sqrt(Math.max(weight, 0.01)),
    MIX_COUNT,
    random,
  );
};

const planWithRelated = async (
  anchors: TasteArtist[],
  providerId: string,
  profile: TasteProfile,
  owned: Map<string, Track[]>,
): Promise<MixPlan[]> => {
  const anchorKeys = new Set(anchors.map(({ name }) => normalizeName(name)));
  const relatedByAnchor = await mapWithConcurrency(anchors, (anchor) =>
    fetchRelated(anchor, providerId),
  );
  return relatedByAnchor.map(({ seed, related }) => {
    const ownRelated = related.filter((artist) => {
      const key = normalizeName(artist.name);
      return owned.has(key) && !anchorKeys.has(key);
    });
    const newArtists = related
      .filter((artist) => {
        const key = normalizeName(artist.name);
        return (
          !profile.knownArtistKeys.has(key) &&
          !profile.rejectedArtistKeys.has(key) &&
          !profile.heavyRotationKeys.has(key)
        );
      })
      .slice(0, NEW_ARTISTS_PER_MIX);
    const artistNames = [seed.name, ...ownRelated.map(({ name }) => name)];
    return {
      anchor: seed,
      artistKeys: new Set(artistNames.map(normalizeName)),
      artistNames,
      newArtists,
    };
  });
};

const freshTopTracks = async (
  artist: ArtistRef,
  providerId: string,
  isFresh: (track: Track) => boolean,
  random: () => number,
) => {
  const topTracks = await withTimeout<TrackRef[]>(
    metadataHost.fetchArtistTopTracks(artist.source.id, providerId),
    [],
  );
  const fresh = topTracks
    .slice(0, TOP_TRACK_DEPTH)
    .map(trackRefToTrack)
    .filter(isFresh);
  return weightedSample(
    fresh,
    (track) => 1 / (fresh.indexOf(track) + 1),
    TRACKS_PER_NEW_ARTIST,
    random,
  );
};

const ownTracksFor = (
  plan: MixPlan,
  owned: Map<string, Track[]>,
  random: () => number,
) => {
  const anchorTracks = owned.get(normalizeName(plan.anchor.name)) ?? [];
  const others = [...plan.artistKeys]
    .filter((key) => key !== normalizeName(plan.anchor.name))
    .flatMap((key) => owned.get(key) ?? []);
  const anchorShare = Math.ceil(OWN_PER_MIX / 2);
  const chosenAnchor = weightedSample(
    anchorTracks,
    () => 1,
    anchorShare,
    random,
  );
  const chosenOthers = weightedSample(
    others,
    () => 1,
    OWN_PER_MIX - chosenAnchor.length,
    random,
  );
  return shuffle([...chosenAnchor, ...chosenOthers]);
};

const newTracksFromProvider = async (
  own: Track[],
  isFresh: (track: Track) => boolean,
) => {
  const recommendations = await withTimeout(
    discoveryHost.getRecommendations(own.slice(0, 10), {
      variety: 0.5,
      limit: NEW_PER_MIX * 3,
    }),
    [],
    20_000,
  );
  return recommendations.filter(isFresh).slice(0, NEW_PER_MIX);
};

const mixId = (anchor: TasteArtist) => `mix-${normalizeName(anchor.name)}`;

export const buildDailyMixes = async ({
  profile,
  random = Math.random,
}: Options): Promise<DailyMix[]> => {
  const owned = tracksByArtist(profile.libraryTracks);
  const anchors = pickAnchors(profile, owned, random);
  if (anchors.length === 0) {
    return [];
  }

  const metadataProvider = activeMetadataProvider();
  const canUseRelated = supportsRelatedDiscovery(metadataProvider);
  const hasDiscoveryProvider = Boolean(
    providersHost.get(providersHost.getActive('discovery'), 'discovery'),
  );
  const plans: MixPlan[] =
    canUseRelated && metadataProvider
      ? await planWithRelated(anchors, metadataProvider.id, profile, owned)
      : anchors.map((anchor) => ({
          anchor,
          artistKeys: new Set([normalizeName(anchor.name)]),
          artistNames: [anchor.name],
          newArtists: [],
        }));

  const shown: string[] = [];
  const mixes: DailyMix[] = [];
  for (const plan of plans) {
    const own = ownTracksFor(plan, owned, random);
    const isFresh = createFreshnessCheck(profile, new Set(shown));
    const found =
      canUseRelated && metadataProvider
        ? (
            await mapWithConcurrency(plan.newArtists, (artist) =>
              freshTopTracks(artist, metadataProvider.id, isFresh, random),
            )
          ).flat()
        : hasDiscoveryProvider
          ? await newTracksFromProvider(own, isFresh)
          : [];
    const recommended = uniqueSongs(shuffle(found)).slice(0, NEW_PER_MIX);
    shown.push(...recommended.flatMap(songKeysOfTrack));
    const balancedOwn = own.slice(
      0,
      Math.max(recommended.length, MIN_OWN_PER_MIX),
    );
    mixes.push({
      id: mixId(plan.anchor),
      artists: plan.artistNames.slice(0, 3),
      tracks: weaveTracks(balancedOwn, recommended, OWN_BETWEEN_NEW),
      newCount: recommended.length,
    });
  }
  return mixes.filter((mix) => mix.tracks.length > 0);
};
