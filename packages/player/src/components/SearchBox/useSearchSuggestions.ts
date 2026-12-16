import { useQuery } from '@tanstack/react-query';

import type { SearchResults } from '@nuclearplayer/model';
import type { MetadataProvider } from '@nuclearplayer/plugin-sdk';

import { useActiveProvider } from '../../hooks/useActiveProvider';
import { metadataHost } from '../../services/metadataHost';

const SUGGESTED_TRACKS = 4;
const SUGGESTED_ARTISTS = 4;
const SUGGESTED_ALBUMS = 4;
const SUGGESTED_PLAYLISTS = 4;
export const MIN_LIVE_QUERY_LENGTH = 2;

export const useSearchSuggestions = (query: string, isOpen: boolean) => {
  const provider = useActiveProvider('metadata') as
    MetadataProvider | undefined;
  const enabled =
    isOpen && Boolean(provider) && query.length >= MIN_LIVE_QUERY_LENGTH;
  const { data, isFetching } = useQuery<SearchResults>({
    queryKey: ['metadata-search', provider?.id, query],
    queryFn: () => metadataHost.search({ query }),
    enabled,
    staleTime: 5 * 60 * 1000,
  });

  return {
    providerId: provider?.id,
    hasProvider: Boolean(provider),
    isLoading: enabled && isFetching && !data,
    artists: (data?.artists ?? []).slice(0, SUGGESTED_ARTISTS),
    tracks: (data?.tracks ?? []).slice(0, SUGGESTED_TRACKS),
    albums: (data?.albums ?? []).slice(0, SUGGESTED_ALBUMS),
    playlists: (data?.playlists ?? []).slice(0, SUGGESTED_PLAYLISTS),
  };
};
