import { useMemo } from 'react';

import type {
  ArtistMetadataCapability,
  MetadataProvider,
} from '@nuclearplayer/plugin-sdk';

import { providersHost } from '../../../services/providersHost';

export const useArtistCapabilities = (
  providerId: string,
): Set<ArtistMetadataCapability> =>
  useMemo(
    () =>
      new Set(
        providersHost.get<MetadataProvider>(providerId, 'metadata')
          ?.artistMetadataCapabilities ?? [],
      ),
    [providerId],
  );
