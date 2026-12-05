import type { Track } from '@nuclearplayer/model';
import { stripResolutionState } from '@nuclearplayer/model';

import { useFavoritesStore } from '../../stores/favoritesStore';
import { usePlaylistStore } from '../../stores/playlistStore';
import { useQueueStore } from '../../stores/queueStore';
import { keyOfTrack } from '../discover/trackKeys';
import { metadataHost } from '../metadataHost';

const SEARCH_LIMIT = 25;

const isSameTrack = (first: Track, second: Track) =>
  (first.source.provider === second.source.provider &&
    first.source.id === second.source.id) ||
  keyOfTrack(first) === keyOfTrack(second);

export const searchSongInfo = async (query: string): Promise<Track[]> => {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }
  const results = await metadataHost.search({
    query: trimmed,
    types: ['tracks'],
    limit: SEARCH_LIMIT,
  });
  return results.tracks ?? [];
};

const correctedTrack = (replacement: Track): Track =>
  stripResolutionState(replacement);

const replaceInPlaylists = async (original: Track, replacement: Track) => {
  const { playlists, putPlaylist } = usePlaylistStore.getState();
  const updates = Array.from(playlists.values()).flatMap((playlist) => {
    if (!playlist.items.some((item) => isSameTrack(item.track, original))) {
      return [];
    }
    return [
      {
        ...playlist,
        items: playlist.items.map((item) =>
          isSameTrack(item.track, original)
            ? { ...item, track: replacement }
            : item,
        ),
        lastModifiedIso: new Date().toISOString(),
      },
    ];
  });
  await Promise.all(updates.map((playlist) => putPlaylist(playlist)));
};

const replaceInQueue = (original: Track, replacement: Track) => {
  const queue = useQueueStore.getState();
  const currentItem = queue.getCurrentItem();
  queue.items
    .filter((item) => isSameTrack(item.track, original))
    .forEach((item) => {
      queue.updateItemState(item.id, {
        track: replacement,
        ...(item.id === currentItem?.id
          ? { status: 'idle', error: undefined }
          : {}),
      });
    });
};

const replaceInFavorites = async (original: Track, replacement: Track) => {
  const { tracks, replaceAll } = useFavoritesStore.getState();
  if (!tracks.some((entry) => isSameTrack(entry.ref, original))) {
    return;
  }
  await replaceAll({
    tracks: tracks.map((entry) =>
      isSameTrack(entry.ref, original) ? { ...entry, ref: replacement } : entry,
    ),
  });
};

export const applySongInfo = async (
  original: Track,
  replacement: Track,
  playlistId?: string,
): Promise<Track> => {
  const corrected = correctedTrack(replacement);
  if (playlistId) {
    await usePlaylistStore.getState().loadPlaylist(playlistId);
  }
  await replaceInPlaylists(original, corrected);
  replaceInQueue(original, corrected);
  await replaceInFavorites(original, corrected);
  return corrected;
};
