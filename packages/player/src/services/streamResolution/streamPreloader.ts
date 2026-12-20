import omit from 'lodash-es/omit';

import { audioPrefetch } from '@nuclearplayer/hifi';
import type { QueueItem, StreamCandidate, Track } from '@nuclearplayer/model';
import { stripResolutionState } from '@nuclearplayer/model';

import { useQueueStore } from '../../stores/queueStore';
import { findDownloadedTrack } from '../downloads/trackDownloadCatalog';
import { Logger } from '../logger';
import {
  hasActiveStreamingProvider,
  hasFreshStream,
  streamingHost,
} from '../streamingHost';
import { rememberedStreamId } from '../streamVerification';
import { commands } from '../tauri/bindings';
import { AudioSourceFactory } from './audioSource';
import { candidatesForTrack } from './candidateSource';
import { streamBlock } from './streamBlock';
import { isTimeoutError } from './streamTimeouts';

const MAX_CONCURRENT_PRELOADS = 2;
const MAX_CANDIDATES_PER_PRELOAD = 2;
const RECOVERY_ATTEMPTS = 3;
const RECOVERY_DELAY_MS = 3000;

type PreloadOptions = {
  track?: Track;
  maxCandidates?: number;
  onTimeout?: () => void;
};

const HEDGE_AFTER_MS = 1500;
const HEDGE_KEEP_MS = 60_000;

type ResolvedCandidate = Awaited<
  ReturnType<typeof streamingHost.resolveStreamForCandidate>
>;

const hedged = new Map<string, Promise<ResolvedCandidate>>();

const startHedge = (candidate: StreamCandidate | undefined): void => {
  if (
    !candidate ||
    candidate.failed ||
    hasFreshStream(candidate) ||
    hedged.has(candidate.id) ||
    streamBlock.isBlocked()
  ) {
    return;
  }
  hedged.set(candidate.id, streamingHost.resolveStreamForCandidate(candidate));
  setTimeout(() => hedged.delete(candidate.id), HEDGE_KEEP_MS);
};

export const resolveCandidate = async (
  candidate: StreamCandidate,
  backup?: StreamCandidate,
): Promise<ResolvedCandidate> => {
  const pending = hedged.get(candidate.id);
  if (pending) {
    hedged.delete(candidate.id);
    return pending;
  }
  const timer = setTimeout(() => startHedge(backup), HEDGE_AFTER_MS);
  try {
    return await streamingHost.resolveStreamForCandidate(candidate);
  } finally {
    clearTimeout(timer);
  }
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const retryableTrack = (track: Track): Track => {
  const candidates = (track.streamCandidates ?? []).map((candidate) => ({
    ...omit(candidate, ['stream', 'lastResolvedAtIso']),
    failed: false,
  }));
  return candidates.length > 0
    ? { ...track, streamCandidates: candidates }
    : stripResolutionState(track);
};

const isPickOverridden = (
  current: StreamCandidate[] | undefined,
  preloaded: StreamCandidate[],
): boolean => {
  const head = current?.[0];
  return Boolean(head?.userSelected && head.id !== preloaded[0]?.id);
};

export class StreamPreloader {
  private pending: string[] = [];
  private readonly running = new Set<string>();
  private readonly preloaded = new Set<string>();
  private readonly recovering = new Set<string>();

  constructor(private readonly audioSourceFactory = new AudioSourceFactory()) {}

  sync(upcomingItemIds: string[]): void {
    this.pending = this.pending.filter((id) => upcomingItemIds.includes(id));
    const queuedIds = new Set(
      useQueueStore.getState().items.map((item) => item.id),
    );
    for (const id of this.preloaded) {
      if (!queuedIds.has(id)) {
        this.preloaded.delete(id);
      }
    }
    for (const id of upcomingItemIds) {
      if (
        !this.running.has(id) &&
        !this.pending.includes(id) &&
        !this.isReady(id)
      ) {
        this.pending.push(id);
      }
    }
    this.pump();
  }

  recover(item: QueueItem, onReady: (itemId: string) => void): void {
    if (this.recovering.has(item.id)) {
      return;
    }
    this.recovering.add(item.id);
    Logger.streaming.info(
      `Resolving '${item.track.title}' in the background after a timeout`,
    );
    void this.recoverInBackground(item)
      .then((isReady) => {
        if (isReady) {
          onReady(item.id);
        }
      })
      .finally(() => {
        this.recovering.delete(item.id);
      });
  }

  private isReady(itemId: string): boolean {
    const item = useQueueStore.getState().getItemById(itemId);
    const head = item?.track.streamCandidates?.[0];
    return this.preloaded.has(itemId) && Boolean(head && hasFreshStream(head));
  }

  private pump(): void {
    while (
      this.running.size < MAX_CONCURRENT_PRELOADS &&
      this.pending.length > 0
    ) {
      const itemId = this.pending.shift()!;
      this.running.add(itemId);
      void this.preload(itemId)
        .then((isReady) => {
          if (isReady) {
            this.preloaded.add(itemId);
          }
        })
        .finally(() => {
          this.running.delete(itemId);
          this.pump();
        });
    }
  }

  private async recoverInBackground(item: QueueItem): Promise<boolean> {
    for (let attempt = 1; attempt <= RECOVERY_ATTEMPTS; attempt++) {
      const latest = useQueueStore.getState().getItemById(item.id);
      if (!latest) {
        return false;
      }
      let timedOut = false;
      const isReady = await this.preload(item.id, {
        onTimeout: () => {
          timedOut = true;
        },
        track: retryableTrack(latest.track),
        maxCandidates: RECOVERY_ATTEMPTS,
      });
      if (isReady) {
        return true;
      }
      if (!timedOut || attempt === RECOVERY_ATTEMPTS) {
        return false;
      }
      await sleep(RECOVERY_DELAY_MS * attempt);
    }
    return false;
  }

  private async preload(
    itemId: string,
    options: PreloadOptions = {},
  ): Promise<boolean> {
    const item = useQueueStore.getState().getItemById(itemId);
    if (
      !item ||
      item.status === 'loading' ||
      !hasActiveStreamingProvider() ||
      streamBlock.isBlocked()
    ) {
      return false;
    }

    try {
      const track = options.track ?? item.track;
      const head = track.streamCandidates?.[0];
      const required = head?.userSelected ? head.id : rememberedStreamId(track);
      if (await findDownloadedTrack(track, required)) {
        return false;
      }
      const candidates = await candidatesForTrack(track, options.onTimeout);
      if (!candidates) {
        return false;
      }
      const resolved = await this.resolveFirstPlayable(
        candidates,
        options.maxCandidates ?? MAX_CANDIDATES_PER_PRELOAD,
        options.onTimeout,
      );
      if (!resolved) {
        return false;
      }
      this.storeOnItem(itemId, resolved);
      if (!options.onTimeout) {
        await this.warm(resolved[0]);
      }
      return true;
    } catch (error) {
      Logger.streaming.warn(
        `Failed to preload '${item.track.title}': ${isTimeoutError(error) ? 'timed out' : String(error)}`,
      );
      return false;
    }
  }

  private async resolveFirstPlayable(
    candidates: StreamCandidate[],
    maxCandidates: number,
    onTimeout?: () => void,
  ): Promise<StreamCandidate[] | undefined> {
    const remaining = candidates.filter((candidate) => !candidate.failed);
    for (let attempt = 0; attempt < maxCandidates; attempt++) {
      const candidate = remaining[0];
      if (!candidate || streamBlock.isBlocked()) {
        return undefined;
      }
      const resolved = await resolveCandidate(
        candidate,
        attempt + 1 < maxCandidates ? remaining[1] : undefined,
      );
      if (resolved && !resolved.failed && resolved.stream) {
        return [resolved, ...remaining.slice(1)];
      }
      if (resolved?.timedOut) {
        onTimeout?.();
        return undefined;
      }
      remaining.shift();
    }
    return undefined;
  }

  private storeOnItem(itemId: string, candidates: StreamCandidate[]): void {
    const latest = useQueueStore.getState().getItemById(itemId);
    if (
      !latest ||
      latest.status === 'loading' ||
      isPickOverridden(latest.track.streamCandidates, candidates)
    ) {
      return;
    }
    useQueueStore.getState().updateItemState(itemId, {
      track: { ...latest.track, streamCandidates: candidates },
    });
  }

  private async warm(candidate: StreamCandidate): Promise<void> {
    const source = await this.audioSourceFactory.fromCandidate(candidate);
    if (source.protocol === 'mse') {
      await audioPrefetch.prefetch(source.url);
      return;
    }
    if (candidate.stream && source.protocol === 'http') {
      const result = await commands.audioCachePrefetch(candidate.stream.url);
      if (result.status === 'error') {
        Logger.streaming.warn(
          `Could not download '${candidate.title}' ahead: ${result.error}`,
        );
      }
    }
  }
}

export const streamPreloader = new StreamPreloader();
