import uniqBy from 'lodash-es/uniqBy';

import type { AlbumRef, Track } from '@nuclearplayer/model';
import type { MetadataProvider } from '@nuclearplayer/plugin-sdk';

import { normalizeName, normalizeTitle } from './discover/trackKeys';
import { metadataHost } from './metadataHost';
import { providersHost } from './providersHost';

const SEARCH_LIMIT = 50;
const COMPILATION_TITLE =
  /\b(best of|greatest|hits|collection|complete|essentials?|anthology|treasures|favou?rites|vol(ume)?\.?\s*\d+|original recordings|karaoke|live (at|in|from)|remaster(ed)?|deluxe|remix(es)?)\b/i;

export type Discography = {
  albums: AlbumRef[];
  byRelevance: AlbumRef[];
};

const searchAlbumsBy = async (
  artistName: string,
  artistId: string,
  providerId: string,
): Promise<AlbumRef[]> => {
  const provider = providersHost.get<MetadataProvider>(providerId, 'metadata');
  const canSearch =
    provider?.searchCapabilities?.includes('albums') ||
    provider?.searchCapabilities?.includes('unified');
  if (!canSearch) {
    return [];
  }
  try {
    const { albums = [] } = await metadataHost.search(
      { query: artistName, types: ['albums'], limit: SEARCH_LIMIT },
      providerId,
    );
    return albums.filter((album) =>
      album.artists?.some((artist) => artist.source?.id === artistId),
    );
  } catch {
    return [];
  }
};

export const fetchDiscography = async (
  providerId: string,
  artistId: string,
  loadArtistName: () => Promise<string | undefined>,
): Promise<Discography> => {
  const [releases, byRelevance] = await Promise.all([
    metadataHost.fetchArtistAlbums(artistId, providerId),
    loadArtistName()
      .catch(() => undefined)
      .then((name) => (name ? searchAlbumsBy(name, artistId, providerId) : [])),
  ]);
  return {
    albums: uniqBy([...releases, ...byRelevance], (album) => album.source.id),
    byRelevance,
  };
};

const artworkUrls = (item: Pick<AlbumRef, 'artwork'>): string[] =>
  item.artwork?.items.map(({ url }) => url) ?? [];

export const pickEssentialAlbums = (
  { albums, byRelevance }: Discography,
  popularTracks: Track[],
  limit: number,
): AlbumRef[] => {
  const withPopularTracks = popularTracks.flatMap((track) => {
    const covers = new Set(artworkUrls(track));
    return albums.filter((album) =>
      artworkUrls(album).some((url) => covers.has(url)),
    );
  });
  const ranked = [...withPopularTracks, ...byRelevance, ...albums];
  const isCompilation = (album: AlbumRef) =>
    COMPILATION_TITLE.test(album.title);

  return uniqBy(
    [
      ...ranked.filter((album) => !isCompilation(album)),
      ...ranked.filter(isCompilation),
    ],
    (album) => normalizeTitle(album.title) || normalizeName(album.title),
  ).slice(0, limit);
};
