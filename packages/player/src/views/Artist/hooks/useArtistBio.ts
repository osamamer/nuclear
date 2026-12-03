import { useQuery } from '@tanstack/react-query';

import { artistBioQuery } from '../../../queries/artistBio';

export const useArtistBio = (providerId: string, artistId: string) =>
  useQuery(artistBioQuery(providerId, artistId));
