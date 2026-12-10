import { useCallback, useEffect, useRef, useState } from 'react';

import { PlaybackClock } from '../utils/playbackClock';
import { secondsToMs } from '../utils/time';

type PlaybackPositionOptions = {
  shouldUpdate?: (
    nextPositionMs: number,
    renderedPositionMs: number,
  ) => boolean;
};

export const usePlaybackClock = (
  seekSeconds: number,
  isAdvancing: boolean,
  options?: PlaybackPositionOptions,
) => {
  const clockRef = useRef<PlaybackClock | null>(null);
  clockRef.current ??= new PlaybackClock();
  const shouldUpdateRef = useRef(options?.shouldUpdate);
  shouldUpdateRef.current = options?.shouldUpdate;

  const now = performance.now();
  clockRef.current.report(secondsToMs(seekSeconds), now, isAdvancing);
  const currentPositionMs = clockRef.current.read(now);

  const [, setTick] = useState(0);
  const renderedRef = useRef(currentPositionMs);
  const lastReportRef = useRef({ seekSeconds, isAdvancing });

  if (
    lastReportRef.current.seekSeconds !== seekSeconds ||
    lastReportRef.current.isAdvancing !== isAdvancing
  ) {
    lastReportRef.current = { seekSeconds, isAdvancing };
    if (
      !isAdvancing ||
      !shouldUpdateRef.current ||
      shouldUpdateRef.current(currentPositionMs, renderedRef.current)
    ) {
      renderedRef.current = currentPositionMs;
    }
  }

  useEffect(() => {
    if (!isAdvancing) {
      return;
    }
    let frame = 0;
    const tick = (frameTime: number) => {
      const nextPositionMs = clockRef.current!.read(frameTime);
      const shouldUpdate = shouldUpdateRef.current;
      if (!shouldUpdate || shouldUpdate(nextPositionMs, renderedRef.current)) {
        renderedRef.current = nextPositionMs;
        setTick((count) => count + 1);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isAdvancing]);

  const getPositionMs = useCallback(
    (frameTime: number) => clockRef.current!.read(frameTime),
    [],
  );

  return {
    positionMs: isAdvancing ? renderedRef.current : currentPositionMs,
    getPositionMs,
  };
};

export const usePlaybackPositionMs = (
  seekSeconds: number,
  isAdvancing: boolean,
) => usePlaybackClock(seekSeconds, isAdvancing).positionMs;
