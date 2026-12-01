import { DateTime } from 'luxon';

import type { TasteProfile } from './tasteProfile';

export type PromptSuggestion = {
  key: string;
  params?: Record<string, string>;
};

type SuggestionInput = {
  profile?: TasteProfile;
  now?: DateTime;
  random?: () => number;
};

const SUGGESTION_COUNT = 6;
const ARTIST_POOL = 10;

const ARTIST_TEMPLATES = [
  'likeButDarker',
  'likeButBrighter',
  'deepCutsFrom',
  'influencesOf',
  'sceneOf',
  'liveFeelOf',
] as const;

const WILDCARDS = [
  'decadeGems',
  'regionTour',
  'oneHitWonders',
  'instrumentalJourney',
  'debutAlbums',
  'coverVersions',
  'soundtrackOnly',
] as const;

const EVERGREEN = ['focus', 'workout', 'roadTrip', 'deepCuts'] as const;

const DECADES = ['1960s', '1970s', '1980s', '1990s', '2000s', '2010s'];
const REGIONS = [
  'brazil',
  'japan',
  'westAfrica',
  'scandinavia',
  'france',
  'korea',
  'turkey',
  'argentina',
];

const pickOne = <T>(items: readonly T[], random: () => number): T =>
  items[Math.floor(random() * items.length) % items.length];

const shuffled = <T>(items: readonly T[], random: () => number): T[] => {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
};

export const timeOfDaySlot = (now: DateTime) => {
  const { hour, weekday } = now;
  if (weekday === 5 && hour >= 17) {
    return 'fridayNight';
  }
  if (weekday >= 6 && hour >= 6 && hour < 12) {
    return 'weekendMorning';
  }
  if (hour >= 5 && hour < 12) {
    return 'morning';
  }
  if (hour >= 12 && hour < 17) {
    return 'afternoon';
  }
  if (hour >= 17 && hour < 22) {
    return 'evening';
  }
  return 'lateNight';
};

export const seasonOf = (now: DateTime) => {
  const { month } = now;
  if (month === 12 || month <= 2) {
    return 'winter';
  }
  if (month <= 5) {
    return 'spring';
  }
  if (month <= 8) {
    return 'summer';
  }
  return 'autumn';
};

const artistSuggestions = (
  profile: TasteProfile | undefined,
  random: () => number,
): PromptSuggestion[] => {
  const artists = shuffled(
    (profile?.artists ?? []).slice(0, ARTIST_POOL).map((artist) => artist.name),
    random,
  );
  if (artists.length === 0) {
    return [];
  }

  const templates = shuffled(ARTIST_TEMPLATES, random);
  const suggestions: PromptSuggestion[] = [
    { key: templates[0], params: { artist: artists[0] } },
  ];
  if (artists.length > 1) {
    suggestions.push({
      key: 'blend',
      params: { first: artists[0], second: artists[1] },
    });
  }
  suggestions.push({
    key: templates[1],
    params: { artist: artists[artists.length > 2 ? 2 : 0] },
  });

  const forgotten = profile?.forgottenFavorites[0]?.artists[0]?.name;
  if (forgotten) {
    suggestions.push({ key: 'bringBack', params: { artist: forgotten } });
  }
  return suggestions;
};

const wildcardSuggestion = (random: () => number): PromptSuggestion => {
  const key = pickOne(WILDCARDS, random);
  if (key === 'decadeGems') {
    return { key, params: { decade: pickOne(DECADES, random) } };
  }
  if (key === 'regionTour') {
    return { key, params: { region: pickOne(REGIONS, random) } };
  }
  return { key };
};

export const buildPromptSuggestions = ({
  profile,
  now = DateTime.now(),
  random = Math.random,
}: SuggestionInput): PromptSuggestion[] => {
  const context: PromptSuggestion[] = [
    { key: timeOfDaySlot(now) },
    { key: seasonOf(now) },
  ];
  const personal = artistSuggestions(profile, random).slice(0, 3);
  const fillers = [
    wildcardSuggestion(random),
    ...shuffled(EVERGREEN, random).map((key) => ({ key })),
  ];

  const [timely, ...rest] = [...context, ...personal, ...fillers].slice(
    0,
    SUGGESTION_COUNT,
  );
  return [timely, ...shuffled(rest, random)];
};
