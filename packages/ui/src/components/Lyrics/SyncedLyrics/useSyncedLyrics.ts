import findLastIndex from 'lodash-es/findLastIndex';
import { RefObject, useCallback, useEffect, useRef } from 'react';

import type {
  LyricsSegment,
  SyncedLyricsLine as SyncedLyricsLineModel,
  TimedLyricsSegment,
} from '@nuclearplayer/model';

import { useActiveLineDirection } from './useActiveLineDirection';

const ANCHOR_RATIO = 0.3;
const SNAP_ERROR_MS = 500;
const CORRECTION_WINDOW_MS = 600;
const ADVANCING_TIMEOUT_MS = 350;
const MAX_FRAME_MS = 100;
const RETURN_BLEND_MS = 500;

const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const lineOffset = (viewport: HTMLDivElement, line: HTMLElement) =>
  line.getBoundingClientRect().top - viewport.getBoundingClientRect().top;

type Spline = { times: number[]; tops: number[]; slopes: number[] };

const buildSpline = (points: { time: number; top: number }[]): Spline => {
  const times: number[] = [];
  const tops: number[] = [];
  points.forEach((point) => {
    const last = times.length - 1;
    if (last >= 0 && point.time <= times[last]) {
      tops[last] = Math.max(tops[last], point.top);
      return;
    }
    times.push(point.time);
    tops.push(last >= 0 ? Math.max(point.top, tops[last]) : point.top);
  });
  const secants = times
    .slice(0, -1)
    .map(
      (time, index) =>
        (tops[index + 1] - tops[index]) / (times[index + 1] - time),
    );
  const slopes = times.map((_, index) => {
    if (index === 0 || index === times.length - 1) {
      return 0;
    }
    const before = secants[index - 1];
    const after = secants[index];
    return before > 0 && after > 0 ? 2 / (1 / before + 1 / after) : 0;
  });
  return { times, tops, slopes };
};

const evaluateSpline = ({ times, tops, slopes }: Spline, time: number) => {
  const last = times.length - 1;
  if (last < 0) {
    return 0;
  }
  if (time <= times[0]) {
    return tops[0];
  }
  if (time >= times[last]) {
    return tops[last];
  }
  let low = 0;
  let high = last;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (times[middle] <= time) {
      low = middle;
    } else {
      high = middle;
    }
  }
  const span = times[high] - times[low];
  const progress = (time - times[low]) / span;
  const squared = progress * progress;
  const cubed = squared * progress;
  return (
    (2 * cubed - 3 * squared + 1) * tops[low] +
    (cubed - 2 * squared + progress) * span * slopes[low] +
    (-2 * cubed + 3 * squared) * tops[high] +
    (cubed - squared) * span * slopes[high]
  );
};

const easeOut = (progress: number) => 1 - Math.pow(1 - progress, 3);

type Options = {
  lines: (
    | SyncedLyricsLineModel<LyricsSegment>
    | SyncedLyricsLineModel<TimedLyricsSegment>
  )[];
  positionMs: number;
  viewportRef: RefObject<HTMLDivElement>;
  autoScroll: boolean;
};

export const useSyncedLyrics = ({
  lines,
  positionMs,
  viewportRef,
  autoScroll,
}: Options) => {
  const activeLineRef = useRef<HTMLButtonElement>(null);
  const linesRef = useRef<HTMLDivElement>(null);
  const nextLineRef = useRef<HTMLButtonElement>(null);
  const referenceRef = useRef({ positionMs, at: 0, advancedAt: -Infinity });
  const hasFollowedRef = useRef(false);
  const activeLineIndex = findLastIndex(
    lines,
    (line) => line.startMs <= positionMs,
  );
  const activeLineDirection = useActiveLineDirection(
    viewportRef,
    activeLineRef,
    activeLineIndex,
  );

  const reference = referenceRef.current;
  if (reference.positionMs !== positionMs) {
    const now = performance.now();
    referenceRef.current = {
      positionMs,
      at: now,
      advancedAt: positionMs > reference.positionMs ? now : -Infinity,
    };
  }

  const scrollToActiveLine = useCallback(() => {
    const viewport = viewportRef.current;
    const activeLine = activeLineRef.current;
    if (!viewport || !activeLine) {
      return;
    }
    const top =
      viewport.scrollTop +
      lineOffset(viewport, activeLine) -
      viewport.clientHeight * ANCHOR_RATIO;
    if (typeof viewport.scrollTo === 'function' && !reducedMotion()) {
      viewport.scrollTo({ top, behavior: 'smooth' });
    } else {
      viewport.scrollTop = top;
    }
  }, [viewportRef]);

  useEffect(() => {
    hasFollowedRef.current = false;
  }, [lines]);

  useEffect(() => {
    const viewport = viewportRef.current;
    const linesElement = linesRef.current;
    if (!autoScroll || !viewport || !linesElement || lines.length === 0) {
      return;
    }

    let shift = 0;
    let spline: Spline | null = null;
    let isDirty = true;
    let displayMs: number | null = null;
    let lastFrameAt = performance.now();
    let frame = 0;
    const blendFrom = hasFollowedRef.current ? viewport.scrollTop : null;
    const blendStartedAt = performance.now();

    const applyShift = (next: number) => {
      shift = next;
      linesElement.style.transform =
        next === 0 ? '' : `translate3d(0, ${next}px, 0)`;
    };

    const measure = () => {
      const lineElements = Array.from(
        linesElement.querySelectorAll<HTMLElement>(
          '[data-testid="lyrics-line"]',
        ),
      );
      const anchor = viewport.clientHeight * ANCHOR_RATIO;
      spline = buildSpline(
        lineElements.slice(0, lines.length).map((element, index) => ({
          time: lines[index].startMs,
          top:
            viewport.scrollTop + lineOffset(viewport, element) - shift - anchor,
        })),
      );
      isDirty = false;
    };

    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            isDirty = true;
          });
    observer?.observe(viewport);
    observer?.observe(linesElement);

    const tick = () => {
      const now = performance.now();
      const elapsed = Math.min(MAX_FRAME_MS, now - lastFrameAt);
      lastFrameAt = now;
      const current = referenceRef.current;
      const isAdvancing = now - current.advancedAt < ADVANCING_TIMEOUT_MS;
      const expected =
        current.positionMs + (isAdvancing ? now - current.at : 0);

      if (
        displayMs === null ||
        Math.abs(expected - displayMs) > SNAP_ERROR_MS ||
        reducedMotion()
      ) {
        displayMs = expected;
      } else if (isAdvancing) {
        displayMs +=
          elapsed +
          (expected - displayMs) * Math.min(1, elapsed / CORRECTION_WINDOW_MS);
      }

      if (isDirty || !spline) {
        measure();
      }
      if (spline) {
        const followed = evaluateSpline(spline, displayMs);
        const blend =
          blendFrom === null
            ? 1
            : easeOut(Math.min(1, (now - blendStartedAt) / RETURN_BLEND_MS));
        const top =
          blendFrom === null
            ? followed
            : blendFrom + (followed - blendFrom) * blend;
        const wholeTop = Math.floor(top);
        if (viewport.scrollTop !== wholeTop) {
          viewport.scrollTop = wholeTop;
        }
        const remainder = viewport.scrollTop - top;
        applyShift(Math.abs(remainder) < 1 ? remainder : 0);
        hasFollowedRef.current = true;
      }
      frame = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      applyShift(0);
    };
  }, [autoScroll, lines, viewportRef]);

  return {
    activeLineRef,
    nextLineRef,
    activeLineIndex,
    activeLineDirection,
    scrollToActiveLine,
    linesRef,
  };
};
