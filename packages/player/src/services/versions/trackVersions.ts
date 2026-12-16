import omit from 'lodash-es/omit';

import type { StreamCandidate, Track } from '@nuclearplayer/model';
import { stripResolutionState } from '@nuclearplayer/model';

import { useQueueStore } from '../../stores/queueStore';
import { useStreamVerificationStore } from '../../stores/streamVerificationStore';
import { keyOfTrack } from '../discover/trackKeys';
import { playbackManager } from '../playback';
import { hasFreshStream, streamingHost } from '../streamingHost';
import { streamResolution } from '../streamResolution';
import { rankCandidates } from './candidateRanking';

export const VERSION_VARIANTS = [
  'original',
  'live',
  'acoustic',
  'remix',
  'cover',
  'instrumental',
  'remastered',
] as const;

export type VersionVariant = (typeof VERSION_VARIANTS)[number];

const searchTrackFor = (track: Track, variant: VersionVariant): Track =>
  variant === 'original'
    ? stripResolutionState(track)
    : { ...stripResolutionState(track), title: `${track.title} ${variant}` };

export const findVersions = async (
  track: Track,
  variant: VersionVariant,
): Promise<StreamCandidate[]> => {
  const result = await streamingHost.resolveCandidatesForTrack(
    searchTrackFor(track, variant),
  );
  if (!result.success) {
    throw new Error(result.error);
  }
  return rankCandidates(track, result.candidates, variant);
};

export const findVersionsByQuery = async (
  track: Track,
  customQuery: string,
  rawOrder = false,
): Promise<StreamCandidate[]> => {
  const trimmed = customQuery.trim();
  if (!trimmed) {
    return [];
  }
  const result = await streamingHost.resolveCandidatesForTrack({
    ...stripResolutionState(track),
    title: trimmed,
    artists: [{ name: '', roles: [] }],
  });
  if (!result.success) {
    throw new Error(result.error);
  }
  return rawOrder
    ? result.candidates
    : rankCandidates(track, result.candidates);
};

const YOUTUBE_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

export const extractYoutubeVideoId = (input: string): string | null => {
  const trimmed = input.trim();
  if (YOUTUBE_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return YOUTUBE_ID_PATTERN.test(id) ? id : null;
    }
    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com'
    ) {
      const queryId = parsed.searchParams.get('v') ?? '';
      if (YOUTUBE_ID_PATTERN.test(queryId)) {
        return queryId;
      }
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        (segments[0] === 'shorts' || segments[0] === 'embed') &&
        segments[1] &&
        YOUTUBE_ID_PATTERN.test(segments[1])
      ) {
        return segments[1];
      }
    }
  } catch {
    return null;
  }
  return null;
};

export const resolveDirectVersion = async (
  input: string,
  providerId: string,
  fallbackTitle: string,
): Promise<StreamCandidate> => {
  const videoId = extractYoutubeVideoId(input);
  const id = videoId ?? input.trim();
  const base: StreamCandidate = {
    id,
    title: fallbackTitle,
    thumbnail: videoId
      ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
      : undefined,
    failed: false,
    source: { provider: providerId, id },
  };
  const resolved = await resolveVersionPreview(base);
  return {
    ...resolved,
    title: resolved.stream?.title || resolved.title,
    durationMs: resolved.durationMs ?? resolved.stream?.durationMs,
  };
};

const isSameTrack = (first: Track, second: Track) =>
  (first.source.provider === second.source.provider &&
    first.source.id === second.source.id) ||
  keyOfTrack(first) === keyOfTrack(second);

const chosenCandidate = (candidate: StreamCandidate): StreamCandidate => ({
  ...(hasFreshStream(candidate)
    ? candidate
    : omit(candidate, ['stream', 'lastResolvedAtIso'])),
  failed: false,
  userSelected: true,
});

const trackWithVersion = (track: Track, candidate: StreamCandidate): Track => ({
  ...track,
  streamCandidates: [
    chosenCandidate(candidate),
    ...(track.streamCandidates ?? []).filter(
      (current) => current.id !== candidate.id,
    ),
  ],
});

export const applyVersion = async (
  track: Track,
  candidate: StreamCandidate,
  remember: boolean,
  playlistId?: string,
  startPositionSeconds?: number,
): Promise<void> => {
  if (remember) {
    await useStreamVerificationStore
      .getState()
      .saveVerification(track, candidate.id);
  }

  const queue = useQueueStore.getState();
  const currentItem = queue.getCurrentItem();
  if (
    currentItem &&
    isSameTrack(currentItem.track, track) &&
    (!playlistId || currentItem.playlistId === playlistId)
  ) {
    streamResolution.withVersionStart(candidate.id, startPositionSeconds, () =>
      queue.updateItemState(currentItem.id, {
        status: 'idle',
        error: undefined,
        track: trackWithVersion(currentItem.track, candidate),
      }),
    );
    return;
  }

  const replaced = streamResolution.withVersionStart(
    candidate.id,
    startPositionSeconds,
    () =>
      queue.replaceQueue([track], playlistId, 0, {
        selectedVersion: chosenCandidate(candidate),
      }),
  );
  if (replaced) {
    playbackManager.play();
  }
};

export const resolveVersionPreview = async (
  candidate: StreamCandidate,
): Promise<StreamCandidate> => {
  const resolved = await streamingHost.resolveStreamForCandidate(candidate);
  if (!resolved || resolved.failed || !resolved.stream) {
    throw new Error('Could not load this version');
  }
  return resolved;
};
