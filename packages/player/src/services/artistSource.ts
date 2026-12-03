import type { ArtistCredit, ProviderRef } from '@nuclearplayer/model';

import {
  activeMetadataProvider,
  resolveArtist,
} from './discover/discoverEngine';
import { providersHost } from './providersHost';

export const findArtistSource = async (
  artist: Pick<ArtistCredit, 'name' | 'source'>,
): Promise<ProviderRef | undefined> => {
  if (
    artist.source &&
    providersHost.get(artist.source.provider, 'metadata') !== undefined
  ) {
    return artist.source;
  }

  const provider = activeMetadataProvider();
  if (!provider) {
    return undefined;
  }
  const match = await resolveArtist(artist.name, provider.id);
  return match && { provider: provider.id, id: match.source.id };
};
