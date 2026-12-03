import range from 'lodash-es/range';

import type { Album, AlbumRef, TrackRef } from '@nuclearplayer/model';

const PROVIDER_ID = 'test-metadata-provider';

const albumRef = (title: string, year: number): AlbumRef => ({
  title,
  artwork: { items: [{ url: `https://img/album-${year}.jpg` }] },
  source: { provider: PROVIDER_ID, id: `album-${year}` },
});

export const PROLIFIC_ALBUMS: AlbumRef[] = [
  albumRef('Greatest Hits', 2000),
  ...range(1999, 1991, -1).map((year) => albumRef(`Album ${year}`, year)),
  albumRef('Rubber Soul', 1965),
];

export const PROLIFIC_TOP_TRACKS: TrackRef[] = range(7).map((index) => ({
  title: `Popular ${index + 1}`,
  artists: [],
  artwork: {
    items: [
      {
        url:
          index === 0
            ? 'https://img/album-1965.jpg'
            : `https://img/single-${index}.jpg`,
      },
    ],
  },
  source: { provider: PROVIDER_ID, id: `popular-${index}` },
}));

export const prolificAlbum = (albumId: string): Album => {
  const ref = PROLIFIC_ALBUMS.find((album) => album.source.id === albumId)!;
  return {
    ...ref,
    artists: [],
    releaseDate: { precision: 'year', dateIso: albumId.replace('album-', '') },
  };
};
