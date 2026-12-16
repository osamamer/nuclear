import sortBy from 'lodash-es/sortBy';

import type { StreamCandidate, Track } from '@nuclearplayer/model';

type AlternateTake = {
  pattern: RegExp;
  penalty: number;
};

const ALTERNATE_TAKES: AlternateTake[] = [
  { pattern: /\blive\b|\bin concert\b|\bunplugged\b/, penalty: 40 },
  { pattern: /\bcover(ed)?\b|\btribute\b/, penalty: 50 },
  { pattern: /\bremix(ed)?\b|\brmx\b|\bbootleg\b|\bmashup\b/, penalty: 40 },
  { pattern: /\bsped\s?up\b|\bspeed\s?up\b|\bnightcore\b/, penalty: 60 },
  { pattern: /\bslowed\b|\breverb\b/, penalty: 60 },
  { pattern: /\bkaraoke\b|\bbacking track\b/, penalty: 70 },
  { pattern: /\binstrumental\b/, penalty: 40 },
  { pattern: /\bacoustic\b/, penalty: 25 },
  { pattern: /\b8d\b/, penalty: 50 },
  {
    pattern: /\breaction\b|\breacts?\b|\btutorial\b|\blesson\b|\bhow to play\b/,
    penalty: 70,
  },
  { pattern: /\b\d+\s*hours?\b|\bloop(ed)?\b/, penalty: 40 },
  { pattern: /\blyrics?\b|\bvisuali[sz]er\b/, penalty: 10 },
  { pattern: /\bmusic video\b|\bofficial video\b|\bmv\b/, penalty: 15 },
];

const VARIANT_PATTERNS: Record<string, RegExp> = {
  live: /\blive\b|\bin concert\b|\bunplugged\b/,
  acoustic: /\bacoustic\b|\bunplugged\b/,
  remix: /\bremix(ed)?\b|\brmx\b/,
  cover: /\bcover(ed)?\b/,
  instrumental: /\binstrumental\b|\bkaraoke\b/,
  remastered: /\bremaster(ed)?\b/,
};

const OFFICIAL_AUDIO = /\bofficial audio\b/;
const BRACKETED_AUDIO = /[([]\s*audio\s*[)\]]/;
const DECORATIONS = /\s*[([][^)\]]*[)\]]\s*/g;

const normalize = (value: string): string =>
  value.toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();

const compact = (value: string): string =>
  normalize(value).replace(/[^\p{L}\p{N}]+/gu, '');

const coreTitleOf = (title: string): string =>
  compact(title.replace(DECORATIONS, ' '));

const uploaderScore = (uploader: string | undefined, artists: string[]) => {
  if (!uploader) {
    return 0;
  }
  const channel = normalize(uploader);
  const isArtist = (name: string) => compact(name) === compact(channel);
  const isTopic = artists.some(
    (artist) =>
      channel.endsWith(' - topic') &&
      compact(channel.slice(0, -' - topic'.length)) === compact(artist),
  );
  if (isTopic || artists.some(isArtist)) {
    return 30;
  }
  const compactChannel = compact(channel);
  if (
    artists.some(
      (artist) =>
        compactChannel === `${compact(artist)}vevo` ||
        compactChannel === `${compact(artist)}official`,
    )
  ) {
    return 25;
  }
  return 0;
};

const durationScore = (expectedMs?: number, actualMs?: number): number => {
  if (!expectedMs || !actualMs) {
    return 0;
  }
  const differenceSeconds = Math.abs(expectedMs - actualMs) / 1000;
  if (differenceSeconds <= 2) {
    return 20;
  }
  if (differenceSeconds <= 5) {
    return 15;
  }
  if (differenceSeconds <= 15) {
    return 5;
  }
  if (differenceSeconds <= 30) {
    return 0;
  }
  return -Math.min(50, 10 + differenceSeconds / 6);
};

const scoreCandidate = (
  track: Track,
  candidate: StreamCandidate,
  wantedContext: string,
  variantPattern: RegExp | undefined,
): number => {
  const title = normalize(candidate.title);
  const artists = track.artists.map((artist) => artist.name);
  const trackTitle = coreTitleOf(track.title);

  const alternateTakePenalty = ALTERNATE_TAKES.filter(
    ({ pattern }) => pattern.test(title) && !pattern.test(wantedContext),
  ).reduce((total, { penalty }) => total + penalty, 0);

  const wantedTakeScore = variantPattern
    ? variantPattern.test(title)
      ? 30
      : -60
    : 0;

  const officialAudioScore = OFFICIAL_AUDIO.test(title)
    ? 25
    : BRACKETED_AUDIO.test(title)
      ? 10
      : 0;

  const titleScore =
    trackTitle && compact(title).includes(trackTitle) ? 10 : -25;

  const mentionsArtist = artists.some(
    (artist) =>
      compact(title).includes(compact(artist)) ||
      compact(candidate.uploader ?? '').includes(compact(artist)),
  );

  return (
    officialAudioScore +
    uploaderScore(candidate.uploader, artists) +
    titleScore +
    (mentionsArtist ? 5 : 0) +
    durationScore(track.durationMs, candidate.durationMs) +
    wantedTakeScore -
    alternateTakePenalty
  );
};

const variantPatternFor = (
  track: Track,
  variant: string | undefined,
): RegExp | undefined => {
  if (variant && VARIANT_PATTERNS[variant]) {
    return VARIANT_PATTERNS[variant];
  }
  const trackContext = normalize(track.title);
  return Object.entries(VARIANT_PATTERNS).find(
    ([name, pattern]) => name !== 'remastered' && pattern.test(trackContext),
  )?.[1];
};

export const rankCandidates = (
  track: Track,
  candidates: StreamCandidate[],
  variant?: string,
): StreamCandidate[] => {
  const variantPattern = variantPatternFor(track, variant);
  const wantedContext = normalize(
    [track.title, track.album?.title ?? '', variant ?? ''].join(' '),
  );
  const scored = candidates.map((candidate, index) => ({
    candidate,
    index,
    score: scoreCandidate(track, candidate, wantedContext, variantPattern),
  }));
  return sortBy(scored, [
    (entry) => -entry.score,
    (entry) => -(entry.candidate.stream?.bitrateKbps ?? 0),
    (entry) => entry.index,
  ]).map((entry) => entry.candidate);
};
