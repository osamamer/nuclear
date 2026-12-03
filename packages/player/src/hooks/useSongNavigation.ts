import { useNavigate, useRouter } from '@tanstack/react-router';
import { useCallback, useMemo } from 'react';

import {
  stripResolutionState,
  type ArtistCredit,
  type Track,
} from '@nuclearplayer/model';

import { findArtistSource } from '../services/artistSource';

const MAX_SEARCH_LENGTH = 100;

export const useSongNavigation = () => {
  const navigate = useNavigate();
  const router = useRouter();

  const openSong = useCallback(
    (track: Track) => {
      void navigate({
        to: '/song/$providerId/$trackId',
        params: { providerId: track.source.provider, trackId: track.source.id },
        state: { song: stripResolutionState(track) },
      });
    },
    [navigate],
  );

  const openArtist = useCallback(
    async (artist: Pick<ArtistCredit, 'name' | 'source'>) => {
      const originHref = router.state.location.href;
      const source = await findArtistSource(artist);
      if (router.state.location.href !== originHref) {
        return;
      }
      if (source) {
        void navigate({
          to: '/artist/$providerId/$artistId',
          params: { providerId: source.provider, artistId: source.id },
        });
        return;
      }
      void navigate({
        to: '/search',
        search: { q: artist.name.slice(0, MAX_SEARCH_LENGTH) },
      });
    },
    [navigate, router],
  );

  return useMemo(() => ({ openSong, openArtist }), [openSong, openArtist]);
};
