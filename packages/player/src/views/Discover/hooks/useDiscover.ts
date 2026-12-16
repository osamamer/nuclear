import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import type { ArtistRef, Track } from '@nuclearplayer/model';

import { useCoreSetting } from '../../../hooks/useCoreSetting';
import { useProviders } from '../../../hooks/useProviders';
import { resolveAiBackend } from '../../../services/ai/aiClient';
import { curateWithAi } from '../../../services/ai/musicCurator';
import {
  discover,
  resolveArtist,
} from '../../../services/discover/discoverEngine';
import { exploreArtist } from '../../../services/discover/rabbitHole';
import { findNewReleases } from '../../../services/discover/releaseRadar';
import type { TasteProfile } from '../../../services/discover/tasteProfile';
import { buildTasteProfile } from '../../../services/discover/tasteProfile';
import { useAccountStore } from '../../../stores/accountStore';
import { useDiscoverStore } from '../../../stores/discoverStore';
import { useFavoritesStore } from '../../../stores/favoritesStore';
import { usePlaylistStore } from '../../../stores/playlistStore';
import { useProvidersStore } from '../../../stores/providersStore';

const TASTE_STALE_MS = 5 * 60 * 1000;
const RABBIT_HOLE_STALE_MS = 30 * 60 * 1000;
const RADAR_STALE_MS = 6 * 60 * 60 * 1000;
const EMPTY_ARTIST: ArtistRef = { name: '', source: { provider: '', id: '' } };

export const useTasteRevision = (): string => {
  const playlistsLoaded = usePlaylistStore((state) => state.loaded);
  const favoritesLoaded = useFavoritesStore((state) => state.loaded);
  const isSignedIn = useAccountStore((state) => state.session !== null);
  const libraryChangedAt = useAccountStore((state) => state.libraryChangedAt);

  return [
    playlistsLoaded,
    favoritesLoaded,
    isSignedIn,
    libraryChangedAt ?? 0,
  ].join(':');
};

export const tasteProfileQuery = (revision: string) =>
  queryOptions({
    queryKey: ['discover', 'taste', revision],
    queryFn: buildTasteProfile,
    staleTime: TASTE_STALE_MS,
  });

export const useTasteProfile = () =>
  useQuery(tasteProfileQuery(useTasteRevision()));

export const useDiscoverPicks = (profile: TasteProfile | undefined) => {
  const mode = useDiscoverStore((state) => state.mode);
  const seeds = useDiscoverStore((state) => state.seeds);
  const shuffleCount = useDiscoverStore((state) => state.shuffleCount);
  const metadataProviders = useProviders('metadata');
  const discoveryProviders = useProviders('discovery');
  const activeMetadata = useProvidersStore((state) => state.active.metadata);
  const providerKey = [
    activeMetadata,
    metadataProviders.length,
    discoveryProviders.length,
  ].join(':');

  return useQuery({
    queryKey: ['discover', 'picks', mode, seeds, shuffleCount, providerKey],
    queryFn: () => discover({ profile: profile!, mode, seeds }),
    enabled: Boolean(profile),
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
    retry: false,
  });
};

export const useAiBackend = () => {
  const [backend] = useCoreSetting<string>('ai.backend');
  const [apiKey] = useCoreSetting<string>('ai.anthropicApiKey');

  return useQuery({
    queryKey: ['ai', 'backend', backend, Boolean(apiKey)],
    queryFn: resolveAiBackend,
    staleTime: 60 * 1000,
  });
};

export const useAiCurator = (profile: TasteProfile | undefined) => {
  const setAiResult = useDiscoverStore((state) => state.setAiResult);

  return useMutation({
    mutationFn: (request: string) => curateWithAi(request, profile),
    onSuccess: setAiResult,
  });
};

const rabbitHoleKey = (providerId: string, artist: ArtistRef) => [
  'discover',
  'rabbitHole',
  providerId,
  artist.source.id,
];

const rabbitHoleQuery = (providerId: string, artist: ArtistRef) => ({
  queryKey: rabbitHoleKey(providerId, artist),
  queryFn: () => exploreArtist(artist, providerId),
  staleTime: RABBIT_HOLE_STALE_MS,
});

export const useRabbitHoleStep = (
  providerId: string | undefined,
  artist: ArtistRef | undefined,
) =>
  useQuery({
    ...rabbitHoleQuery(providerId ?? '', artist ?? EMPTY_ARTIST),
    enabled: Boolean(providerId && artist),
  });

export const useTrailTracks = (providerId: string | undefined) => {
  const queryClient = useQueryClient();
  return async (trail: ArtistRef[]): Promise<Track[]> => {
    if (!providerId) {
      return [];
    }
    const steps = await Promise.all(
      trail.map((artist) =>
        queryClient.fetchQuery(rabbitHoleQuery(providerId, artist)),
      ),
    );
    return steps.flatMap((step) => step.topTracks.slice(0, 1));
  };
};

export const useResolveArtist = (providerId: string | undefined) =>
  useMutation({
    mutationFn: async (name: string) =>
      providerId ? resolveArtist(name, providerId) : undefined,
  });

export const useReleaseRadar = (profile: TasteProfile | undefined) => {
  const activeMetadata = useProvidersStore((state) => state.active.metadata);
  const metadataProviders = useProviders('metadata');
  const hasArtists = Boolean(profile && profile.artists.length > 0);

  return useQuery({
    queryKey: [
      'discover',
      'radar',
      activeMetadata,
      metadataProviders.length,
      profile?.artists
        .slice(0, 30)
        .map((artist) => artist.name)
        .join('|'),
    ],
    queryFn: () => findNewReleases(profile!),
    enabled: hasArtists,
    staleTime: RADAR_STALE_MS,
    gcTime: RADAR_STALE_MS,
    retry: false,
  });
};
