import { omit } from 'lodash-es';

import type { QueueItem, StreamCandidate } from '@nuclearplayer/model';
import { stripResolutionState } from '@nuclearplayer/model';

import { useQueueStore } from '../../stores/queueStore';
import { useSoundStore } from '../../stores/soundStore';
import {
  StreamStatus,
  useStreamStatusStore,
} from '../../stores/streamStatusStore';
import { findDownloadedTrack } from '../downloads/trackDownloadCatalog';
import { Logger } from '../logger';
import { playbackManager } from '../playback';
import { hasActiveStreamingProvider } from '../streamingHost';
import { rememberedStreamId } from '../streamVerification';
import { AudioSourceFactory } from './audioSource';
import { candidatesForTrack } from './candidateSource';
import { streamBlock } from './streamBlock';
import { resolveCandidate, streamPreloader } from './streamPreloader';
import { StreamTiming } from './streamTiming';
import { versionCache } from './versionCache';

const MAX_CANDIDATE_ATTEMPTS = 4;
const TIMED_OUT_ERROR = 'streaming:errors.resolutionTimedOut';

const requiredStreamIdFor = (item: QueueItem): string | undefined => {
  const head = item.track.streamCandidates?.[0];
  return head?.userSelected ? head.id : rememberedStreamId(item.track);
};

export type ResolveOptions = {
  autoPlay: boolean;
  skipDownloadedTrack?: boolean;
  startPositionSeconds?: number;
};

export class StreamResolution {
  private activeController: AbortController | null = null;
  private activeItemId: string | null = null;
  private versionStart: { candidateId: string; position: number } | undefined;
  private resolutionStartedAt = 0;
  private readonly attempts = new Map<string, number>();

  constructor(private readonly audioSourceFactory = new AudioSourceFactory()) {}

  withVersionStart<T>(
    candidateId: string,
    position: number | undefined,
    changeQueue: () => T,
  ): T {
    if (position === undefined) {
      return changeQueue();
    }
    this.versionStart = { candidateId, position };
    try {
      return changeQueue();
    } finally {
      this.versionStart = undefined;
    }
  }

  async resolve(item: QueueItem, options: ResolveOptions): Promise<void> {
    const versionStart = this.versionStart;
    if (
      versionStart &&
      requiredStreamIdFor(item) === versionStart.candidateId
    ) {
      this.versionStart = undefined;
      options = { ...options, startPositionSeconds: versionStart.position };
    }
    const signal = this.supersedeActiveResolution(item.id);
    const timing = new StreamTiming(item.track.title, signal);
    this.resolutionStartedAt = Date.now();
    this.attempts.delete(item.id);
    const { updateItemState } = useQueueStore.getState();
    useSoundStore.setState({ streamLoadingItemId: undefined });

    if (options.autoPlay) {
      useSoundStore.getState().stop();
    }
    updateItemState(item.id, { status: 'loading', error: undefined });

    if (!options.skipDownloadedTrack) {
      try {
        const fileName = await findDownloadedTrack(
          item.track,
          requiredStreamIdFor(item),
        );
        timing.mark('download lookup');
        if (signal.aborted) {
          return;
        }
        if (fileName) {
          const audioSource =
            await this.audioSourceFactory.fromDownloadedFile(fileName);
          if (signal.aborted) {
            return;
          }
          if (options.startPositionSeconds !== undefined) {
            audioSource.startPositionSeconds = options.startPositionSeconds;
          }
          updateItemState(item.id, { status: 'success' });
          this.activeItemId = null;
          useStreamStatusStore.getState().clearFor(item.id);
          playbackManager.startTrack(item, audioSource, {
            autoPlay: options.autoPlay,
          });
          if (options.autoPlay) {
            timing.reportFirstAudio(audioSource);
          }
          return;
        }
      } catch (error) {
        Logger.streaming.warn(
          `Failed to open downloaded track: ${String(error)}`,
        );
      }
    }

    if (signal.aborted) {
      return;
    }
    if (!hasActiveStreamingProvider()) {
      this.failItem(item.id, 'streaming:errors.noProviderAvailable', options);
      return;
    }

    useSoundStore.setState({ streamLoadingItemId: item.id });
    this.report(options, {
      phase: 'searching',
      itemId: item.id,
      title: item.track.title,
    });
    try {
      let timedOut = false;
      const candidates = await candidatesForTrack(item.track, () => {
        timedOut = true;
      });
      timing.mark(
        item.track.streamCandidates === candidates
          ? 'cached versions'
          : 'search',
      );
      if (signal.aborted) {
        return;
      }
      if (!candidates) {
        timing.report('no versions');
        this.failItem(
          item.id,
          timedOut
            ? TIMED_OUT_ERROR
            : this.failureReason('streaming:errors.noCandidatesFound'),
          options,
        );
        return;
      }

      updateItemState(item.id, {
        track: { ...item.track, streamCandidates: candidates },
      });
      await this.tryCandidatesInOrder(
        item,
        candidates,
        signal,
        options,
        timing,
      );
    } finally {
      if (!signal.aborted) {
        useSoundStore.setState({ streamLoadingItemId: undefined });
      }
    }
  }

  async resolveWithFreshStreams(
    item: QueueItem,
    options: ResolveOptions,
  ): Promise<void> {
    const track = {
      ...item.track,
      streamCandidates: item.track.streamCandidates?.map((candidate) =>
        omit(candidate, ['stream', 'lastResolvedAtIso']),
      ),
    };
    useQueueStore.getState().updateItemState(item.id, { track });
    await versionCache.drop(item.track);
    return this.resolve({ ...item, track }, options);
  }

  private async tryCandidatesInOrder(
    item: QueueItem,
    candidates: StreamCandidate[],
    signal: AbortSignal,
    options: ResolveOptions,
    timing: StreamTiming,
  ): Promise<void> {
    if (signal.aborted) {
      return;
    }

    const candidate = candidates.find((current) => !current.failed);
    const attempt = this.attemptsFor(item.id) + 1;
    if (!candidate || attempt > MAX_CANDIDATE_ATTEMPTS) {
      this.failItem(
        item.id,
        this.failureReason('streaming:errors.allCandidatesFailed'),
        options,
      );
      return;
    }
    this.attempts.set(item.id, attempt);
    this.report(options, {
      phase: 'trying',
      itemId: item.id,
      title: item.track.title,
      attempt,
      total: Math.min(MAX_CANDIDATE_ATTEMPTS, candidates.length + attempt - 1),
    });

    const resolved = await resolveCandidate(
      candidate,
      attempt < MAX_CANDIDATE_ATTEMPTS
        ? candidates.find((current) => !current.failed && current !== candidate)
        : undefined,
    );
    timing.mark(
      `${candidate.stream && !resolved?.failed && resolved?.stream === candidate.stream ? 'cached link' : 'link'} #${attempt}`,
    );
    if (signal.aborted) {
      return;
    }
    if (!resolved) {
      this.failItem(item.id, 'streaming:errors.noProviderAvailable', options);
      return;
    }

    if (resolved.failed) {
      if (streamBlock.blockedSince(this.resolutionStartedAt)) {
        this.failItem(item.id, 'streaming:errors.youtubeBlocked', options);
        return;
      }
      if (resolved.timedOut) {
        this.failItem(item.id, TIMED_OUT_ERROR, options);
        return;
      }
      useQueueStore.getState().removeCandidate(item.id, candidate.id);
      void versionCache.forget(item.track, candidate.id);
      const remaining = candidates.filter(
        (current) => current.id !== candidate.id,
      );
      await this.tryCandidatesInOrder(item, remaining, signal, options, timing);
      return;
    }

    useQueueStore.getState().updateCandidate(item.id, resolved);
    void versionCache.promote(item.track, resolved.id);
    await this.startPlayback(item, resolved, signal, options, timing);
  }

  private async startPlayback(
    item: QueueItem,
    candidate: StreamCandidate,
    signal: AbortSignal,
    options: ResolveOptions,
    timing: StreamTiming,
  ): Promise<void> {
    const audioSource = await this.audioSourceFactory.fromCandidate(candidate);
    if (signal.aborted) {
      return;
    }

    if (options.startPositionSeconds !== undefined) {
      audioSource.startPositionSeconds = options.startPositionSeconds;
    }

    useQueueStore.getState().updateItemState(item.id, { status: 'success' });
    this.activeItemId = null;
    this.attempts.delete(item.id);
    this.report(options, {
      phase: 'buffering',
      itemId: item.id,
      title: item.track.title,
    });
    playbackManager.startTrack(item, audioSource, {
      autoPlay: options.autoPlay,
    });
    if (options.autoPlay) {
      timing.reportFirstAudio(audioSource);
    }
  }

  private attemptsFor(itemId: string): number {
    return this.attempts.get(itemId) ?? 0;
  }

  private failureReason(errorKey: string): string {
    if (streamBlock.blockedSince(this.resolutionStartedAt)) {
      return 'streaming:errors.youtubeBlocked';
    }
    return errorKey;
  }

  private resolveInBackground(itemId: string, options: ResolveOptions): void {
    const item = useQueueStore.getState().getItemById(itemId);
    if (!item) {
      return;
    }
    streamPreloader.recover(item, (readyItemId) => {
      const { getCurrentItem, getItemById, updateItemState } =
        useQueueStore.getState();
      const current = getCurrentItem();
      if (current?.id === readyItemId && current.status === 'error') {
        void this.resolve(current, options);
        return;
      }
      if (getItemById(readyItemId)?.status === 'error') {
        updateItemState(readyItemId, { status: 'idle', error: undefined });
      }
    });
  }

  private report(options: ResolveOptions, status: StreamStatus): void {
    if (options.autoPlay) {
      useStreamStatusStore.getState().setStatus(status);
    }
  }

  private failItem(
    itemId: string,
    errorKey: string,
    options: ResolveOptions,
  ): void {
    this.attempts.delete(itemId);
    const item = useQueueStore.getState().getItemById(itemId);
    useQueueStore.getState().updateItemState(itemId, {
      status: 'error',
      error: errorKey,
    });
    this.report(options, {
      phase: 'failed',
      itemId,
      title: item?.track.title ?? '',
      reason: errorKey,
    });
    if (errorKey === TIMED_OUT_ERROR) {
      this.resolveInBackground(itemId, options);
    }
  }

  private supersedeActiveResolution(itemId: string): AbortSignal {
    const previousController = this.activeController;
    const previousItemId = this.activeItemId;
    const controller = new AbortController();
    this.activeController = controller;
    this.activeItemId = itemId;

    previousController?.abort();
    if (previousItemId && previousItemId !== itemId) {
      this.resetAbandonedItem(previousItemId);
    }
    return controller.signal;
  }

  private resetAbandonedItem(itemId: string): void {
    useStreamStatusStore.getState().clearFor(itemId);
    const { getItemById, updateItemState } = useQueueStore.getState();
    const item = getItemById(itemId);
    if (item) {
      updateItemState(itemId, {
        status: undefined,
        error: undefined,
        track: stripResolutionState(item.track),
      });
    }
  }
}

export const streamResolution = new StreamResolution();
