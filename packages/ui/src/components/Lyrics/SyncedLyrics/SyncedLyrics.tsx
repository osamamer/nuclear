import { ComponentProps, FC, RefObject, useMemo } from 'react';

import type {
  LineSyncedLyrics,
  LyricsSegment,
  SyncedLyricsLine as SyncedLyricsLineModel,
  TimedLyricsSegment,
  WordSyncedLyrics,
} from '@nuclearplayer/model';

import { cn } from '../../../utils';
import { flattenLines } from '../utils';
import { CurrentLinePill } from './CurrentLinePill';
import { SyncedLyricsLines } from './SyncedLyricsLines';
import { useSyncedLyrics } from './useSyncedLyrics';

type SyncedLyricsLine =
  | SyncedLyricsLineModel<LyricsSegment>
  | SyncedLyricsLineModel<TimedLyricsSegment>;

type SyncedLyricsLabels = {
  currentLine: string;
};

type SyncedLyricsProps = Omit<ComponentProps<'div'>, 'children'> & {
  lyrics: LineSyncedLyrics | WordSyncedLyrics;
  positionMs: number;
  onSeek: (positionMs: number) => void;
  labels: SyncedLyricsLabels;
  viewportRef: RefObject<HTMLDivElement>;
  autoScroll: boolean;
  isPlaying?: boolean;
  getPositionMs?: (frameTime: number) => number;
};

export const SyncedLyrics: FC<SyncedLyricsProps> = ({
  lyrics,
  positionMs,
  onSeek,
  labels,
  viewportRef,
  autoScroll,
  isPlaying,
  getPositionMs,
  className,
  ...props
}) => {
  const lines = useMemo(
    () => flattenLines(lyrics.sections) as SyncedLyricsLine[],
    [lyrics.sections],
  );
  const {
    activeLineRef,
    nextLineRef,
    activeLineIndex,
    activeLineDirection,
    scrollToActiveLine,
    linesRef,
  } = useSyncedLyrics({
    lines,
    positionMs,
    viewportRef,
    autoScroll,
    isPlaying,
    getPositionMs,
  });

  return (
    <div
      className={cn('contents leading-snug font-semibold', className)}
      {...props}
    >
      <div className="h-2/10 shrink-0" />
      <div
        ref={linesRef}
        className="flex shrink-0 flex-col will-change-transform"
      >
        <SyncedLyricsLines
          lyricsType={lyrics.type}
          lines={lines}
          positionMs={positionMs}
          activeLineIndex={activeLineIndex}
          activeLineRef={activeLineRef}
          nextLineRef={nextLineRef}
          onLineClick={onSeek}
        />
      </div>
      <div className="h-8/10 shrink-0" />
      {activeLineDirection && (
        <CurrentLinePill
          direction={activeLineDirection}
          label={labels.currentLine}
          onClick={scrollToActiveLine}
        />
      )}
    </div>
  );
};
