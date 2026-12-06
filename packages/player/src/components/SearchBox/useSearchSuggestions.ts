import { useQuery } from '@tanstack/react-query';

import type { SearchResults } from '@nuclearplayer/model';
import type { MetadataProvider } from '@nuclearplayer/plugin-sdk';

import { useActiveProvider } from '../../hooks/useActiveProvider';
import { metadataHost } from '../../services/metadataHost';

const SUGGESTED_ARTISTS = 2;
const SUGGESTED_TRACKS = 3;
export const MIN_LIVE_QUERY_LENGTH = 2;

export const useSearchSuggestions = (query: string, isOpen: boolean) => {
  const provider = useActiveProvider('metadata') as
    MetadataProvider | undefined;
  const { data } = useQuery<SearchResults>({
    queryKey: ['metadata-search', provider?.id, query],
    queryFn: () => metadataHost.search({ query }),
    enabled:
      isOpen && Boolean(provider) && query.length >= MIN_LIVE_QUERY_LENGTH,
    staleTime: 5 * 60 * 1000,
  });

  return {
    providerId: provider?.id,
    artists: (data?.artists ?? []).slice(0, SUGGESTED_ARTISTS),
    tracks: (data?.tracks ?? []).slice(0, SUGGESTED_TRACKS),
  };
};
