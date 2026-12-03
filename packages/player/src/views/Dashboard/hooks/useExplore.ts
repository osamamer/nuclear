import { useQuery } from '@tanstack/react-query';

import { useProviders } from '../../../hooks/useProviders';
import {
  explore,
  type ExploreResult,
} from '../../../services/discover/explore';
import { useExploreCacheStore } from '../../../stores/exploreCacheStore';
import { useFavoritesStore } from '../../../stores/favoritesStore';
import { usePlaylistStore } from '../../../stores/playlistStore';
import { useProvidersStore } from '../../../stores/providersStore';
import { useStartupStore } from '../../../stores/startupStore';
import { tasteProfileQuery } from '../../Discover/hooks/useDiscover';

const EXPLORE_STALE_MS = 30 * 60 * 1000;
const EXPLORE_GC_MS = 6 * 60 * 60 * 1000;

export const useExplore = () => {
  const isStartingUp = useStartupStore((state) => state.isStartingUp);
  const playlistsLoaded = usePlaylistStore((state) => state.loaded);
  const favoritesLoaded = useFavoritesStore((state) => state.loaded);
  const activeMetadata = useProvidersStore((state) => state.active.metadata);
  const activeDiscovery = useProvidersStore((state) => state.active.discovery);
  const metadataProviders = useProviders('metadata');
  const discoveryProviders = useProviders('discovery');
  const queryKey = [
    'explore',
    activeMetadata,
    activeDiscovery,
    metadataProviders.length,
    discoveryProviders.length,
  ];

  return useQuery({
    queryKey,
    queryFn: async ({ client }) => {
      const result = await explore({
        profile: await client.fetchQuery(
          tasteProfileQuery(playlistsLoaded, favoritesLoaded),
        ),
        shownSongKeys:
          client.getQueryData<ExploreResult>(queryKey)?.shownSongKeys,
      });
      useExploreCacheStore.getState().save(result);
      return result;
    },
    initialData: () => useExploreCacheStore.getState().cached?.result,
    initialDataUpdatedAt: () => useExploreCacheStore.getState().cached?.savedAt,
    enabled: !isStartingUp && playlistsLoaded,
    staleTime: EXPLORE_STALE_MS,
    gcTime: EXPLORE_GC_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
};
