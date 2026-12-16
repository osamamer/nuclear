import type { StreamCandidate, Track } from '@nuclearplayer/model';
import type {
  StreamingHost,
  StreamingProvider,
} from '@nuclearplayer/plugin-sdk';

import { getSetting, useSettingsStore } from '../stores/settingsStore';
import { errorMessage } from '../utils/errorMessage';
import { Logger } from './logger';
import { providersHost } from './providersHost';
import { isBotCheckError, streamBlock } from './streamResolution/streamBlock';
import { isTimeoutError } from './streamResolution/streamTimeouts';

const getActiveStreamingProvider = (): StreamingProvider | undefined =>
  providersHost.get<StreamingProvider>(
    providersHost.getActive('streaming'),
    'streaming',
  );

export const hasActiveStreamingProvider = (): boolean =>
  Boolean(getActiveStreamingProvider());

export const isStreamExpired = (candidate: StreamCandidate): boolean => {
  if (!candidate.lastResolvedAtIso) {
    return false;
  }

  const expiryMs = getSetting('core.playback.streamExpiryMs') as number;
  const resolvedAt = new Date(candidate.lastResolvedAtIso).getTime();

  return Date.now() - resolvedAt > expiryMs;
};

export const hasFreshStream = (candidate: StreamCandidate): boolean =>
  Boolean(candidate.stream) &&
  Boolean(candidate.lastResolvedAtIso) &&
  !isStreamExpired(candidate);

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const withRetry = async <T>(
  fn: () => Promise<T>,
  maxAttempts: number,
  baseDelayMs = 500,
): Promise<T> => {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (
        attempt === maxAttempts - 1 ||
        isBotCheckError(error) ||
        isTimeoutError(error)
      ) {
        throw error;
      }
      await sleep(baseDelayMs * 2 ** attempt);
    }
  }
  throw new Error('Unreachable');
};

const recordFailure = (error: unknown): void => {
  if (isBotCheckError(error)) {
    streamBlock.markBlocked();
  }
};

class InFlightRequests<Result> {
  private readonly byProvider = new WeakMap<
    StreamingProvider,
    Map<string, Promise<Result>>
  >();

  run(
    provider: StreamingProvider,
    key: string,
    request: () => Promise<Result>,
  ): Promise<Result> {
    const requests = this.byProvider.get(provider) ?? new Map();
    this.byProvider.set(provider, requests);
    const pending = requests.get(key);
    if (pending) {
      return pending;
    }
    const started = request().finally(() => {
      requests.delete(key);
    });
    requests.set(key, started);
    return started;
  }
}

const searchKeyOf = (track: Track): string =>
  JSON.stringify([
    track.artists.map((artist) => artist.name),
    track.title,
    track.album?.title,
    track.durationMs,
  ]);

type CandidatesResult = Awaited<
  ReturnType<StreamingHost['resolveCandidatesForTrack']>
>;

export const createStreamingHost = (): StreamingHost => {
  const searches = new InFlightRequests<CandidatesResult>();
  const streams = new InFlightRequests<StreamCandidate>();

  return {
    resolveCandidatesForTrack: async (track: Track) => {
      const provider = getActiveStreamingProvider();

      if (!provider) {
        Logger.streaming.warn('No streaming provider available');
        return {
          success: false,
          error: 'No streaming provider available',
        };
      }

      return searches.run(provider, searchKeyOf(track), async () => {
        try {
          // Temporarily provide both methods to avoid breaking existing providers until we have autoupdate for plugins
          const candidates = provider.searchForTrackV2
            ? await provider.searchForTrackV2(track)
            : await provider.searchForTrack(
                track.artists[0]?.name ?? 'Unknown Artist',
                track.title,
                track.album?.title,
              );

          streamBlock.clear();
          return {
            success: true as const,
            candidates,
          };
        } catch (error) {
          recordFailure(error);
          Logger.streaming.error(
            `resolveCandidatesForTrack error: ${errorMessage(error)}`,
          );
          const message = errorMessage(error);
          return {
            success: false as const,
            error: `Failed to resolve candidates: ${message}`,
          };
        }
      });
    },

    resolveStreamForCandidate: async (candidate: StreamCandidate) => {
      const provider = getActiveStreamingProvider();

      if (!provider) {
        Logger.streaming.warn('No provider for stream resolution');
        return undefined;
      }

      if (candidate.failed) {
        Logger.streaming.warn('Candidate already marked as failed');
        return candidate;
      }

      if (hasFreshStream(candidate)) {
        return candidate;
      }

      const retries =
        (useSettingsStore
          .getState()
          .getValue('core.playback.streamResolutionRetries') as number) ?? 3;

      const shared = await streams.run(provider, candidate.id, async () => {
        try {
          // Temporarily provide both methods to avoid breaking existing providers until we have autoupdate for plugins
          const stream = await withRetry(
            () =>
              provider.getStreamUrlV2
                ? provider.getStreamUrlV2(candidate)
                : provider.getStreamUrl(candidate.id),
            retries,
          );

          streamBlock.clear();
          return {
            ...candidate,
            stream,
            lastResolvedAtIso: new Date().toISOString(),
            failed: false,
          };
        } catch (error) {
          recordFailure(error);
          Logger.streaming.error(`getStreamUrl failed: ${errorMessage(error)}`);
          return {
            ...candidate,
            failed: true,
            timedOut: isTimeoutError(error),
            stream: undefined,
          };
        }
      });

      return shared.failed
        ? {
            ...candidate,
            failed: true,
            ...(shared.timedOut && { timedOut: true }),
            stream: undefined,
          }
        : {
            ...candidate,
            stream: shared.stream,
            lastResolvedAtIso: shared.lastResolvedAtIso,
            failed: false,
          };
    },
  };
};

export const streamingHost = createStreamingHost();
