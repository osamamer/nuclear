import { useQuery } from '@tanstack/react-query';

import {
  pluginMarketplaceApi,
  type MarketplacePlugin,
} from '../apis/pluginMarketplaceApi';
import { isCoreProviderId } from '../services/coreProviders';

export const MARKETPLACE_QUERY_KEY = ['marketplace-plugins'];

const STALE_TIME_MS = 5 * 60 * 1000;

export const useMarketplacePlugins = () => {
  return useQuery<MarketplacePlugin[]>({
    queryKey: MARKETPLACE_QUERY_KEY,
    queryFn: async () =>
      (await pluginMarketplaceApi.getPlugins()).filter(
        (plugin) => !isCoreProviderId(plugin.id),
      ),
    staleTime: STALE_TIME_MS,
  });
};
