import { useQuery } from '@tanstack/react-query';

import { useProviders } from '../../../hooks/useProviders';
import {
  explore,
  isSparseExplore,
  type ExploreResult,
} from '../../../services/discover/explore';
import { useExploreCacheStore } from '../../../stores/exploreCacheStore';
import { usePlaylistStore } from '../../../stores/playlistStore';
import { useProvidersStore } from '../../../stores/providersStore';
import { useStartupStore } from '../../../stores/startupStore';
import {
  tasteProfileQuery,
  useTasteRevision,
} from '../../Discover/hooks/useDiscover';

const EXPLORE_STALE_MS = 30 * 60 * 1000;
const SPARSE_STALE_MS = 5 * 60 * 1000;
const EXPLORE_GC_MS = 6 * 60 * 60 * 1000;

const cachedUpdatedAt = (revision: string) => {
  const cached = useExploreCacheStore.getState().cached;
  if (!cached) {
    return undefined;
  }
  const isOutdated =
    isSparseExplore(cached.result) && cached.revision !== revision;
  return isOutdated ? 0 : cached.savedAt;
};

export const useExplore = () => {
  const isStartingUp = useStartupStore((state) => state.isStartingUp);
  const playlistsLoaded = usePlaylistStore((state) => state.loaded);
  const activeMetadata = useProvidersStore((state) => state.active.metadata);
  const activeDiscovery = useProvidersStore((state) => state.active.discovery);
  const metadataProviders = useProviders('metadata');
  const discoveryProviders = useProviders('discovery');
  const revision = useTasteRevision();
  const queryKey = [
    'explore',
    activeMetadata,
    activeDiscovery,
    metadataProviders.length,
    discoveryProviders.length,
    revision,
  ];

  return useQuery({
    queryKey,
    queryFn: async ({ client }) => {
      const result = await explore({
        profile: await client.fetchQuery(tasteProfileQuery(revision)),
        shownSongKeys: (
          client.getQueryData<ExploreResult>(queryKey) ??
          useExploreCacheStore.getState().cached?.result
        )?.shownSongKeys,
      });
      useExploreCacheStore.getState().save(result, revision);
      return result;
    },
    initialData: () => useExploreCacheStore.getState().cached?.result,
    initialDataUpdatedAt: () => cachedUpdatedAt(revision),
    enabled: !isStartingUp && playlistsLoaded,
    staleTime: (current) =>
      isSparseExplore(current.state.data) ? SPARSE_STALE_MS : EXPLORE_STALE_MS,
    gcTime: EXPLORE_GC_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
};
