import type { Playlist, PlaylistItem, Track } from '@nuclearplayer/model';

import { usePlaylistStore } from '../stores/playlistStore';
import { songId } from './sync/recordIds';

const isSameSong = (first: Track, second: Track): boolean =>
  (first.source.provider === second.source.provider &&
    first.source.id === second.source.id) ||
  songId(first.artists[0]?.name ?? '', first.title) ===
    songId(second.artists[0]?.name ?? '', second.title);

const itemsOfTrack = (playlist: Playlist, track: Track): PlaylistItem[] =>
  playlist.items.filter((item) => isSameSong(item.track, track));

export const findPlaylistsWithTrack = async (
  playlistIds: string[],
  track: Track,
): Promise<string[]> => {
  const { loadPlaylist } = usePlaylistStore.getState();
  const playlists = await Promise.all(playlistIds.map(loadPlaylist));
  return playlists
    .filter((playlist) => playlist !== null)
    .filter((playlist) => itemsOfTrack(playlist, track).length > 0)
    .map((playlist) => playlist.id);
};

export const setTrackInPlaylist = async (
  playlistId: string,
  track: Track,
  isIncluded: boolean,
): Promise<void> => {
  const { loadPlaylist, addTracks, removeTracks } = usePlaylistStore.getState();
  const playlist = await loadPlaylist(playlistId);
  const existing = playlist ? itemsOfTrack(playlist, track) : [];
  if (isIncluded && existing.length === 0) {
    await addTracks(playlistId, [track]);
  }
  if (!isIncluded && existing.length > 0) {
    await removeTracks(
      playlistId,
      existing.map((item) => item.id),
    );
  }
};
