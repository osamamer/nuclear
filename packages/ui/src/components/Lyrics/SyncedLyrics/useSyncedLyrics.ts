import findLastIndex from 'lodash-es/findLastIndex';
import {
  RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';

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
const RETURN_BLEND_MS = 180;
const SEEK_EASE_PX = 30;
const SUBPIXEL_EPSILON = 0.001;

const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const lineOffset = (viewport: HTMLDivElement, line: HTMLElement) =>
  line.getBoundingClientRect().top - viewport.getBoundingClientRect().top;

const formatTranslateY = (offset: number) => {
  const normalized = Math.abs(offset) < SUBPIXEL_EPSILON ? 0 : offset;
  return `translate3d(0, ${Number(normalized.toFixed(3))}px, 0)`;
};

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

  if (times.length <= 1) {
    return { times, tops, slopes: times.map(() => 0) };
  }

  const spans = times
    .slice(0, -1)
    .map((time, index) => times[index + 1] - time);
  const secants = spans.map(
    (span, index) => (tops[index + 1] - tops[index]) / span,
  );

  if (times.length === 2) {
    return { times, tops, slopes: [secants[0], secants[0]] };
  }

  const slopes = times.map((_, index) => {
    if (index === 0) {
      return secants[0];
    }
    if (index === times.length - 1) {
      return secants[secants.length - 1];
    }
    const before = secants[index - 1];
    const after = secants[index];
    if (before <= 0 || after <= 0) {
      return 0;
    }
    const weightBefore = 2 * spans[index] + spans[index - 1];
    const weightAfter = spans[index] + 2 * spans[index - 1];
    return (
      (weightBefore + weightAfter) /
      (weightBefore / before + weightAfter / after)
    );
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

const measureLines = (
  viewport: HTMLDivElement,
  linesElement: HTMLDivElement,
  lines: (
    | SyncedLyricsLineModel<LyricsSegment>
    | SyncedLyricsLineModel<TimedLyricsSegment>
  )[],
  currentShift: number,
) => {
  const lineElements = Array.from(
    linesElement.querySelectorAll<HTMLElement>('[data-testid="lyrics-line"]'),
  );
  const anchor = viewport.clientHeight * ANCHOR_RATIO;
  const maxScroll = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
  const spline = buildSpline(
    lineElements.slice(0, lines.length).map((element, index) => {
      const rawTop =
        viewport.scrollTop +
        lineOffset(viewport, element) -
        currentShift -
        anchor;
      const top =
        maxScroll > 0
          ? Math.min(maxScroll, Math.max(0, rawTop))
          : Math.max(0, rawTop);
      return { time: lines[index].startMs, top };
    }),
  );
  const hasLayout =
    spline.tops.length <= 1 ||
    spline.tops[spline.tops.length - 1] > spline.tops[0];
  return { spline, hasLayout };
};

type Options = {
  lines: (
    | SyncedLyricsLineModel<LyricsSegment>
    | SyncedLyricsLineModel<TimedLyricsSegment>
  )[];
  positionMs: number;
  viewportRef: RefObject<HTMLDivElement>;
  autoScroll: boolean;
  isPlaying?: boolean;
  getPositionMs?: (frameTime: number) => number;
};

export const useSyncedLyrics = ({
  lines,
  positionMs,
  viewportRef,
  autoScroll,
  isPlaying,
  getPositionMs,
}: Options) => {
  const activeLineRef = useRef<HTMLButtonElement>(null);
  const linesRef = useRef<HTMLDivElement>(null);
  const nextLineRef = useRef<HTMLButtonElement>(null);
  const referenceRef = useRef({ positionMs, at: 0, advancedAt: -Infinity });
  const getPositionMsRef = useRef(getPositionMs);
  getPositionMsRef.current = getPositionMs;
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

  useLayoutEffect(() => {
    if (!autoScroll || isPlaying !== false) {
      return;
    }
    const viewport = viewportRef.current;
    const linesElement = linesRef.current;
    if (!viewport || !linesElement || lines.length === 0) {
      return;
    }
    linesElement.style.transform = '';
    const { spline, hasLayout } = measureLines(
      viewport,
      linesElement,
      lines,
      0,
    );
    if (!hasLayout) {
      return;
    }
    const targetTop = evaluateSpline(spline, positionMs);
    viewport.scrollTop = Math.round(targetTop);
    hasFollowedRef.current = true;
  }, [autoScroll, isPlaying, lines, positionMs, viewportRef]);

  useLayoutEffect(() => {
    if (!autoScroll || isPlaying === false) {
      return;
    }
    const viewport = viewportRef.current;
    const linesElement = linesRef.current;
    if (!viewport || !linesElement || lines.length === 0) {
      return;
    }

    let shift = 0;
    let lastTransform = '';
    let spline: Spline | null = null;
    let hasLayout = false;
    let isDirty = true;
    let displayMs: number | null = null;
    let lastFrameAt: number | null = null;
    let lastFollowed: number | null = null;
    let lastRenderedTop: number | null = null;
    let blendFrom: number | null = null;
    let blendStartedAt = 0;
    let frame = 0;
    let disposed = false;

    const applyShift = (nextShift: number) => {
      shift = nextShift;
      const nextTransform = formatTranslateY(nextShift);
      if (nextTransform !== lastTransform) {
        lastTransform = nextTransform;
        linesElement.style.transform = nextTransform;
      }
    };

    const syncScrollTop = (targetTop: number) => {
      const wholeTop = Math.floor(targetTop);
      if (viewport.scrollTop !== wholeTop) {
        viewport.scrollTop = wholeTop;
      }
    };

    const measure = () => {
      const measured = measureLines(viewport, linesElement, lines, shift);
      spline = measured.spline;
      hasLayout = measured.hasLayout;
      isDirty = false;
    };

    const readDisplayMs = (frameTime: number) => {
      if (getPositionMsRef.current) {
        return getPositionMsRef.current(frameTime);
      }
      const elapsed =
        lastFrameAt === null
          ? 0
          : Math.max(0, Math.min(MAX_FRAME_MS, frameTime - lastFrameAt));
      const current = referenceRef.current;
      const isAdvancing = frameTime - current.advancedAt < ADVANCING_TIMEOUT_MS;
      const expected =
        current.positionMs +
        (isAdvancing ? Math.max(0, frameTime - current.at) : 0);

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
      return displayMs;
    };

    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            isDirty = true;
          });
    observer?.observe(viewport);
    observer?.observe(linesElement);

    document.fonts?.ready.then(() => {
      if (!disposed) {
        isDirty = true;
      }
    });

    const tick = (frameTime: number) => {
      const nextDisplayMs = readDisplayMs(frameTime);
      lastFrameAt = frameTime;

      if (isDirty || !spline || !hasLayout) {
        measure();
      }
      if (spline && hasLayout) {
        const followed = evaluateSpline(spline, nextDisplayMs);
        if (lastRenderedTop === null) {
          if (!hasFollowedRef.current || reducedMotion()) {
            syncScrollTop(followed);
            lastRenderedTop = followed;
            applyShift(viewport.scrollTop - followed);
          } else {
            const currentVisualTop = viewport.scrollTop - shift;
            if (Math.abs(currentVisualTop - followed) > 1) {
              blendFrom = currentVisualTop;
              blendStartedAt = frameTime;
              lastRenderedTop = currentVisualTop;
              applyShift(viewport.scrollTop - currentVisualTop);
            } else {
              lastRenderedTop = followed;
              applyShift(viewport.scrollTop - followed);
            }
          }
          hasFollowedRef.current = true;
        } else {
          const jumpPx =
            lastFollowed === null ? 0 : Math.abs(followed - lastFollowed);
          const viewportHeight = viewport.clientHeight;
          if (
            reducedMotion() ||
            (viewportHeight > 0 && jumpPx > viewportHeight)
          ) {
            blendFrom = null;
            syncScrollTop(followed);
            lastRenderedTop = followed;
            applyShift(viewport.scrollTop - followed);
          } else {
            if (jumpPx > SEEK_EASE_PX) {
              blendFrom = lastRenderedTop;
              blendStartedAt = frameTime;
            }
            let targetTop = followed;
            if (blendFrom !== null) {
              const rawProgress =
                (frameTime - blendStartedAt) / RETURN_BLEND_MS;
              if (rawProgress >= 1) {
                blendFrom = null;
              } else {
                const eased = easeOut(Math.max(0, rawProgress));
                targetTop = blendFrom + (followed - blendFrom) * eased;
              }
            }
            lastRenderedTop = targetTop;
            applyShift(viewport.scrollTop - targetTop);
          }
        }
        lastFollowed = followed;
      }
      frame = requestAnimationFrame(tick);
    };

    tick(performance.now());

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      linesElement.style.transform = '';
      if (lastRenderedTop !== null) {
        viewport.scrollTop = Math.round(lastRenderedTop);
      }
    };
  }, [autoScroll, isPlaying, lines, viewportRef]);

  return {
    activeLineRef,
    nextLineRef,
    activeLineIndex,
    activeLineDirection,
    scrollToActiveLine,
    linesRef,
  };
};
