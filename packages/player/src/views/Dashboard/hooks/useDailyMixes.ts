import { useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { useRef } from 'react';

import { useProviders } from '../../../hooks/useProviders';
import {
  buildDailyMixes,
  isSparseMixes,
  type DailyMix,
} from '../../../services/discover/dailyMixes';
import {
  useDailyMixesStore,
  type CachedMixes,
} from '../../../stores/dailyMixesStore';
import { usePlaylistStore } from '../../../stores/playlistStore';
import { useProvidersStore } from '../../../stores/providersStore';
import { useStartupStore } from '../../../stores/startupStore';
import {
  tasteProfileQuery,
  useTasteRevision,
} from '../../Discover/hooks/useDiscover';

const SPARSE_RETRY_MS = 30 * 60 * 1000;

const todaysMixes = (day: string) => {
  const cached = useDailyMixesStore.getState().cached;
  return cached?.day === day ? cached.mixes : undefined;
};

const trackCount = (mixes: DailyMix[]) =>
  mixes.reduce((total, mix) => total + mix.tracks.length, 0);

const canReuse = (
  cached: CachedMixes | null,
  day: string,
  revision: string,
): cached is CachedMixes => {
  if (!cached || cached.day !== day) {
    return false;
  }
  if (!isSparseMixes(cached.mixes)) {
    return true;
  }
  return (
    cached.revision === revision &&
    Date.now() - (cached.savedAt ?? 0) < SPARSE_RETRY_MS
  );
};

export const useDailyMixes = () => {
  const day = DateTime.now().toISODate() ?? '';
  const isStartingUp = useStartupStore((state) => state.isStartingUp);
  const playlistsLoaded = usePlaylistStore((state) => state.loaded);
  const activeMetadata = useProvidersStore((state) => state.active.metadata);
  const activeDiscovery = useProvidersStore((state) => state.active.discovery);
  const metadataProviders = useProviders('metadata');
  const discoveryProviders = useProviders('discovery');
  const revision = useTasteRevision();
  const isRebuildRequested = useRef(false);

  const query = useQuery<DailyMix[]>({
    queryKey: [
      'dailyMixes',
      day,
      activeMetadata,
      activeDiscovery,
      metadataProviders.length,
      discoveryProviders.length,
      revision,
    ],
    queryFn: async ({ client }) => {
      const cached = useDailyMixesStore.getState().cached;
      const isRebuild = isRebuildRequested.current;
      isRebuildRequested.current = false;
      if (!isRebuild && canReuse(cached, day, revision)) {
        return cached.mixes;
      }
      const built = await buildDailyMixes({
        profile: await client.fetchQuery(tasteProfileQuery(revision)),
      });
      const previous = cached?.day === day ? cached.mixes : [];
      const mixes =
        isRebuild || trackCount(built) >= trackCount(previous)
          ? built
          : previous;
      useDailyMixesStore.getState().save(day, mixes, revision);
      return mixes;
    },
    placeholderData: () => todaysMixes(day),
    enabled: !isStartingUp && playlistsLoaded,
    staleTime: (current) =>
      isSparseMixes(current.state.data ?? []) ? SPARSE_RETRY_MS : Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });

  const rebuild = () => {
    isRebuildRequested.current = true;
    return query.refetch();
  };

  return { ...query, rebuild };
};
