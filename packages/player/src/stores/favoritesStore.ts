import { LazyStore } from '@tauri-apps/plugin-store';
import { create } from 'zustand';

import type {
  AlbumRef,
  ArtistRef,
  ProviderRef,
  Track,
} from '@nuclearplayer/model';
import type { FavoriteEntry, FavoritesData } from '@nuclearplayer/plugin-sdk';

import { songId } from '../services/sync/recordIds';
import { withEquivalentSources } from '../utils/equivalentSources';

export type { FavoriteEntry, FavoritesData };

const FAVORITES_FILE = 'favorites.json';
const store = new LazyStore(FAVORITES_FILE);

type RefWithSource = { source: ProviderRef };

type FavoritesState = FavoritesData & {
  loaded: boolean;

  loadFromDisk: () => Promise<void>;
  replaceAll: (favorites: Partial<FavoritesData>) => Promise<void>;

  addTrack: (track: Track) => Promise<void>;
  addTracks: (tracks: Track[]) => Promise<void>;
  removeTrack: (track: Track | ProviderRef) => Promise<void>;
  isTrackFavorite: (track: Track | ProviderRef) => boolean;

  addAlbum: (ref: AlbumRef) => Promise<void>;
  removeAlbum: (source: ProviderRef) => Promise<void>;
  isAlbumFavorite: (source: ProviderRef) => boolean;

  addArtist: (ref: ArtistRef) => Promise<void>;
  removeArtist: (source: ProviderRef) => Promise<void>;
  isArtistFavorite: (source: ProviderRef) => boolean;
};

const sourceKey = (source: ProviderRef): string =>
  JSON.stringify([source.provider, source.id]);

const sourceKeysByList = new WeakMap<
  FavoriteEntry<RefWithSource>[],
  Set<string>
>();

const getSourceKeys = (list: FavoriteEntry<RefWithSource>[]): Set<string> => {
  const cached = sourceKeysByList.get(list);
  if (cached) {
    return cached;
  }
  const keys = new Set(list.map((entry) => sourceKey(entry.ref.source)));
  sourceKeysByList.set(list, keys);
  return keys;
};

const isInList = (
  list: FavoriteEntry<RefWithSource>[],
  source: ProviderRef,
): boolean => {
  const keys = getSourceKeys(list);
  return withEquivalentSources(source).some((candidate) =>
    keys.has(sourceKey(candidate)),
  );
};

const saveToDisk = async (): Promise<void> => {
  const state = useFavoritesStore.getState();
  await store.set('favorites.tracks', state.tracks);
  await store.set('favorites.albums', state.albums);
  await store.set('favorites.artists', state.artists);
  await store.save();
};

type FavoritesKey = 'tracks' | 'albums' | 'artists';

const getList = <T extends RefWithSource>(
  key: FavoritesKey,
): FavoriteEntry<T>[] =>
  useFavoritesStore.getState()[key] as unknown as FavoriteEntry<T>[];

const createAddFavorite =
  <T extends RefWithSource>(key: FavoritesKey) =>
  async (ref: T): Promise<void> => {
    const list = getList<T>(key);
    if (isInList(list, ref.source)) {
      return;
    }
    const entry: FavoriteEntry<T> = {
      ref,
      addedAtIso: new Date().toISOString(),
    };
    useFavoritesStore.setState({ [key]: [...list, entry] });
    await saveToDisk();
  };

const createRemoveFavorite =
  <T extends RefWithSource>(key: FavoritesKey) =>
  async (source: ProviderRef): Promise<void> => {
    const keysToRemove = new Set(withEquivalentSources(source).map(sourceKey));
    useFavoritesStore.setState({
      [key]: getList<T>(key).filter(
        (entry) => !keysToRemove.has(sourceKey(entry.ref.source)),
      ),
    });
    await saveToDisk();
  };

const createIsFavorite =
  <T extends RefWithSource>(key: FavoritesKey) =>
  (source: ProviderRef): boolean =>
    isInList(getList<T>(key), source);

const isTrack = (value: Track | ProviderRef): value is Track =>
  'source' in value;

const DECORATIONS = /\s*[([][^)\]]*[)\]]\s*/g;
const FEATURING = /\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i;
const VERSION_SUFFIX =
  /\s+[-–—]\s+.*\b(remaster(?:ed)?|version|mix|remix|live|edit|mono|stereo|single|acoustic|demo|digital|session|soundtrack|audio)\b.*$/i;

const compactText = (value: string): string =>
  value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}+/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');

const normalizeArtist = (value: string): string =>
  compactText(value)
    .replaceAll('ou', 'u')
    .replace(/(.)\1+/gu, '$1');

const normalizeFavoriteTitle = (value: string): string =>
  compactText(
    value
      .replace(DECORATIONS, ' ')
      .replace(FEATURING, '')
      .replace(VERSION_SUFFIX, ''),
  );

const trackSongIds = (track: Track): string[] => {
  const exact = songId(track.artists[0]?.name ?? '', track.title);
  const baseTitle = normalizeFavoriteTitle(track.title);
  if (!baseTitle) {
    return [exact];
  }
  const normalized = track.artists
    .map((artist) => normalizeArtist(artist.name))
    .filter(Boolean)
    .map((artist) => `${artist}::${baseTitle}`);
  return [exact, ...normalized];
};

const songIdsByList = new WeakMap<FavoriteEntry<Track>[], Set<string>>();

const getSongIds = (list: FavoriteEntry<Track>[]): Set<string> => {
  const cached = songIdsByList.get(list);
  if (cached) {
    return cached;
  }
  const ids = new Set(list.flatMap((entry) => trackSongIds(entry.ref)));
  songIdsByList.set(list, ids);
  return ids;
};

const matchesTrack = (favorite: Track, track: Track | ProviderRef): boolean => {
  if (
    withEquivalentSources(isTrack(track) ? track.source : track).some(
      (candidate) => sourceKey(candidate) === sourceKey(favorite.source),
    )
  ) {
    return true;
  }
  if (!isTrack(track)) {
    return false;
  }
  const favoriteIds = new Set(trackSongIds(favorite));
  return trackSongIds(track).some((candidateId) =>
    favoriteIds.has(candidateId),
  );
};

export const useFavoritesStore = create<FavoritesState>(() => ({
  tracks: [],
  albums: [],
  artists: [],
  loaded: false,

  loadFromDisk: async () => {
    const tracks =
      (await store.get<FavoriteEntry<Track>[]>('favorites.tracks')) ?? [];
    const albums =
      (await store.get<FavoriteEntry<AlbumRef>[]>('favorites.albums')) ?? [];
    const artists =
      (await store.get<FavoriteEntry<ArtistRef>[]>('favorites.artists')) ?? [];

    useFavoritesStore.setState({ tracks, albums, artists, loaded: true });
  },

  replaceAll: async (favorites) => {
    useFavoritesStore.setState(favorites);
    await saveToDisk();
  },

  addTrack: createAddFavorite<Track>('tracks'),
  addTracks: async (tracks) => {
    const list = getList<Track>('tracks');
    const known = new Set(getSourceKeys(list));
    const addedAtIso = new Date().toISOString();
    const added = tracks.flatMap((track) => {
      const key = sourceKey(track.source);
      if (known.has(key)) {
        return [];
      }
      known.add(key);
      return [{ ref: track, addedAtIso }];
    });
    if (added.length === 0) {
      return;
    }
    useFavoritesStore.setState({ tracks: [...list, ...added] });
    await saveToDisk();
  },
  removeTrack: async (track) => {
    const list = getList<Track>('tracks');
    const remaining = list.filter((entry) => !matchesTrack(entry.ref, track));
    if (remaining.length === list.length) {
      return;
    }
    useFavoritesStore.setState({ tracks: remaining });
    await saveToDisk();
  },
  isTrackFavorite: (track): boolean => {
    const list = getList<Track>('tracks');
    const source = isTrack(track) ? track.source : track;
    if (isInList(list, source)) {
      return true;
    }
    return (
      isTrack(track) &&
      trackSongIds(track).some((candidateId) =>
        getSongIds(list).has(candidateId),
      )
    );
  },

  addAlbum: createAddFavorite<AlbumRef>('albums'),
  removeAlbum: createRemoveFavorite<AlbumRef>('albums'),
  isAlbumFavorite: createIsFavorite<AlbumRef>('albums'),

  addArtist: createAddFavorite<ArtistRef>('artists'),
  removeArtist: createRemoveFavorite<ArtistRef>('artists'),
  isArtistFavorite: createIsFavorite<ArtistRef>('artists'),
}));

export const initializeFavoritesStore = async (): Promise<void> => {
  await useFavoritesStore.getState().loadFromDisk();
};
