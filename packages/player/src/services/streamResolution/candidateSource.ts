import without from 'lodash-es/without';

import type { StreamCandidate, Track } from '@nuclearplayer/model';

import { providersHost } from '../providersHost';
import { isStreamExpired, streamingHost } from '../streamingHost';
import { rememberedStreamId, streamVerification } from '../streamVerification';
import { rankCandidates } from '../versions/candidateRanking';
import { isTimeoutError } from './streamTimeouts';
import { versionCache } from './versionCache';

const searchCandidates = async (
  track: Track,
  onTimeout?: () => void,
): Promise<StreamCandidate[] | undefined> => {
  const remembered = await versionCache.get(track);
  if (remembered?.length) {
    return remembered;
  }
  const result = await streamingHost.resolveCandidatesForTrack(track);
  if (!result.success) {
    if (isTimeoutError(result.error)) {
      onTimeout?.();
    }
    return undefined;
  }
  const ranked = rankCandidates(track, result.candidates);
  void versionCache.set(track, ranked);
  return ranked;
};

export const candidatesForTrack = async (
  track: Track,
  onTimeout?: () => void,
): Promise<StreamCandidate[] | undefined> => {
  const cached = track.streamCandidates;
  if (cached?.[0]?.userSelected) {
    return cached;
  }
  const pickedId = rememberedStreamId(track);
  const isCacheUsable =
    cached?.length &&
    !cached.some(isStreamExpired) &&
    (!pickedId || cached.some((candidate) => candidate.id === pickedId));
  if (cached && isCacheUsable) {
    const picked = cached.find((candidate) => candidate.id === pickedId);
    return picked ? [picked, ...without(cached, picked)] : cached;
  }

  const [ranked, verifiedStream] = await Promise.all([
    searchCandidates(track, onTimeout),
    streamVerification.getVerifiedStream(track),
  ]);

  if (!ranked) {
    return undefined;
  }

  if (!verifiedStream) {
    return ranked;
  }

  const verified = ranked.find(
    (candidate) => candidate.id === verifiedStream.streamId,
  ) ?? {
    id: verifiedStream.streamId,
    title: track.title,
    failed: false,
    source: {
      provider: providersHost.getActive('streaming')!,
      id: verifiedStream.streamId,
    },
  };

  return [verified, ...without(ranked, verified)];
};
