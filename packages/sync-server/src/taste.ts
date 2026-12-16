import type {
  Block,
  Play,
  Playlist,
  TastePreference,
  Track,
} from './schemas.ts';
import type { SyncStore } from './syncStore.ts';
import { normalizeName, songKey } from './text.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const HALF_LIFE_DAYS = 60;
const LASTING_SHARE = 0.25;
const EARLY_SKIP_SHARE = 0.25;
const SKIP_PENALTY = 0.5;
const FULL_LISTEN_MS = 4 * 60 * 1000;
const FEATURED_ARTIST_SHARE = 0.5;
const HISTORY_WEIGHT = 5;
const PLAYLIST_WEIGHT = 2;
const FAVORITE_ARTIST_WEIGHT = 2;
const FAVORITE_TRACK_WEIGHT = 0.5;
const FAVORITE_TRACK_LIMIT = 1.5;
const MORE_FACTOR = 1.6;
const MORE_BONUS = 1;
const LESS_FACTOR = 0.3;
const FORGOTTEN_AFTER_DAYS = 60;
const FORGOTTEN_MIN_PLAYS = 3;

export type TasteSource = 'history' | 'playlists' | 'favorites';

export type TasteArtist = {
  key: string;
  name: string;
  weight: number;
  plays: number;
  sources: TasteSource[];
  preference: TastePreference['preference'] | null;
};

export type SuggestedTrack = {
  title: string;
  artists: string[];
  albumTitle: string | null;
  durationMs: number | null;
  artworkUrl: string | null;
  provider: string | null;
  providerId: string | null;
  because: string[];
};

export type PlayedTrack = {
  title: string;
  artists: string[];
  albumTitle: string | null;
  durationMs: number | null;
  artworkUrl: string | null;
  provider: string | null;
  providerId: string | null;
  plays: number;
};

export type Taste = {
  artists: TasteArtist[];
  tracks: PlayedTrack[];
  knownArtistKeys: Set<string>;
  knownSongKeys: Set<string>;
  forgotten: SuggestedTrack[];
  isRejected: (artists: string[], title: string, album?: string) => boolean;
};

type Entry = TasteArtist & { history: number; favoriteTracks: number };

const listenScore = (play: Play, now: number): number => {
  const ageDays = Math.max(0, now - play.startedAt) / DAY_MS;
  const decay =
    LASTING_SHARE +
    (1 - LASTING_SHARE) * Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
  const target = Math.min(play.durationMs || FULL_LISTEN_MS, FULL_LISTEN_MS);
  const share = Math.min(1, play.msPlayed / target);
  const isEarlySkip = play.endReason === 'skipped' && share < EARLY_SKIP_SHARE;
  return (isEarlySkip ? -SKIP_PENALTY : share) * decay;
};

const isBlockedBy = (
  block: Block,
  artists: string[],
  title: string,
  album: string,
): boolean => {
  if (block.startMinute !== undefined && block.endMinute !== undefined) {
    return false;
  }
  const value = normalizeName(block.value);
  const artistKeys = artists.map(normalizeName);
  const matchesArtist =
    !block.artist || artistKeys.includes(normalizeName(block.artist));
  switch (block.target) {
    case 'track':
      return normalizeName(title) === value && matchesArtist;
    case 'artist':
      return artistKeys.includes(value);
    case 'album':
      return normalizeName(album) === value && matchesArtist;
    case 'keyword':
      return [title, album, ...artists].some((field) =>
        normalizeName(field).includes(value),
      );
  }
};

const forgottenTracks = (plays: Play[], now: number): SuggestedTrack[] => {
  const songs = new Map<string, { last: Play; count: number }>();
  plays
    .filter((play) => play.endReason !== 'skipped')
    .forEach((play) => {
      const key = songKey(play.artists[0] ?? '', play.title);
      const count = (songs.get(key)?.count ?? 0) + 1;
      songs.set(key, { last: play, count });
    });
  return [...songs.values()]
    .filter(
      ({ last, count }) =>
        count >= FORGOTTEN_MIN_PLAYS &&
        now - last.startedAt > FORGOTTEN_AFTER_DAYS * DAY_MS,
    )
    .sort((first, second) => second.count - first.count)
    .map(({ last }) => ({
      title: last.title,
      artists: last.artists,
      albumTitle: last.albumTitle ?? null,
      durationMs: last.durationMs ?? null,
      artworkUrl: last.artworkUrl ?? null,
      provider: last.provider ?? null,
      providerId: last.providerId ?? null,
      because: [],
    }));
};

const playedTracks = (
  plays: Play[],
  now: number,
  isRejected: Taste['isRejected'],
): PlayedTrack[] => {
  const songs = new Map<
    string,
    { track: PlayedTrack; score: number; artworkUrl: string | null }
  >();
  plays
    .filter((play) => play.artists.some(Boolean))
    .forEach((play) => {
      const key = songKey(play.artists[0] ?? '', play.title);
      const existing = songs.get(key);
      const score = (existing?.score ?? 0) + listenScore(play, now);
      const artworkUrl = play.artworkUrl ?? existing?.artworkUrl ?? null;
      songs.set(key, {
        score,
        artworkUrl,
        track: {
          title: play.title,
          artists: play.artists.filter(Boolean),
          albumTitle: play.albumTitle ?? existing?.track.albumTitle ?? null,
          durationMs: play.durationMs ?? existing?.track.durationMs ?? null,
          artworkUrl,
          provider: play.provider ?? existing?.track.provider ?? null,
          providerId: play.providerId ?? existing?.track.providerId ?? null,
          plays: (existing?.track.plays ?? 0) + 1,
        },
      });
    });
  return [...songs.values()]
    .filter(({ score }) => score > 0)
    .sort((first, second) => second.score - first.score)
    .map(({ track }) => track)
    .filter(
      (track) =>
        !isRejected(track.artists, track.title, track.albumTitle ?? ''),
    );
};

export const buildTaste = (
  store: SyncStore,
  userId: string,
  now = Date.now(),
): Taste => {
  const plays = store.plays(userId);
  const playlistTracks = store
    .collection<Playlist>(userId, 'playlist')
    .flatMap(({ data }) => data.items.map((item) => item.track));
  const favoriteTracks = store
    .collection<{ ref: Track }>(userId, 'favoriteTrack')
    .map(({ data }) => data.ref);
  const favoriteArtists = store
    .collection<{ ref: { name: string } }>(userId, 'favoriteArtist')
    .map(({ data }) => data.ref.name);
  const blocks = store
    .collection<Block>(userId, 'block')
    .map(({ data }) => data);
  const preferences = store
    .collection<TastePreference>(userId, 'taste')
    .map(({ data }) => data);

  const entries = new Map<string, Entry>();
  const entryFor = (name: string, source?: TasteSource): Entry => {
    const key = normalizeName(name);
    const entry = entries.get(key) ?? {
      key,
      name,
      weight: 0,
      plays: 0,
      history: 0,
      favoriteTracks: 0,
      sources: [],
      preference: null,
    };
    if (source && !entry.sources.includes(source)) {
      entry.sources.push(source);
    }
    entries.set(key, entry);
    return entry;
  };

  plays.forEach((play) => {
    const score = listenScore(play, now);
    play.artists.filter(Boolean).forEach((artist, index) => {
      const entry = entryFor(artist, 'history');
      entry.history += score * (index === 0 ? 1 : FEATURED_ARTIST_SHARE);
      entry.plays += 1;
    });
  });
  const historyCeiling = Math.log1p(
    Math.max(1, ...[...entries.values()].map((entry) => entry.history)),
  );
  entries.forEach((entry) => {
    entry.weight =
      (Math.log1p(Math.max(0, entry.history)) / historyCeiling) *
      HISTORY_WEIGHT;
  });

  const playlistCounts = new Map<string, number>();
  playlistTracks.forEach((track) =>
    track.artists
      .filter((artist) => artist.name)
      .forEach((artist) => {
        const { key } = entryFor(artist.name, 'playlists');
        playlistCounts.set(key, (playlistCounts.get(key) ?? 0) + 1);
      }),
  );
  const largestCount = [...playlistCounts.values()].reduce(
    (largest, count) => Math.max(largest, count),
    1,
  );
  playlistCounts.forEach((count, key) => {
    entries.get(key)!.weight +=
      (Math.log1p(count) / Math.log1p(largestCount)) * PLAYLIST_WEIGHT;
  });

  favoriteArtists.filter(Boolean).forEach((name) => {
    entryFor(name, 'favorites').weight += FAVORITE_ARTIST_WEIGHT;
  });
  favoriteTracks.forEach((track) =>
    track.artists
      .filter((artist) => artist.name)
      .forEach((artist) => {
        entryFor(artist.name, 'favorites').favoriteTracks += 1;
      }),
  );
  entries.forEach((entry) => {
    entry.weight += Math.min(
      FAVORITE_TRACK_LIMIT,
      entry.favoriteTracks * FAVORITE_TRACK_WEIGHT,
    );
  });

  preferences
    .filter((preference) => preference.kind === 'artist')
    .forEach(({ artist, preference }) => {
      const entry = entryFor(artist);
      entry.preference = preference;
      if (preference === 'more') {
        entry.weight = entry.weight * MORE_FACTOR + MORE_BONUS;
      } else {
        entry.weight *= preference === 'less' ? LESS_FACTOR : 0;
      }
    });

  const rejectedArtists = new Set(
    preferences
      .filter(
        ({ kind, preference }) => kind === 'artist' && preference === 'never',
      )
      .map(({ artist }) => normalizeName(artist)),
  );
  const rejectedSongs = new Set(
    preferences
      .filter(({ kind }) => kind === 'track')
      .map(({ artist, title }) => songKey(artist, title ?? '')),
  );
  const isRejected = (artists: string[], title: string, album = '') =>
    artists.some((artist) => rejectedArtists.has(normalizeName(artist))) ||
    artists.some((artist) => rejectedSongs.has(songKey(artist, title))) ||
    blocks.some((block) => isBlockedBy(block, artists, title, album));

  const heaviest = [...entries.values()].reduce(
    (largest, entry) => Math.max(largest, entry.weight),
    1e-6,
  );
  const artists = [...entries.values()]
    .map(({ key, name, weight, plays: playCount, sources, preference }) => ({
      key,
      name,
      weight: weight / heaviest,
      plays: playCount,
      sources,
      preference,
    }))
    .sort((first, second) => second.weight - first.weight);

  return {
    artists,
    tracks: playedTracks(plays, now, isRejected),
    knownArtistKeys: new Set(artists.map((artist) => artist.key)),
    knownSongKeys: new Set([
      ...plays.map((play) => songKey(play.artists[0] ?? '', play.title)),
      ...[...playlistTracks, ...favoriteTracks].map((track) =>
        songKey(track.artists[0]?.name ?? '', track.title),
      ),
    ]),
    forgotten: forgottenTracks(plays, now).filter(
      (track) =>
        !isRejected(track.artists, track.title, track.albumTitle ?? ''),
    ),
    isRejected,
  };
};
