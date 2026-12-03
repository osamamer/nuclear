import { useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';

import { useProviders } from '../../../hooks/useProviders';
import { buildDailyMixes } from '../../../services/discover/dailyMixes';
import { useDailyMixesStore } from '../../../stores/dailyMixesStore';
import { useFavoritesStore } from '../../../stores/favoritesStore';
import { usePlaylistStore } from '../../../stores/playlistStore';
import { useProvidersStore } from '../../../stores/providersStore';
import { useStartupStore } from '../../../stores/startupStore';
import { tasteProfileQuery } from '../../Discover/hooks/useDiscover';

const todaysMixes = (day: string) => {
  const cached = useDailyMixesStore.getState().cached;
  return cached?.day === day ? cached.mixes : undefined;
};

export const useDailyMixes = () => {
  const day = DateTime.now().toISODate() ?? '';
  const isStartingUp = useStartupStore((state) => state.isStartingUp);
  const playlistsLoaded = usePlaylistStore((state) => state.loaded);
  const favoritesLoaded = useFavoritesStore((state) => state.loaded);
  const activeMetadata = useProvidersStore((state) => state.active.metadata);
  const activeDiscovery = useProvidersStore((state) => state.active.discovery);
  const metadataProviders = useProviders('metadata');
  const discoveryProviders = useProviders('discovery');

  return useQuery({
    queryKey: [
      'dailyMixes',
      day,
      activeMetadata,
      activeDiscovery,
      metadataProviders.length,
      discoveryProviders.length,
    ],
    queryFn: async ({ client }) => {
      const mixes = await buildDailyMixes({
        profile: await client.fetchQuery(
          tasteProfileQuery(playlistsLoaded, favoritesLoaded),
        ),
      });
      useDailyMixesStore.getState().save(day, mixes);
      return mixes;
    },
    initialData: () => todaysMixes(day),
    enabled: !isStartingUp && playlistsLoaded,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
};
