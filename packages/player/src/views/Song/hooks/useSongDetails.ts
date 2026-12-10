import { useQuery } from '@tanstack/react-query';

import type { Album, Track } from '@nuclearplayer/model';
import type { MetadataProvider } from '@nuclearplayer/plugin-sdk';

import { keyOfTrack } from '../../../services/discover/trackKeys';
import { metadataHost } from '../../../services/metadataHost';
import { providersHost } from '../../../services/providersHost';
import { useProvidersStore } from '../../../stores/providersStore';

const SEARCH_LIMIT = 10;

const findCatalogTrack = async (track: Track): Promise<Track | null> => {
  const artist = track.artists[0]?.name ?? '';
  const results = await metadataHost.search({
    query: `${artist} ${track.title}`.trim(),
    types: ['tracks'],
    limit: SEARCH_LIMIT,
  });
  const key = keyOfTrack(track);
  return (
    results.tracks?.find((candidate) => keyOfTrack(candidate) === key) ?? null
  );
};

const fetchAlbum = async (track: Track): Promise<Album | null> => {
  const albumSource = track.album?.source;
  if (!albumSource) {
    return null;
  }
  const provider = providersHost.get<MetadataProvider>(
    albumSource.provider,
    'metadata',
  );
  if (!provider?.albumMetadataCapabilities?.includes('albumDetails')) {
    return null;
  }
  return metadataHost.fetchAlbumDetails(albumSource.id, albumSource.provider);
};

const merged = (track: Track, catalog: Track | null): Track =>
  catalog
    ? {
        ...track,
        album: track.album ?? catalog.album,
        durationMs: track.durationMs ?? catalog.durationMs,
        spotifyStreamCount:
          track.spotifyStreamCount ?? catalog.spotifyStreamCount,
        trackNumber: track.trackNumber ?? catalog.trackNumber,
        artwork: track.artwork ?? catalog.artwork,
        tags: track.tags ?? catalog.tags,
      }
    : track;

const needsCatalog = (track: Track) =>
  !track.album ||
  track.durationMs === undefined ||
  track.spotifyStreamCount === undefined;

export type SongDetails = {
  track: Track;
  album: Album | null;
};

export const useSongDetails = (track: Track): SongDetails => {
  const activeMetadata = useProvidersStore((state) => state.active.metadata);
  const { data } = useQuery({
    queryKey: [
      'song',
      'details',
      keyOfTrack(track),
      track.source.provider,
      track.source.id,
      track.album?.source?.id ?? track.album?.title,
      track.durationMs,
      activeMetadata,
    ],
    queryFn: async () => {
      const catalog = needsCatalog(track)
        ? await findCatalogTrack(track).catch(() => null)
        : null;
      const enriched = merged(track, catalog);
      const album = await fetchAlbum(enriched).catch(() => null);
      return { track: enriched, album };
    },
    staleTime: 60 * 60 * 1000,
  });
  return data ?? { track, album: null };
};
