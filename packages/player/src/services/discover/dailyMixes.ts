import shuffle from 'lodash-es/shuffle';

import type { ArtistRef, Track, TrackRef } from '@nuclearplayer/model';

import { trackPreferenceId, useAccountStore } from '../../stores/accountStore';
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
  resolveArtist,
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
const NEW_ARTISTS_PER_MIX = 10;
const TRACKS_PER_NEW_ARTIST = 2;
const TOP_TRACK_DEPTH = 10;
const OWN_BETWEEN_NEW = 1;
const BUILD_TIMEOUT_MS = 20_000;
const ARTWORK_TIMEOUT_MS = 10_000;
export const FULL_MIX_TRACKS = 10;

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

export const isSparseMixes = (mixes: DailyMix[]) =>
  mixes.length === 0 ||
  mixes.some((mix) => mix.tracks.length < FULL_MIX_TRACKS);

const isAllowed = (track: Track) => {
  const { rules } = useBlacklistStore.getState();
  const { preferences } = useAccountStore.getState();
  return (
    !rules.some((rule) => matchesBlacklistRule(rule, track)) &&
    track.artists.every(
      ({ name }) => !preferences[trackPreferenceId(name, track.title)],
    )
  );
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
    pool.length,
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
  const remainingAnchor = anchorTracks.filter(
    (track) => !chosenAnchor.includes(track),
  );
  const extraAnchor = weightedSample(
    remainingAnchor,
    () => 1,
    OWN_PER_MIX - chosenAnchor.length - chosenOthers.length,
    random,
  );
  return shuffle([...chosenAnchor, ...chosenOthers, ...extraAnchor]);
};

const anchorTopTracks = async (
  anchor: TasteArtist,
  providerId: string,
): Promise<Track[]> => {
  const artist = await resolveArtist(anchor.name, providerId);
  if (!artist) {
    return [];
  }
  const topTracks = await withTimeout<TrackRef[]>(
    metadataHost.fetchArtistTopTracks(artist.source.id, providerId),
    [],
  );
  return topTracks.map(trackRefToTrack).filter(isAllowed);
};

const withAnchorFavorites = (own: Track[], anchorTracks: Track[]): Track[] => {
  const ownKeys = new Set(own.flatMap(songKeysOfTrack));
  const extra = uniqueSongs(anchorTracks)
    .filter((track) => songKeysOfTrack(track).every((key) => !ownKeys.has(key)))
    .slice(0, OWN_PER_MIX - own.length);
  return [...own, ...extra];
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

const withArtwork = async (
  mixes: DailyMix[],
  providerId: string | undefined,
): Promise<DailyMix[]> => {
  const filled = await fillMissingArtwork(
    mixes.flatMap((mix) => mix.tracks),
    providerId,
    Date.now() + ARTWORK_TIMEOUT_MS,
  );
  let offset = 0;
  return mixes.map((mix) => {
    const mixTracks = filled.slice(offset, offset + mix.tracks.length);
    offset += mix.tracks.length;
    return { ...mix, tracks: mixTracks };
  });
};

const mixId = (anchor: TasteArtist) => `mix-${normalizeName(anchor.name)}`;

export const buildDailyMixes = async ({
  profile,
  random = Math.random,
}: Options): Promise<DailyMix[]> => {
  const owned = tracksByArtist(profile.familiarTracks);
  const anchors = pickAnchors(profile, owned, random);
  if (anchors.length === 0) {
    return [];
  }

  const metadataProvider = activeMetadataProvider();
  const canUseRelated = supportsRelatedDiscovery(metadataProvider);
  const hasDiscoveryProvider = Boolean(
    providersHost.get(providersHost.getActive('discovery'), 'discovery'),
  );
  const deadline = Date.now() + BUILD_TIMEOUT_MS;
  const shown: string[] = [];
  const mixes: DailyMix[] = [];
  for (const anchor of anchors) {
    if (mixes.length === MIX_COUNT || Date.now() >= deadline) {
      break;
    }
    const plans: MixPlan[] =
      canUseRelated && metadataProvider
        ? await withTimeout(
            planWithRelated([anchor], metadataProvider.id, profile, owned),
            [],
            Math.max(1, deadline - Date.now()),
          )
        : [
            {
              anchor,
              artistKeys: new Set([normalizeName(anchor.name)]),
              artistNames: [anchor.name],
              newArtists: [],
            },
          ];
    const [plan] = plans;
    if (!plan || Date.now() >= deadline) {
      break;
    }
    const ownFromLibrary = ownTracksFor(plan, owned, random);
    const own =
      ownFromLibrary.length < OWN_PER_MIX && canUseRelated && metadataProvider
        ? withAnchorFavorites(
            ownFromLibrary,
            await withTimeout(
              anchorTopTracks(plan.anchor, metadataProvider.id),
              [],
              Math.max(1, deadline - Date.now()),
            ),
          )
        : ownFromLibrary;
    const isFresh = createFreshnessCheck(profile, new Set(shown));
    const found =
      canUseRelated && metadataProvider
        ? (
            await withTimeout(
              mapWithConcurrency(plan.newArtists, (artist) =>
                freshTopTracks(artist, metadataProvider.id, isFresh, random),
              ),
              [],
              Math.max(1, deadline - Date.now()),
            )
          ).flat()
        : hasDiscoveryProvider
          ? await withTimeout(
              newTracksFromProvider(own, isFresh),
              [],
              Math.max(1, deadline - Date.now()),
            )
          : [];
    const recommended = uniqueSongs(shuffle(found)).slice(0, NEW_PER_MIX);
    const count = Math.min(own.length, recommended.length);
    if (count === 0) {
      continue;
    }
    const balancedOwn = own.slice(0, count);
    const balancedNew = recommended.slice(0, count);
    shown.push(...balancedNew.flatMap(songKeysOfTrack));
    mixes.push({
      id: mixId(plan.anchor),
      artists: plan.artistNames.slice(0, 3),
      tracks: weaveTracks(balancedOwn, balancedNew, OWN_BETWEEN_NEW),
      newCount: count,
    });
  }
  return withArtwork(mixes, metadataProvider?.id);
};
