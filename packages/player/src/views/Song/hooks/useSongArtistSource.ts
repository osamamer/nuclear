import { useQuery } from '@tanstack/react-query';

import type { Track } from '@nuclearplayer/model';
import type {
  ArtistMetadataCapability,
  MetadataProvider,
} from '@nuclearplayer/plugin-sdk';

import { useProviders } from '../../../hooks/useProviders';
import { findArtistSource } from '../../../services/artistSource';
import { providersHost } from '../../../services/providersHost';
import { useProvidersStore } from '../../../stores/providersStore';

export const useSongArtistSource = (track: Track) => {
  const artist = track.artists[0];
  const activeMetadata = useProvidersStore((state) => state.active.metadata);
  const providers = useProviders('metadata');
  const { data: source } = useQuery({
    queryKey: [
      'song',
      'artistSource',
      artist?.name,
      artist?.source?.provider,
      artist?.source?.id,
      activeMetadata,
      providers.length,
    ],
    queryFn: async () =>
      (artist ? await findArtistSource(artist) : null) ?? null,
    enabled: Boolean(artist),
  });
  const supports = (capability: ArtistMetadataCapability) =>
    Boolean(
      source &&
      providersHost
        .get<MetadataProvider>(source.provider, 'metadata')
        ?.artistMetadataCapabilities?.includes(capability),
    );

  return { artist, source: source ?? undefined, supports };
};
