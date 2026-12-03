import { queryOptions } from '@tanstack/react-query';

import { metadataHost } from '../services/metadataHost';

export const artistBioQuery = (providerId: string, artistId: string) =>
  queryOptions({
    queryKey: ['artist-bio', providerId, artistId],
    queryFn: () => metadataHost.fetchArtistBio(artistId, providerId),
    enabled: Boolean(providerId && artistId),
  });
