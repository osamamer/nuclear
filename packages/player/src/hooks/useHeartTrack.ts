import { useCallback } from 'react';

import type { Track } from '@nuclearplayer/model';

import { useFavoritesStore } from '../stores/favoritesStore';
import { usePlaylistPickerStore } from '../stores/playlistPickerStore';

export const useHeartTrack = () => {
  const openPicker = usePlaylistPickerStore((state) => state.open);

  return useCallback(
    (track: Track) => {
      const favorites = useFavoritesStore.getState();
      if (!favorites.isTrackFavorite(track.source)) {
        void favorites.addTrack(track);
      }
      openPicker(track);
    },
    [openPicker],
  );
};
