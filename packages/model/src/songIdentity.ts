import type { Track } from './index';

const DECORATIONS = /\s*[([][^)\]]*[)\]]\s*/g;
const FEATURING = /\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i;
const VERSION_SUFFIX =
  /\s+[-–—]\s+.*\b(remaster(?:ed)?|version|mix|remix|live|edit|mono|stereo|single|acoustic|demo|digital|session|soundtrack|audio)\b.*$/i;

const compactText = (value: string): string =>
  value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}+/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');

export const normalizeSongArtist = (value: string): string =>
  compactText(value)
    .replaceAll('ou', 'u')
    .replace(/(.)\1+/gu, '$1');

export const normalizeSongTitle = (value: string): string =>
  compactText(
    value
      .replace(DECORATIONS, ' ')
      .replace(FEATURING, '')
      .replace(VERSION_SUFFIX, ''),
  );

type SongLike = Pick<Track, 'title' | 'artists'>;

export const canonicalSongId = (song: SongLike): string => {
  const artist = normalizeSongArtist(song.artists[0]?.name ?? '');
  const title = normalizeSongTitle(song.title);
  return `${artist}::${title}`;
};

export const songIdentityKeys = (song: SongLike): string[] => {
  const title = normalizeSongTitle(song.title);
  if (!title) {
    return [];
  }
  const artists = song.artists
    .map((artist) => normalizeSongArtist(artist.name))
    .filter(Boolean);
  if (artists.length === 0) {
    return [`::${title}`];
  }
  return Array.from(new Set(artists.map((artist) => `${artist}::${title}`)));
};

export const isSameSong = (first: SongLike, second: SongLike): boolean => {
  const firstKeys = songIdentityKeys(first);
  if (firstKeys.length === 0) {
    return false;
  }
  const secondKeys = new Set(songIdentityKeys(second));
  return firstKeys.some((key) => secondKeys.has(key));
};

export const sameSongByParts = (
  firstArtist: string,
  firstTitle: string,
  secondArtist: string,
  secondTitle: string,
): boolean => {
  const first = normalizeSongTitle(firstTitle);
  const second = normalizeSongTitle(secondTitle);
  if (!first || first !== second) {
    return false;
  }
  return normalizeSongArtist(firstArtist) === normalizeSongArtist(secondArtist);
};
