import { DateTime } from 'luxon';

import type { Album, AlbumRef } from '@nuclearplayer/model';
import type { MetadataProvider } from '@nuclearplayer/plugin-sdk';

import { metadataHost } from '../metadataHost';
import {
  activeMetadataProvider,
  mapWithConcurrency,
  resolveArtist,
} from './discoverEngine';
import type { TasteProfile } from './tasteProfile';

export const RADAR_WINDOW_DAYS = 90;
const RADAR_ARTIST_LIMIT = 30;
const RELEASES_PER_ARTIST = 3;

export type RadarRelease = {
  album: Album;
  artistName: string;
  releasedAt: DateTime;
  providerId: string;
};

export const supportsReleaseRadar = (provider: MetadataProvider | undefined) =>
  Boolean(
    provider?.artistMetadataCapabilities?.includes('artistAlbums') &&
    provider.albumMetadataCapabilities?.includes('albumDetails'),
  );

const releaseDateOf = (album: Album): DateTime | undefined => {
  if (!album.releaseDate || album.releaseDate.precision === 'year') {
    return undefined;
  }
  const parsed = DateTime.fromISO(album.releaseDate.dateIso);
  return parsed.isValid ? parsed : undefined;
};

const latestReleasesFor = async (
  artistName: string,
  providerId: string,
): Promise<AlbumRef[]> => {
  const artist = await resolveArtist(artistName, providerId);
  if (!artist) {
    return [];
  }
  const albums = await metadataHost
    .fetchArtistAlbums(artist.source.id, providerId)
    .catch((): AlbumRef[] => []);
  return albums.slice(0, RELEASES_PER_ARTIST);
};

export const findNewReleases = async (
  profile: TasteProfile,
  now: DateTime = DateTime.now(),
): Promise<RadarRelease[]> => {
  const provider = activeMetadataProvider();
  if (!provider || !supportsReleaseRadar(provider)) {
    return [];
  }
  const cutoff = now.minus({ days: RADAR_WINDOW_DAYS }).startOf('day');
  const artists = profile.artists.slice(0, RADAR_ARTIST_LIMIT);

  const perArtist = await mapWithConcurrency(artists, async (artist) => {
    const refs = await latestReleasesFor(artist.name, provider.id);
    const details = await Promise.all(
      refs.map((ref) =>
        metadataHost
          .fetchAlbumDetails(ref.source.id, provider.id)
          .catch(() => undefined),
      ),
    );
    return details.flatMap((album): RadarRelease[] => {
      const releasedAt = album && releaseDateOf(album);
      if (!album || !releasedAt || releasedAt < cutoff || releasedAt > now) {
        return [];
      }
      return [
        { album, artistName: artist.name, releasedAt, providerId: provider.id },
      ];
    });
  });

  const seen = new Set<string>();
  return perArtist
    .flat()
    .filter((release) => {
      if (seen.has(release.album.source.id)) {
        return false;
      }
      seen.add(release.album.source.id);
      return true;
    })
    .sort(
      (first, second) =>
        second.releasedAt.toMillis() - first.releasedAt.toMillis(),
    );
};
