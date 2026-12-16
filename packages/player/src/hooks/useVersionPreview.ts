import { useCallback, useEffect, useRef, useState } from 'react';

import type { AudioSource } from '@nuclearplayer/hifi';
import type { StreamCandidate } from '@nuclearplayer/model';

import { Logger } from '../services/logger';
import { playbackManager } from '../services/playback';
import { AudioSourceFactory } from '../services/streamResolution/audioSource';
import { resolveVersionPreview } from '../services/versions/trackVersions';
import { useSoundStore } from '../stores/soundStore';

const audioSourceFactory = new AudioSourceFactory();

type PreviewState = {
  candidateId: string | null;
  source: AudioSource | null;
  isLoading: boolean;
  position: number;
  duration: number;
};

const IDLE: PreviewState = {
  candidateId: null,
  source: null,
  isLoading: false,
  position: 0,
  duration: 0,
};

export const useVersionPreview = () => {
  const [state, setState] = useState<PreviewState>(IDLE);
  const [failedIds, setFailedIds] = useState<string[]>([]);
  const [inspectingIds, setInspectingIds] = useState<string[]>([]);
  const [resolvedMap, setResolvedMap] = useState<
    Record<string, StreamCandidate>
  >({});
  const resolvedRef = useRef(new Map<string, StreamCandidate>());
  const positions = useRef(new Map<string, number>());
  const requestRef = useRef(0);
  const pausedMainRef = useRef(false);
  const keepMainPausedRef = useRef(false);
  const { candidateId } = state;

  const pauseMainPlayback = () => {
    if (useSoundStore.getState().status === 'playing') {
      playbackManager.pause();
      pausedMainRef.current = true;
    }
  };

  const stop = useCallback(() => {
    requestRef.current += 1;
    setState(IDLE);
  }, []);

  const start = useCallback(
    async (candidate: StreamCandidate) => {
      if (candidateId === candidate.id) {
        return;
      }

      const request = ++requestRef.current;
      setFailedIds((current) => current.filter((id) => id !== candidate.id));
      setState({ ...IDLE, candidateId: candidate.id, isLoading: true });
      pauseMainPlayback();

      try {
        const resolved =
          resolvedRef.current.get(candidate.id) ??
          (await resolveVersionPreview(candidate));
        resolvedRef.current.set(candidate.id, resolved);
        setResolvedMap((current) => ({ ...current, [candidate.id]: resolved }));
        const source = await audioSourceFactory.fromCandidate(resolved);
        if (request !== requestRef.current) {
          return;
        }
        setState((current) => ({ ...current, source, isLoading: false }));
      } catch (error) {
        Logger.streaming.warn(
          `Failed to preview version ${candidate.id}: ${String(error)}`,
        );
        if (request !== requestRef.current) {
          return;
        }
        setFailedIds((current) => [...current, candidate.id]);
        setState(IDLE);
      }
    },
    [candidateId],
  );

  const inspect = useCallback(async (candidate: StreamCandidate) => {
    if (candidate.stream || resolvedRef.current.has(candidate.id)) {
      return;
    }
    setInspectingIds((current) =>
      current.includes(candidate.id) ? current : [...current, candidate.id],
    );
    setFailedIds((current) => current.filter((id) => id !== candidate.id));
    try {
      const resolved = await resolveVersionPreview(candidate);
      resolvedRef.current.set(candidate.id, resolved);
      setResolvedMap((current) => ({ ...current, [candidate.id]: resolved }));
    } catch (error) {
      Logger.streaming.warn(
        `Failed to inspect version ${candidate.id}: ${String(error)}`,
      );
      setFailedIds((current) =>
        current.includes(candidate.id) ? current : [...current, candidate.id],
      );
    } finally {
      setInspectingIds((current) =>
        current.filter((id) => id !== candidate.id),
      );
    }
  }, []);

  const toggle = (candidate: StreamCandidate) => {
    if (candidateId === candidate.id) {
      stop();
    } else {
      void start(candidate);
    }
  };

  const failCurrent = useCallback(() => {
    if (candidateId) {
      setFailedIds((current) => [...current, candidateId]);
      resolvedRef.current.delete(candidateId);
    }
    stop();
  }, [candidateId, stop]);

  const updateProgress = useCallback(
    (
      id: string,
      { position, duration }: { position: number; duration: number },
    ) => {
      if (id !== candidateId) {
        return;
      }
      if (position > 0 && Number.isFinite(position)) {
        positions.current.set(id, position);
      }
      setState((current) =>
        current.candidateId === id
          ? { ...current, position, duration }
          : current,
      );
    },
    [candidateId],
  );

  const resolvedCandidate = useCallback(
    (candidate: StreamCandidate): StreamCandidate =>
      resolvedMap[candidate.id] ?? candidate,
    [resolvedMap],
  );

  const keepMainPaused = useCallback(() => {
    keepMainPausedRef.current = true;
  }, []);

  useEffect(
    () => () => {
      requestRef.current += 1;
      if (pausedMainRef.current && !keepMainPausedRef.current) {
        playbackManager.play();
      }
    },
    [],
  );

  return {
    ...state,
    failedIds,
    inspectingIds,
    start,
    inspect,
    toggle,
    stop,
    failCurrent,
    updateProgress,
    resolvedCandidate,
    positionFor: (id: string) => positions.current.get(id),
    keepMainPaused,
  };
};
