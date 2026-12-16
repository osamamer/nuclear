import shuffle from 'lodash-es/shuffle';
import { DateTime } from 'luxon';

import type { Track } from '@nuclearplayer/model';

import type { AccountTaste, TasteChoice } from '../../apis/syncServerApi';
import { SyncServerApi } from '../../apis/syncServerApi';
import { useAccountStore } from '../../stores/accountStore';
import { useFavoritesStore } from '../../stores/favoritesStore';
import { PlaylistIndexTree } from '../../stores/PlaylistIndexTree';
import { usePlaylistStore } from '../../stores/playlistStore';
import type { TopArtist, TopTrack } from '../tauri/bindings';
import { commands } from '../tauri/bindings';
import { unwrapResult } from '../tauri/results';
import {
  bareTrack,
  keyOfTrack,
  normalizeName,
  songKeysOf,
  trackKey,
} from './trackKeys';

export type TasteSource = 'history' | 'playlists' | 'favorites';

export type TasteArtist = {
  name: string;
  weight: number;
  imageUrl?: string;
  sources: TasteSource[];
};

export type TasteProfile = {
  artists: TasteArtist[];
  knownArtistKeys: Set<string>;
  rejectedArtistKeys: Set<string>;
  knownTrackKeys: Set<string>;
  knownSongKeys: Set<string>;
  playedArtists: TasteArtist[];
  heavyRotationKeys: Set<string>;
  libraryTracks: Track[];
  familiarTracks: Track[];
  recentTracks: TopTrack[];
  forgottenFavorites: Track[];
};

const RECENT_ARTIST_DAYS = 90;
const RECENT_TRACK_DAYS = 60;
const HISTORY_TRACK_LIMIT = 10_000;
const HISTORY_ARTIST_LIMIT = 500;
const HEAVY_ROTATION_MIN_PLAYS = 4;
const FORGOTTEN_MIN_PLAYS = 3;
const FORGOTTEN_LIMIT = 12;
const MORE_FACTOR = 1.6;
const MORE_BONUS = 1;
const LESS_FACTOR = 0.3;
const SERVER_HISTORY_SCALE = 3;
const EMPTY_TASTE: AccountTaste = { artists: [], tracks: [] };

const safely = async <T>(load: () => Promise<T>, fallback: T): Promise<T> => {
  try {
    return await load();
  } catch {
    return fallback;
  }
};

const rangeFromDaysAgo = (days: number) => ({
  from: DateTime.now().minus({ days }).toMillis(),
  to: DateTime.now().toMillis(),
});

const allTimeRange = () => ({ from: 0, to: DateTime.now().toMillis() });

const loadLibraryTracks = async (): Promise<Track[]> => {
  const { index, loadPlaylist } = usePlaylistStore.getState();
  const entries = new PlaylistIndexTree(index).playlists();
  const playlists = await Promise.all(
    entries.map((entry) => safely(() => loadPlaylist(entry.id), null)),
  );
  return playlists.flatMap(
    (playlist) => playlist?.items.map((item) => item.track) ?? [],
  );
};

const loadAccountTaste = async (): Promise<AccountTaste> => {
  const { session } = useAccountStore.getState();
  if (!session) {
    return EMPTY_TASTE;
  }
  return safely(
    () => new SyncServerApi(session.serverUrl, session.token).taste(),
    EMPTY_TASTE,
  );
};

const playedTrack = (track: TopTrack): Track =>
  bareTrack(track.artists[0] ?? '', track.title, track.artworkUrl);

const serverTrack = (track: AccountTaste['tracks'][number]): Track =>
  bareTrack(track.artists[0] ?? '', track.title, track.artworkUrl);

const mergeFamiliarTracks = (tracks: Track[]): Track[] => {
  const merged = new Map<string, Track>();
  tracks.forEach((track) => {
    const key = keyOfTrack(track);
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, track);
    } else if (!existing.artwork?.items.length && track.artwork) {
      merged.set(key, { ...existing, artwork: track.artwork });
    }
  });
  return [...merged.values()];
};

class ArtistWeights {
  private readonly entries = new Map<string, TasteArtist>();

  add(
    name: string,
    weight: number,
    source: TasteSource,
    imageUrl?: string | null,
  ) {
    const key = normalizeName(name);
    if (!key) {
      return;
    }
    const existing = this.entries.get(key) ?? {
      name,
      weight: 0,
      sources: [],
    };
    existing.weight += weight;
    if (!existing.sources.includes(source)) {
      existing.sources.push(source);
    }
    if (!existing.imageUrl && imageUrl) {
      existing.imageUrl = imageUrl;
    }
    this.entries.set(key, existing);
  }

  applyPreference(name: string, preference: TasteChoice) {
    this.add(name, 0, 'favorites');
    const entry = this.entries.get(normalizeName(name));
    if (!entry) {
      return;
    }
    entry.weight =
      preference === 'more'
        ? entry.weight * MORE_FACTOR + MORE_BONUS
        : entry.weight * LESS_FACTOR;
  }

  has(name: string) {
    return this.entries.has(normalizeName(name));
  }

  remove(name: string) {
    this.entries.delete(normalizeName(name));
  }

  sorted(): TasteArtist[] {
    return [...this.entries.values()].sort(
      (first, second) => second.weight - first.weight,
    );
  }
}

const addPlayedArtists = (
  weights: ArtistWeights,
  artists: TopArtist[],
  scale: number,
) => {
  const maxPlayed = Math.max(1, ...artists.map((artist) => artist.msPlayed));
  artists.forEach((artist) =>
    weights.add(
      artist.name,
      (artist.msPlayed / maxPlayed) * scale,
      'history',
      artist.artworkUrl,
    ),
  );
};

const countArtists = (tracks: Track[]) => {
  const counts = new Map<string, { name: string; count: number }>();
  tracks.forEach((track) =>
    track.artists.forEach((artist) => {
      const key = normalizeName(artist.name);
      const current = counts.get(key) ?? { name: artist.name, count: 0 };
      current.count += 1;
      counts.set(key, current);
    }),
  );
  return [...counts.values()];
};

const findForgottenFavorites = (
  allTime: TopTrack[],
  recent: TopTrack[],
  library: Map<string, Track>,
): Track[] => {
  const recentKeys = new Set(
    recent.map((track) => trackKey(track.artists[0] ?? '', track.title)),
  );
  const forgotten = allTime
    .filter((track) => track.plays >= FORGOTTEN_MIN_PLAYS)
    .filter(
      (track) => !recentKeys.has(trackKey(track.artists[0] ?? '', track.title)),
    )
    .map((track) => {
      const key = trackKey(track.artists[0] ?? '', track.title);
      return (
        library.get(key) ??
        bareTrack(track.artists[0] ?? '', track.title, track.artworkUrl)
      );
    });
  return shuffle(forgotten).slice(0, FORGOTTEN_LIMIT);
};

export const buildTasteProfile = async (): Promise<TasteProfile> => {
  const [
    libraryTracks,
    recentArtists,
    allTimeArtists,
    recentTracks,
    allTime,
    accountTaste,
  ] = await Promise.all([
    loadLibraryTracks(),
    safely(
      async () =>
        unwrapResult(
          await commands.historyTopArtists(
            rangeFromDaysAgo(RECENT_ARTIST_DAYS),
            HISTORY_ARTIST_LIMIT,
          ),
        ),
      [],
    ),
    safely(
      async () =>
        unwrapResult(
          await commands.historyTopArtists(
            allTimeRange(),
            HISTORY_ARTIST_LIMIT,
          ),
        ),
      [],
    ),
    safely(
      async () =>
        unwrapResult(
          await commands.historyTopTracks(
            rangeFromDaysAgo(RECENT_TRACK_DAYS),
            HISTORY_TRACK_LIMIT,
          ),
        ),
      [],
    ),
    safely(
      async () =>
        unwrapResult(
          await commands.historyTopTracks(allTimeRange(), HISTORY_TRACK_LIMIT),
        ),
      [],
    ),
    loadAccountTaste(),
  ]);

  const { tracks: favoriteTracks, artists: favoriteArtists } =
    useFavoritesStore.getState();
  const favoriteTrackList = favoriteTracks.map((entry) => entry.ref);
  const allLibraryTracks = [...libraryTracks, ...favoriteTrackList];

  const weights = new ArtistWeights();
  addPlayedArtists(weights, recentArtists, 3);
  addPlayedArtists(weights, allTimeArtists, 1.5);

  const playedWeights = new ArtistWeights();
  addPlayedArtists(playedWeights, recentArtists, 3);
  addPlayedArtists(playedWeights, allTimeArtists, 1.5);

  accountTaste.artists
    .filter(({ sources, weight }) => sources.includes('history') && weight > 0)
    .filter(({ name }) => !playedWeights.has(name))
    .forEach(({ name, weight }) => {
      weights.add(name, weight * SERVER_HISTORY_SCALE, 'history');
      playedWeights.add(name, weight * SERVER_HISTORY_SCALE, 'history');
    });
  const serverTracks = accountTaste.tracks.map(serverTrack);

  const playlistCounts = countArtists(libraryTracks);
  const maxCount = Math.max(1, ...playlistCounts.map((entry) => entry.count));
  playlistCounts.forEach((entry) =>
    weights.add(
      entry.name,
      (Math.log2(1 + entry.count) / Math.log2(1 + maxCount)) * 2,
      'playlists',
    ),
  );
  favoriteArtists.forEach((entry) =>
    weights.add(entry.ref.name, 2, 'favorites'),
  );
  countArtists(favoriteTrackList).forEach((entry) =>
    weights.add(entry.name, Math.min(1.5, entry.count * 0.5), 'favorites'),
  );

  const preferences = Object.values(useAccountStore.getState().preferences);
  const artistPreferences = preferences.filter(({ kind }) => kind === 'artist');
  const rejectedArtists = artistPreferences.filter(
    ({ preference }) => preference === 'never',
  );
  artistPreferences
    .filter(({ preference }) => preference !== 'never')
    .forEach(({ artist, preference }) =>
      weights.applyPreference(artist, preference),
    );
  rejectedArtists.forEach(({ artist }) => {
    weights.remove(artist);
    playedWeights.remove(artist);
  });
  const rejectedTrackKeys = preferences
    .filter(({ kind }) => kind === 'track')
    .map(({ artist, title }) => trackKey(artist, title ?? ''));

  const artists = weights.sorted();
  const knownTrackKeys = new Set([
    ...rejectedTrackKeys,
    ...allLibraryTracks.map(keyOfTrack),
    ...allTime.map((track) => trackKey(track.artists[0] ?? '', track.title)),
    ...serverTracks.map(keyOfTrack),
    ...recentTracks.map((track) =>
      trackKey(track.artists[0] ?? '', track.title),
    ),
  ]);
  const knownSongKeys = new Set([
    ...allLibraryTracks.flatMap((track) =>
      songKeysOf(
        track.artists.map((artist) => artist.name),
        track.title,
      ),
    ),
    ...[...allTime, ...recentTracks, ...accountTaste.tracks].flatMap((track) =>
      songKeysOf(track.artists, track.title),
    ),
    ...preferences
      .filter(({ kind }) => kind === 'track')
      .flatMap(({ artist, title }) => songKeysOf([artist], title ?? '')),
  ]);
  const heavyRotationKeys = new Set(
    recentArtists
      .filter((artist) => artist.plays >= HEAVY_ROTATION_MIN_PLAYS)
      .map((artist) => normalizeName(artist.name)),
  );
  const libraryByKey = new Map(
    allLibraryTracks.map((track) => [keyOfTrack(track), track]),
  );

  return {
    artists,
    knownArtistKeys: new Set(
      artists.map((artist) => normalizeName(artist.name)),
    ),
    rejectedArtistKeys: new Set(
      rejectedArtists.map(({ artist }) => normalizeName(artist)),
    ),
    knownTrackKeys,
    knownSongKeys,
    playedArtists: playedWeights.sorted(),
    heavyRotationKeys,
    libraryTracks: allLibraryTracks,
    familiarTracks: mergeFamiliarTracks([
      ...allLibraryTracks,
      ...allTime.map(playedTrack),
      ...serverTracks,
    ]),
    recentTracks,
    forgottenFavorites: findForgottenFavorites(
      allTime,
      recentTracks,
      libraryByKey,
    ),
  };
};
