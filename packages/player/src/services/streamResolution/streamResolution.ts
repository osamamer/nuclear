import { omit } from 'lodash-es';

import type { QueueItem, StreamCandidate } from '@nuclearplayer/model';
import { stripResolutionState } from '@nuclearplayer/model';

import { useQueueStore } from '../../stores/queueStore';
import { useSoundStore } from '../../stores/soundStore';
import { findDownloadedTrack } from '../downloads/trackDownloadCatalog';
import { Logger } from '../logger';
import { playbackManager } from '../playback';
import { hasActiveStreamingProvider, streamingHost } from '../streamingHost';
import { rememberedStreamId } from '../streamVerification';
import { AudioSourceFactory } from './audioSource';
import { candidatesForTrack } from './candidateSource';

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
          playbackManager.startTrack(item, audioSource, {
            autoPlay: options.autoPlay,
          });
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
      this.failItem(item.id, 'streaming:errors.noProviderAvailable');
      return;
    }

    useSoundStore.setState({ streamLoadingItemId: item.id });
    try {
      const candidates = await candidatesForTrack(item.track);
      if (signal.aborted) {
        return;
      }
      if (!candidates) {
        this.failItem(item.id, 'streaming:errors.noCandidatesFound');
        return;
      }

      updateItemState(item.id, {
        track: { ...item.track, streamCandidates: candidates },
      });
      await this.tryCandidatesInOrder(item, candidates, signal, options);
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
    return this.resolve({ ...item, track }, options);
  }

  private async tryCandidatesInOrder(
    item: QueueItem,
    candidates: StreamCandidate[],
    signal: AbortSignal,
    options: ResolveOptions,
  ): Promise<void> {
    if (signal.aborted) {
      return;
    }

    const candidate = candidates.find((current) => !current.failed);
    if (!candidate) {
      this.failItem(item.id, 'streaming:errors.allCandidatesFailed');
      return;
    }

    const resolved = await streamingHost.resolveStreamForCandidate(candidate);
    if (signal.aborted) {
      return;
    }
    if (!resolved) {
      this.failItem(item.id, 'streaming:errors.noProviderAvailable');
      return;
    }

    if (resolved.failed) {
      useQueueStore.getState().removeCandidate(item.id, candidate.id);
      const remaining = candidates.filter(
        (current) => current.id !== candidate.id,
      );
      await this.tryCandidatesInOrder(item, remaining, signal, options);
      return;
    }

    useQueueStore.getState().updateCandidate(item.id, resolved);
    await this.startPlayback(item, resolved, signal, options);
  }

  private async startPlayback(
    item: QueueItem,
    candidate: StreamCandidate,
    signal: AbortSignal,
    options: ResolveOptions,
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
    playbackManager.startTrack(item, audioSource, {
      autoPlay: options.autoPlay,
    });
  }

  private failItem(itemId: string, errorKey: string): void {
    useQueueStore.getState().updateItemState(itemId, {
      status: 'error',
      error: errorKey,
    });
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
