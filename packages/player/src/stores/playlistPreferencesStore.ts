import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type PlaylistTrackSortBy =
  'playlistOrder' | 'dateAddedNewest' | 'dateAddedOldest' | 'reverse';

export type PlaylistUsage = {
  score: number;
  updatedAt: number;
};

export const USAGE_HALF_LIFE_MS = 7 * 24 * 60 * 60 * 1000;
export const PLAYLIST_START_CREDIT = 2;
export const SONG_CREDIT = 1;

export const decayedScore = (usage: PlaylistUsage | undefined, now: number) =>
  usage
    ? usage.score *
      Math.pow(0.5, Math.max(0, now - usage.updatedAt) / USAGE_HALF_LIFE_MS)
    : 0;

const withCredit = (
  usageByPlaylist: Record<string, PlaylistUsage>,
  playlistId: string,
  credit: number,
  now: number,
) => ({
  ...usageByPlaylist,
  [playlistId]: {
    score: decayedScore(usageByPlaylist[playlistId], now) + credit,
    updatedAt: now,
  },
});

type PlaylistPreferencesState = {
  trackSortByPlaylist: Record<string, PlaylistTrackSortBy>;
  lastPlayedByPlaylist: Record<string, number>;
  usageByPlaylist: Record<string, PlaylistUsage>;
  pinnedPlaylistIds: string[];
  recordPlayed: (playlistId: string) => void;
  recordSongPlayed: (playlistId: string) => void;
  togglePinned: (playlistId: string) => void;
  setTrackSortBy: (playlistId: string, sortBy: PlaylistTrackSortBy) => void;
};

export const usePlaylistPreferencesStore = create<PlaylistPreferencesState>()(
  persist(
    (set) => ({
      trackSortByPlaylist: {},
      lastPlayedByPlaylist: {},
      usageByPlaylist: {},
      pinnedPlaylistIds: [],
      recordPlayed: (playlistId) =>
        set((state) => {
          const now = Date.now();
          return {
            lastPlayedByPlaylist: {
              ...state.lastPlayedByPlaylist,
              [playlistId]: now,
            },
            usageByPlaylist: withCredit(
              state.usageByPlaylist,
              playlistId,
              PLAYLIST_START_CREDIT,
              now,
            ),
          };
        }),
      recordSongPlayed: (playlistId) =>
        set((state) => {
          const now = Date.now();
          return {
            lastPlayedByPlaylist: {
              ...state.lastPlayedByPlaylist,
              [playlistId]: now,
            },
            usageByPlaylist: withCredit(
              state.usageByPlaylist,
              playlistId,
              SONG_CREDIT,
              now,
            ),
          };
        }),
      togglePinned: (playlistId) =>
        set((state) => ({
          pinnedPlaylistIds: state.pinnedPlaylistIds.includes(playlistId)
            ? state.pinnedPlaylistIds.filter((id) => id !== playlistId)
            : [...state.pinnedPlaylistIds, playlistId],
        })),
      setTrackSortBy: (playlistId, sortBy) =>
        set((state) => ({
          trackSortByPlaylist: {
            ...state.trackSortByPlaylist,
            [playlistId]: sortBy,
          },
        })),
    }),
    {
      name: 'nuclear-playlist-preferences',
      version: 1,
      migrate: (persisted, version) => {
        const state = persisted as Partial<PlaylistPreferencesState>;
        if (version < 1) {
          const usageByPlaylist = Object.fromEntries(
            Object.entries(state.lastPlayedByPlaylist ?? {}).map(
              ([playlistId, playedAt]) => [
                playlistId,
                { score: PLAYLIST_START_CREDIT, updatedAt: playedAt },
              ],
            ),
          );
          return { ...state, usageByPlaylist, pinnedPlaylistIds: [] };
        }
        return state;
      },
    },
  ),
);

type Rankable = { id: string };

export const rankPlaylists = <T extends Rankable>(
  playlists: T[],
  {
    usageByPlaylist,
    lastPlayedByPlaylist,
    pinnedPlaylistIds = [],
  }: Pick<
    PlaylistPreferencesState,
    'usageByPlaylist' | 'lastPlayedByPlaylist'
  > & { pinnedPlaylistIds?: string[] },
  now = Date.now(),
): T[] => {
  const pinned = new Set(pinnedPlaylistIds);
  return [...playlists].sort(
    (left, right) =>
      Number(pinned.has(right.id)) - Number(pinned.has(left.id)) ||
      decayedScore(usageByPlaylist[right.id], now) -
        decayedScore(usageByPlaylist[left.id], now) ||
      (lastPlayedByPlaylist[right.id] ?? 0) -
        (lastPlayedByPlaylist[left.id] ?? 0),
  );
};

export const usePlaylistRanking = () => {
  const usageByPlaylist = usePlaylistPreferencesStore(
    (state) => state.usageByPlaylist,
  );
  const lastPlayedByPlaylist = usePlaylistPreferencesStore(
    (state) => state.lastPlayedByPlaylist,
  );
  const pinnedPlaylistIds = usePlaylistPreferencesStore(
    (state) => state.pinnedPlaylistIds,
  );
  return { usageByPlaylist, lastPlayedByPlaylist, pinnedPlaylistIds };
};
