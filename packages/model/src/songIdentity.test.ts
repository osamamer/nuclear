import {
  canonicalSongId,
  isSameSong,
  normalizeSongArtist,
  normalizeSongTitle,
  sameSongByParts,
  songIdentityKeys,
} from './songIdentity';

const song = (title: string, ...artists: string[]) => ({
  title,
  artists: artists.map((name) => ({ name, roles: [] })),
});

describe('songIdentity', () => {
  it('treats remaster and version suffixes as the same song regardless of source', () => {
    const spotifyCopy = song(
      'Bithibbini Loa La - 2004 Remaster',
      'George Wassouf',
    );
    const youtubeCopy = song(
      'Bithibbini Loa La (2004 Remaster)',
      'George Wassouf',
    );
    const plainCopy = song('Bithibbini Loa La', 'George Wassouf');

    expect(isSameSong(spotifyCopy, youtubeCopy)).toBe(true);
    expect(isSameSong(spotifyCopy, plainCopy)).toBe(true);
    expect(canonicalSongId(spotifyCopy)).toBe(canonicalSongId(youtubeCopy));
    expect(canonicalSongId(spotifyCopy)).toBe(canonicalSongId(plainCopy));
  });

  it('normalizes diacritics, transliteration, and doubled letters in artist names', () => {
    expect(
      isSameSong(
        song('Ademt El Roh', 'Mayada El Hennawy'),
        song('Ademt El Roh', 'Mayada El Henawy'),
      ),
    ).toBe(true);
    expect(
      isSameSong(
        song('Konna Netlaka', 'Fairuz'),
        song('Konna Netlaka', 'Fairouz'),
      ),
    ).toBe(true);
    expect(normalizeSongArtist('bôa')).toBe('boa');
    expect(normalizeSongTitle('Periódico de Ayer (Remastered 2024)')).toBe(
      'periodicodeayer',
    );
  });

  it('matches when a featured artist is listed separately', () => {
    const first = song('Regulate', 'Warren G', 'Nate Dogg');
    const second = song('Regulate (feat. Nate Dogg)', 'Warren G');

    expect(isSameSong(first, second)).toBe(true);
    expect(songIdentityKeys(first)).toContain(canonicalSongId(second));
  });

  it('does not collapse different songs or different artists', () => {
    expect(
      isSameSong(song('Fever', 'Peggy Lee'), song('Fever', 'The Black Keys')),
    ).toBe(false);
    expect(
      sameSongByParts(
        'George Wassouf',
        'El Houb El Awalani - 2000 Digital Remaster',
        'George Wassouf',
        'El Houb El Awalani',
      ),
    ).toBe(true);
    expect(
      sameSongByParts('Radiohead', 'Idioteque', 'Radiohead', 'Everything'),
    ).toBe(false);
  });
});
