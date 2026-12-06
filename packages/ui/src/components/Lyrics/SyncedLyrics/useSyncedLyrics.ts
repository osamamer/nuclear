import findLastIndex from 'lodash-es/findLastIndex';
import { RefObject, useCallback, useLayoutEffect, useRef } from 'react';

import type {
  LyricsSegment,
  SyncedLyricsLine as SyncedLyricsLineModel,
  TimedLyricsSegment,
} from '@nuclearplayer/model';

import { useActiveLineDirection } from './useActiveLineDirection';

const ANCHOR_RATIO = 0.3;
const MAX_SUBPIXEL_SHIFT = 2;

const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const lineOffset = (viewport: HTMLDivElement, line: HTMLButtonElement) =>
  line.getBoundingClientRect().top - viewport.getBoundingClientRect().top;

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
  const subpixelShiftRef = useRef(0);
  const nextLineRef = useRef<HTMLButtonElement>(null);
  const activeLineIndex = findLastIndex(
    lines,
    (line) => line.startMs <= positionMs,
  );
  const activeLineDirection = useActiveLineDirection(
    viewportRef,
    activeLineRef,
    activeLineIndex,
  );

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

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const active = activeLineRef.current;
    const linesElement = linesRef.current;
    const applyShift = (shift: number) => {
      subpixelShiftRef.current = shift;
      if (linesElement) {
        linesElement.style.transform =
          shift === 0 ? '' : `translate3d(0, ${shift}px, 0)`;
      }
    };
    if (!autoScroll || !viewport || !active) {
      applyShift(0);
      return;
    }

    const measuredOffset = (line: HTMLButtonElement) =>
      lineOffset(viewport, line) - subpixelShiftRef.current;
    const currentOffset = measuredOffset(active);
    const next = nextLineRef.current;
    const currentStart = lines[activeLineIndex].startMs;
    const nextStart = lines[activeLineIndex + 1]?.startMs;
    const progress =
      next && nextStart > currentStart && !reducedMotion()
        ? (positionMs - currentStart) / (nextStart - currentStart)
        : 0;
    const offset =
      next && progress > 0
        ? currentOffset + (measuredOffset(next) - currentOffset) * progress
        : currentOffset;
    const top =
      viewport.scrollTop + offset - viewport.clientHeight * ANCHOR_RATIO;
    const wholeTop = Math.floor(top);
    if (typeof viewport.scrollTo === 'function') {
      viewport.scrollTo({ top: wholeTop, behavior: 'instant' });
    } else {
      viewport.scrollTop = wholeTop;
    }
    const remainder = top - viewport.scrollTop;
    applyShift(Math.abs(remainder) < MAX_SUBPIXEL_SHIFT ? -remainder : 0);
  }, [activeLineIndex, autoScroll, lines, positionMs, viewportRef]);

  return {
    activeLineRef,
    nextLineRef,
    activeLineIndex,
    activeLineDirection,
    scrollToActiveLine,
    linesRef,
  };
};
