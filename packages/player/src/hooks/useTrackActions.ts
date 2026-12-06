import { useCallback, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';

import type { Track } from '@nuclearplayer/model';

import { useFavoritesStore } from '../stores/favoritesStore';
import { useHeartTrack } from './useHeartTrack';
import { useQueueActions } from './useQueueActions';

export const useTrackActions = () => {
  const queueActions = useQueueActions();
  const heart = useHeartTrack();
  const { favoriteTracks, isTrackFavorite, addTrack, removeTrack } =
    useFavoritesStore(
      useShallow((state) => ({
        favoriteTracks: state.tracks,
        isTrackFavorite: state.isTrackFavorite,
        addTrack: state.addTrack,
        removeTrack: state.removeTrack,
      })),
    );

  const playNow = useCallback(
    (track: Track) => queueActions.playNow(track),
    [queueActions],
  );

  const addNext = useCallback(
    (track: Track, playlistId?: string) =>
      queueActions.addNext([track], playlistId),
    [queueActions],
  );

  const addToQueue = useCallback(
    (track: Track, playlistId?: string) =>
      queueActions.addToQueue([track], playlistId),
    [queueActions],
  );

  const toggleFavorite = useCallback(
    (track: Track) => {
      if (isTrackFavorite(track)) {
        removeTrack(track);
      } else {
        addTrack(track);
      }
    },
    [isTrackFavorite, addTrack, removeTrack],
  );

  const isFavorite = useMemo(() => {
    return (track: Track) => isTrackFavorite(track);
  }, [favoriteTracks, isTrackFavorite]);

  return useMemo(
    () => ({
      playNow,
      addNext,
      addToQueue,
      toggleFavorite,
      heart,
      isFavorite,
    }),
    [playNow, addNext, addToQueue, toggleFavorite, heart, isFavorite],
  );
};
