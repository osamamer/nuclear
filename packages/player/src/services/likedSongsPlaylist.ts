import type { Playlist, PlaylistIndexNode } from '@nuclearplayer/model';

import { useFavoritesStore } from '../stores/favoritesStore';
import { PlaylistIndexTree } from '../stores/PlaylistIndexTree';

const LIKED_PLAYLIST_NAMES = new Set(['liked songs', 'liked tracks']);
const HANDLED_KEY = 'nuclear-liked-songs-playlists';

export const isLikedSongsPlaylist = (name: string) =>
  LIKED_PLAYLIST_NAMES.has(name.trim().toLowerCase());

const readHandled = (): string[] => {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(HANDLED_KEY) ?? '[]',
    );
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
};

const markHandled = (playlistId: string) => {
  const handled = readHandled();
  if (!handled.includes(playlistId)) {
    localStorage.setItem(HANDLED_KEY, JSON.stringify([...handled, playlistId]));
  }
};

export const likeSongsOf = async (playlist: Playlist) => {
  if (
    !isLikedSongsPlaylist(playlist.name) ||
    readHandled().includes(playlist.id)
  ) {
    return;
  }
  await useFavoritesStore
    .getState()
    .addTracks(playlist.items.map((item) => item.track));
  markHandled(playlist.id);
};

type PlaylistLibrary = {
  index: PlaylistIndexNode[];
  loadPlaylist: (id: string) => Promise<Playlist | null>;
};

export const likeSongsFromLikedPlaylists = async ({
  index,
  loadPlaylist,
}: PlaylistLibrary) => {
  const handled = new Set(readHandled());
  const pending = new PlaylistIndexTree(index)
    .playlists()
    .filter(
      (entry) => isLikedSongsPlaylist(entry.name) && !handled.has(entry.id),
    );
  for (const entry of pending) {
    const playlist = await loadPlaylist(entry.id);
    if (playlist) {
      await likeSongsOf(playlist);
    }
  }
};
