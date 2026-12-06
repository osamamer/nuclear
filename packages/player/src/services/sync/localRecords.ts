import omit from 'lodash-es/omit';

import type {
  AlbumRef,
  ArtistRef,
  Playlist,
  PlaylistItem,
  Track,
} from '@nuclearplayer/model';
import { stripResolutionState } from '@nuclearplayer/model';
import type { FavoriteEntry } from '@nuclearplayer/plugin-sdk';

import type { SyncCollection, TastePreference } from '../../apis/syncServerApi';
import { useAccountStore } from '../../stores/accountStore';
import type { BlacklistRule } from '../../stores/blacklistStore';
import { useBlacklistStore } from '../../stores/blacklistStore';
import { useFavoritesStore } from '../../stores/favoritesStore';
import { PlaylistIndexTree } from '../../stores/PlaylistIndexTree';
import { usePlaylistStore } from '../../stores/playlistStore';
import { useStreamVerificationStore } from '../../stores/streamVerificationStore';
import { likeSongsOf } from '../likedSongsPlaylist';
import { fingerprint } from './fingerprint';
import { songId } from './recordIds';

export type LocalRecord = {
  collection: SyncCollection;
  id: string;
  data: unknown;
  hash: string;
};

export type LocalRecords = {
  records: Map<string, LocalRecord>;
  unreadable: Set<string>;
};

type PlaylistData = Pick<
  Playlist,
  | 'name'
  | 'description'
  | 'artwork'
  | 'tags'
  | 'origin'
  | 'createdAtIso'
  | 'items'
>;

type BlockData = {
  target: BlacklistRule['target'];
  value: string;
  artist?: string;
  startMinute?: number;
  endMinute?: number;
  trackId?: string;
  trackDurationMs?: number;
};

type VersionData = {
  artist: string;
  title: string;
  provider: string;
  streamId: string;
};

export const recordKey = (collection: SyncCollection, id: string): string =>
  `${collection}/${id}`;

const playlistRecords = new WeakMap<
  Playlist,
  Pick<LocalRecord, 'data' | 'hash'>
>();

const toPlaylistData = (playlist: Playlist): PlaylistData =>
  JSON.parse(
    JSON.stringify({
      name: playlist.name,
      description: playlist.description,
      artwork: playlist.artwork,
      tags: playlist.tags,
      origin: playlist.origin,
      createdAtIso: playlist.createdAtIso,
      items: playlist.items.map((item): PlaylistItem => ({
        ...item,
        track: stripResolutionState(item.track),
      })),
    }),
  );

const playlistRecord = (playlist: Playlist) => {
  const cached = playlistRecords.get(playlist);
  if (cached) {
    return cached;
  }
  const data = toPlaylistData(playlist);
  const record = { data, hash: fingerprint(data) };
  playlistRecords.set(playlist, record);
  return record;
};

const toMinute = (time: string): number => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

const toTime = (minute: number): string =>
  [Math.floor(minute / 60), minute % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');

const toBlockData = (rule: BlacklistRule): BlockData => ({
  target: rule.target,
  value: rule.value,
  artist: rule.artist,
  trackId: rule.trackId,
  trackDurationMs: rule.trackDurationMs,
  ...(rule.schedule.type === 'time-window'
    ? {
        startMinute: toMinute(rule.schedule.startTime),
        endMinute: toMinute(rule.schedule.endTime),
      }
    : {}),
});

const toRule = (id: string, data: BlockData): BlacklistRule => ({
  id,
  ...omit(data, ['startMinute', 'endMinute']),
  schedule:
    data.startMinute === undefined || data.endMinute === undefined
      ? { type: 'always' }
      : {
          type: 'time-window',
          startTime: toTime(data.startMinute),
          endTime: toTime(data.endMinute),
        },
});

const blockId = (data: BlockData): string =>
  songId(
    data.target,
    data.value,
    data.artist ?? '',
    `${data.startMinute ?? ''}-${data.endMinute ?? ''}`,
  );

const toVersionData = (key: string, streamId: string): VersionData => {
  const providerStart = key.lastIndexOf(':');
  const song = key.slice(0, providerStart);
  const titleStart = song.indexOf(':');
  return {
    artist: song.slice(0, titleStart),
    title: song.slice(titleStart + 1),
    provider: key.slice(providerStart + 1),
    streamId,
  };
};

const versionKey = (data: VersionData): string =>
  `${data.artist}:${data.title}:${data.provider}`;

const trackFavoriteId = (track: Track): string =>
  songId(track.artists[0]?.name ?? '', track.title);

const albumFavoriteId = (album: AlbumRef): string =>
  songId(album.artists?.[0]?.name ?? '', album.title);

const artistFavoriteId = (artist: ArtistRef): string => songId(artist.name);

export const collectLocalRecords = async (
  playlistIds: Record<string, string>,
): Promise<LocalRecords> => {
  const records = new Map<string, LocalRecord>();
  const unreadable = new Set<string>();
  const add = (
    collection: SyncCollection,
    id: string,
    data: unknown,
    hash = fingerprint(data),
  ) => {
    const key = recordKey(collection, id);
    if (!records.has(key)) {
      records.set(key, { collection, id, data, hash });
    }
  };

  const { index, loadPlaylist } = usePlaylistStore.getState();
  for (const entry of new PlaylistIndexTree(index).playlists()) {
    const id = playlistIds[entry.id] ?? entry.id;
    const playlist = await loadPlaylist(entry.id);
    if (!playlist || playlist.isReadOnly) {
      unreadable.add(recordKey('playlist', id));
    } else {
      const { data, hash } = playlistRecord(playlist);
      add('playlist', id, data, hash);
    }
  }

  const { tracks, albums, artists } = useFavoritesStore.getState();
  tracks.forEach((entry) =>
    add('favoriteTrack', trackFavoriteId(entry.ref), {
      ...entry,
      ref: stripResolutionState(entry.ref),
    }),
  );
  albums.forEach((entry) =>
    add('favoriteAlbum', albumFavoriteId(entry.ref), entry),
  );
  artists.forEach((entry) =>
    add('favoriteArtist', artistFavoriteId(entry.ref), entry),
  );

  useBlacklistStore.getState().rules.forEach((rule) => {
    const data = toBlockData(rule);
    add('block', blockId(data), data);
  });

  Object.entries(useStreamVerificationStore.getState().verifications).forEach(
    ([key, streamId]) => {
      const data = toVersionData(key, streamId);
      add('version', songId(data.artist, data.title, data.provider), data);
    },
  );

  Object.entries(useAccountStore.getState().preferences).forEach(
    ([id, preference]) => add('taste', id, preference),
  );

  return { records, unreadable };
};

type Change = { id: string; data: unknown };

const applyPlaylists = async (
  changes: Change[],
  playlistIds: Record<string, string>,
): Promise<void> => {
  const localIds = new Map(
    Object.entries(playlistIds).map(([localId, remoteId]) => [
      remoteId,
      localId,
    ]),
  );
  for (const { id, data } of changes) {
    const localId = localIds.get(id) ?? id;
    const { loadPlaylist, deletePlaylist, putPlaylist } =
      usePlaylistStore.getState();
    if (!data) {
      await deletePlaylist(localId);
      continue;
    }
    const playlist = data as PlaylistData;
    const existing = await loadPlaylist(localId);
    const synced: Playlist = {
      parentId: existing?.parentId,
      ...playlist,
      id: localId,
      isReadOnly: false,
      lastModifiedIso: new Date().toISOString(),
    };
    await putPlaylist(synced);
    if (!existing) {
      await likeSongsOf(synced);
    }
  }
};

const replaceFavorites = <Ref>(
  current: FavoriteEntry<Ref>[],
  changes: Change[],
  idOf: (ref: Ref) => string,
): FavoriteEntry<Ref>[] => {
  const changedIds = new Set(changes.map((change) => change.id));
  return [
    ...current.filter((entry) => !changedIds.has(idOf(entry.ref))),
    ...changes
      .filter((change) => change.data)
      .map((change) => change.data as FavoriteEntry<Ref>),
  ].sort((first, second) => first.addedAtIso.localeCompare(second.addedAtIso));
};

export const applyRemoteRecords = async (
  collection: SyncCollection,
  changes: Change[],
  playlistIds: Record<string, string>,
): Promise<void> => {
  const changedIds = new Set(changes.map((change) => change.id));
  const present = changes.filter((change) => change.data);
  const favorites = useFavoritesStore.getState();

  switch (collection) {
    case 'playlist':
      return applyPlaylists(changes, playlistIds);
    case 'favoriteTrack':
      return favorites.replaceAll({
        tracks: replaceFavorites(favorites.tracks, changes, trackFavoriteId),
      });
    case 'favoriteAlbum':
      return favorites.replaceAll({
        albums: replaceFavorites(favorites.albums, changes, albumFavoriteId),
      });
    case 'favoriteArtist':
      return favorites.replaceAll({
        artists: replaceFavorites(favorites.artists, changes, artistFavoriteId),
      });
    case 'block': {
      const { rules, replaceRules } = useBlacklistStore.getState();
      return replaceRules([
        ...rules.filter((rule) => !changedIds.has(blockId(toBlockData(rule)))),
        ...present.map(({ id, data }) => toRule(id, data as BlockData)),
      ]);
    }
    case 'version': {
      const { verifications, replaceAll } =
        useStreamVerificationStore.getState();
      const kept = Object.entries(verifications).filter(([key, streamId]) => {
        const data = toVersionData(key, streamId);
        return !changedIds.has(songId(data.artist, data.title, data.provider));
      });
      return replaceAll(
        Object.fromEntries([
          ...kept,
          ...present.map(({ data }) => {
            const version = data as VersionData;
            return [versionKey(version), version.streamId];
          }),
        ]),
      );
    }
    case 'taste': {
      const { preferences, setPreferences } = useAccountStore.getState();
      return setPreferences(
        Object.fromEntries([
          ...Object.entries(preferences).filter(([id]) => !changedIds.has(id)),
          ...present.map(({ id, data }) => [id, data as TastePreference]),
        ]),
      );
    }
  }
};
