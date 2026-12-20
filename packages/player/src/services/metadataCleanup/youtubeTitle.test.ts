import {
  cleanUploader,
  cleanVideoTitle,
  searchQueriesFor,
  titleParts,
} from './youtubeTitle';

describe('cleanVideoTitle', () => {
  it.each([
    [
      'Never Gonna Give You Up (Official Music Video)',
      'Never Gonna Give You Up',
    ],
    ['Song Name [HD]', 'Song Name'],
    ['Song Name (Audio)', 'Song Name'],
    ['Song Name (Lyrics) 2014', 'Song Name'],
    [
      'Julia Boutros   Ya Ossas Platea 2014 VDownloader',
      'Julia Boutros Ya Ossas Platea',
    ],
    [
      'Disco Medley (Live From Astrodome)',
      'Disco Medley (Live From Astrodome)',
    ],
    ['YA RETNY 💖', 'YA RETNY'],
  ])('cleans %j', (title, expected) => {
    expect(cleanVideoTitle(title)).toBe(expected);
  });
});

describe('cleanUploader', () => {
  it.each([
    ['Warda - Topic', 'Warda'],
    ['AdeleVEVO', 'Adele'],
    ['Adele VEVO', 'Adele'],
    ['Émile Simon 💖', 'Émile Simon'],
  ])('cleans %j', (uploader, expected) => {
    expect(cleanUploader(uploader)).toBe(expected);
  });
});

describe('titleParts', () => {
  it('splits artist and title around dashes', () => {
    expect(titleParts('Leila Mourad - Otlob Enaya')).toEqual([
      'Leila Mourad',
      'Otlob Enaya',
    ]);
  });

  it('drops noise parts and keeps both scripts', () => {
    expect(
      titleParts(
        'Nouama Sahnouni - Habeby Man Ana (Audio) / نعمة سحنوني - حبيبى من انا',
      ),
    ).toEqual([
      'Nouama Sahnouni',
      'Habeby Man Ana',
      'نعمة سحنوني',
      'حبيبى من انا',
    ]);
  });
});

describe('searchQueriesFor', () => {
  it('tries the split title first, then the uploader', () => {
    expect(
      searchQueriesFor('Leila Mourad - Otlob Enaya', 'Émile Simon 💖'),
    ).toEqual([
      'Leila Mourad Otlob Enaya',
      'Émile Simon Leila Mourad',
      'Otlob Enaya Leila Mourad',
    ]);
  });

  it('uses the uploader when the title has no artist', () => {
    expect(searchQueriesFor('Lola El Malama', 'Warda El Gazaerya')).toEqual([
      'Warda El Gazaerya Lola El Malama',
      'Lola El Malama',
    ]);
  });
});
