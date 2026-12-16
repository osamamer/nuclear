import type { Track } from '@nuclearplayer/model';
import { pickArtwork } from '@nuclearplayer/model';

import { metadataHost } from '../metadataHost';
import { mapWithConcurrency, withTimeout } from './discoverEngine';
import { keyOfTrack, songKeysOf } from './trackKeys';

const SEARCH_LIMIT = 5;
const LOOKUP_TIMEOUT_MS = 6000;

const foundArtwork = new Map<string, Track['artwork']>();

const hasArtwork = (track: Track) =>
  Boolean(pickArtwork(track.artwork, 'cover', 300)?.url);

const lookupArtwork = async (
  track: Track,
  providerId: string,
): Promise<Track['artwork'] | null> => {
  const key = keyOfTrack(track);
  const known = foundArtwork.get(key);
  if (known) {
    return known;
  }
  const artist = track.artists[0]?.name ?? '';
  const results = await withTimeout(
    metadataHost.search(
      {
        query: `${artist} ${track.title}`,
        types: ['tracks'],
        limit: SEARCH_LIMIT,
      },
      providerId,
    ),
    {},
    LOOKUP_TIMEOUT_MS,
  );
  const candidates = (results.tracks ?? []).filter(
    (candidate) => candidate.artwork?.items.length,
  );
  const [expected] = songKeysOf([artist], track.title);
  const match = candidates.find((candidate) =>
    songKeysOf(
      candidate.artists.map(({ name }) => name),
      candidate.title,
    ).includes(expected),
  );
  if (!match?.artwork) {
    return null;
  }
  foundArtwork.set(key, match.artwork);
  return match.artwork;
};

export const fillMissingArtwork = async (
  tracks: Track[],
  providerId: string | undefined,
  deadline = Number.POSITIVE_INFINITY,
): Promise<Track[]> => {
  if (!providerId) {
    return tracks;
  }
  const missing = [
    ...new Map(
      tracks
        .filter((track) => !hasArtwork(track))
        .map((track) => [keyOfTrack(track), track]),
    ).values(),
  ];
  if (missing.length === 0) {
    return tracks;
  }
  const artworks = await mapWithConcurrency(missing, async (track) =>
    Date.now() < deadline ? lookupArtwork(track, providerId) : null,
  );
  const byKey = new Map(
    missing.map((track, index) => [keyOfTrack(track), artworks[index]]),
  );
  return tracks.map((track) => {
    const artwork = hasArtwork(track) ? null : byKey.get(keyOfTrack(track));
    return artwork ? { ...track, artwork } : track;
  });
};
