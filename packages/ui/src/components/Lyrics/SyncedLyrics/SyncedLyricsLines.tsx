import { FC, Fragment, memo, RefObject, useCallback, useRef } from 'react';

import type {
  LyricsSegment,
  SyncedLyricsLine as SyncedLyricsLineModel,
  TimedLyricsSegment,
} from '@nuclearplayer/model';

import { InstrumentalBreak } from '../InstrumentalBreak';
import {
  LineSyncedLyricsLine,
  WordSyncedLyricsLine,
} from '../SyncedLyricsLine';
import { getBreakBefore } from '../utils';

type SyncedLyricsLinesProps = {
  lyricsType: 'lineSynced' | 'wordSynced';
  lines: (
    | SyncedLyricsLineModel<LyricsSegment>
    | SyncedLyricsLineModel<TimedLyricsSegment>
  )[];
  positionMs: number;
  activeLineIndex: number;
  activeLineRef: RefObject<HTMLButtonElement>;
  nextLineRef: RefObject<HTMLButtonElement>;
  onLineClick: (startMs: number) => void;
};

const PAST = Number.MAX_SAFE_INTEGER;
const FUTURE = -1;

const settledPosition = (
  line: { startMs: number; endMs: number },
  positionMs: number,
) => {
  if (positionMs >= line.endMs) {
    return PAST;
  }
  if (positionMs < line.startMs) {
    return FUTURE;
  }
  return positionMs;
};

const MemoWordLine = memo(WordSyncedLyricsLine);
const MemoLine = memo(LineSyncedLyricsLine);

export const SyncedLyricsLines: FC<SyncedLyricsLinesProps> = ({
  lyricsType,
  lines,
  positionMs,
  activeLineIndex,
  activeLineRef,
  nextLineRef,
  onLineClick,
}) => {
  const onLineClickRef = useRef(onLineClick);
  onLineClickRef.current = onLineClick;
  const clickHandlers = useRef(new Map<number, () => void>());
  const clickFor = useCallback((startMs: number) => {
    const existing = clickHandlers.current.get(startMs);
    if (existing) {
      return existing;
    }
    const handler = () => onLineClickRef.current(startMs);
    clickHandlers.current.set(startMs, handler);
    return handler;
  }, []);

  const refFor = (index: number) =>
    index === activeLineIndex
      ? activeLineRef
      : index === activeLineIndex + 1
        ? nextLineRef
        : undefined;

  const breakBefore = (index: number) => {
    const instrumentalBreak = getBreakBefore(lines, index);
    return (
      instrumentalBreak && (
        <InstrumentalBreak {...instrumentalBreak} positionMs={positionMs} />
      )
    );
  };

  if (lyricsType === 'wordSynced') {
    return (lines as SyncedLyricsLineModel<TimedLyricsSegment>[]).map(
      (line, index) => (
        <Fragment key={index}>
          {breakBefore(index)}
          <MemoWordLine
            ref={refFor(index)}
            line={line}
            positionMs={settledPosition(line, positionMs)}
            onClick={clickFor(line.startMs)}
          />
        </Fragment>
      ),
    );
  }

  return (lines as SyncedLyricsLineModel<LyricsSegment>[]).map(
    (line, index) => (
      <Fragment key={index}>
        {breakBefore(index)}
        <MemoLine
          ref={refFor(index)}
          line={line}
          positionMs={settledPosition(line, positionMs)}
          onClick={clickFor(line.startMs)}
        />
      </Fragment>
    ),
  );
};
