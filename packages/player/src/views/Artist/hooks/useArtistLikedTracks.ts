import { useMemo } from 'react';

import type { Track } from '@nuclearplayer/model';

import { useFavoritesStore } from '../../../stores/favoritesStore';
import { sortByAddedAtDesc } from '../../../utils/sort';

export const useArtistLikedTracks = (
  providerId: string,
  artistId: string,
  artistName?: string,
): Track[] => {
  const favorites = useFavoritesStore((state) => state.tracks);

  return useMemo(() => {
    const normalizedName = artistName?.trim().toLowerCase();

    return sortByAddedAtDesc(favorites)
      .map((entry) => entry.ref)
      .filter((track) =>
        track.artists.some(
          (credit) =>
            (credit.source?.provider === providerId &&
              credit.source.id === artistId) ||
            (normalizedName !== undefined &&
              credit.name.trim().toLowerCase() === normalizedName),
        ),
      );
  }, [favorites, providerId, artistId, artistName]);
};
