import { queryOptions, useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';

import type { AlbumRef } from '@nuclearplayer/model';
import type { MetadataProvider } from '@nuclearplayer/plugin-sdk';

import { fetchDiscography } from '../services/discography';
import { mapWithConcurrency } from '../services/discover/discoverEngine';
import { providersHost } from '../services/providersHost';
import { albumDetailsQuery } from './albumDetails';
import { artistBioQuery } from './artistBio';

const DETAILS_STALE_MS = 60 * 60 * 1000;

const providerOf = (providerId: string) =>
  providersHost.get<MetadataProvider>(providerId, 'metadata');

export const artistDiscographyQuery = (providerId: string, artistId: string) =>
  queryOptions({
    queryKey: ['artist-albums', providerId, artistId],
    queryFn: ({ client }) =>
      fetchDiscography(providerId, artistId, async () => {
        const hasBio =
          providerOf(providerId)?.artistMetadataCapabilities?.includes(
            'artistBio',
          );
        if (!hasBio) {
          return undefined;
        }
        const bio = await client.fetchQuery({
          ...artistBioQuery(providerId, artistId),
          staleTime: DETAILS_STALE_MS,
        });
        return bio.name;
      }),
    enabled: Boolean(providerId && artistId),
  });

export const useArtistDiscography = (providerId: string, artistId: string) =>
  useQuery(artistDiscographyQuery(providerId, artistId));

export type DatedAlbum = {
  album: AlbumRef;
  releasedAt?: DateTime;
};

export const useDatedDiscography = (providerId: string, artistId: string) =>
  useQuery({
    queryKey: ['artist-albums-dated', providerId, artistId],
    staleTime: DETAILS_STALE_MS,
    enabled: Boolean(providerId && artistId),
    queryFn: async ({ client }): Promise<DatedAlbum[]> => {
      const { albums } = await client.fetchQuery({
        ...artistDiscographyQuery(providerId, artistId),
        staleTime: DETAILS_STALE_MS,
      });
      const hasDetails =
        providerOf(providerId)?.albumMetadataCapabilities?.includes(
          'albumDetails',
        );
      if (!hasDetails) {
        return albums.map((album) => ({ album }));
      }
      return mapWithConcurrency(albums, async (album) => {
        const details = await client
          .fetchQuery({
            ...albumDetailsQuery(providerId, album.source.id),
            staleTime: DETAILS_STALE_MS,
            retry: false,
          })
          .catch(() => undefined);
        const releasedAt =
          details?.releaseDate &&
          DateTime.fromISO(details.releaseDate.dateIso, { zone: 'utc' });
        return {
          album,
          releasedAt: releasedAt?.isValid ? releasedAt : undefined,
        };
      });
    },
  });
