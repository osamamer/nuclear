import type { Track } from '@nuclearplayer/model';
import { normalizeSongArtist, normalizeSongTitle } from '@nuclearplayer/model';

import { cleanVideoTitle, isDerivativeUpload } from './youtubeTitle';

export type VideoInfo = {
  title: string;
  uploader: string;
  durationMs?: number;
};

const MAX_DURATION_GAP_MS = 20_000;
const MIN_TITLE_LENGTH = 2;

const compact = (value: string): string =>
  value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}+/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');

const durationFits = (video: VideoInfo, candidate: Track): boolean => {
  if (!video.durationMs || !candidate.durationMs) {
    return true;
  }
  return (
    Math.abs(video.durationMs - candidate.durationMs) <= MAX_DURATION_GAP_MS
  );
};

const titleFits = (haystack: string, candidate: Track): boolean => {
  const title = normalizeSongTitle(candidate.title);
  return title.length >= MIN_TITLE_LENGTH && haystack.includes(title);
};

const artistFits = (haystack: string, candidate: Track): boolean =>
  candidate.artists.some((artist) => {
    const name = normalizeSongArtist(artist.name);
    return name.length >= MIN_TITLE_LENGTH && haystack.includes(name);
  });

const derivativeMismatch = (video: VideoInfo, candidate: Track): boolean =>
  isDerivativeUpload(candidate.title) &&
  !isDerivativeUpload(`${video.title} ${video.uploader}`);

const durationGap = (video: VideoInfo, candidate: Track): number =>
  video.durationMs && candidate.durationMs
    ? Math.abs(video.durationMs - candidate.durationMs)
    : MAX_DURATION_GAP_MS;

export const bestSpotifyMatch = (
  video: VideoInfo,
  candidates: Track[],
): Track | undefined => {
  const cleaned = cleanVideoTitle(video.title);
  const titleHaystack = compact(cleaned);
  const artistHaystack = normalizeSongArtist(`${cleaned} ${video.uploader}`);
  return candidates
    .filter(
      (candidate) =>
        titleFits(titleHaystack, candidate) &&
        artistFits(artistHaystack, candidate) &&
        durationFits(video, candidate) &&
        !derivativeMismatch(video, candidate),
    )
    .sort(
      (first, second) =>
        normalizeSongTitle(second.title).length -
          normalizeSongTitle(first.title).length ||
        durationGap(video, first) - durationGap(video, second),
    )[0];
};

export const keepsOriginalRecording = (video: VideoInfo): boolean =>
  !isDerivativeUpload(`${video.title} ${video.uploader}`);
