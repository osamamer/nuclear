import findLastIndex from 'lodash-es/findLastIndex';
import { FC, RefObject, useCallback, useMemo, useRef } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import type { LineSyncedLyrics, WordSyncedLyrics } from '@nuclearplayer/model';
import { SyncedLyrics } from '@nuclearplayer/ui';

import { useCoreSetting } from '../../../hooks/useCoreSetting';
import { usePlaybackClock } from '../../../hooks/usePlaybackPositionMs';
import { useSoundStore } from '../../../stores/soundStore';

const INSTRUMENTAL_BREAK_GAP_MS = 5000;

type ConnectedSyncedLyricsProps = {
  lyrics: LineSyncedLyrics | WordSyncedLyrics;
  offsetMs: number;
  viewportRef: RefObject<HTMLDivElement>;
  className?: string;
};

const isInBreak = (
  breaks: { startMs: number; endMs: number }[],
  positionMs: number,
) =>
  breaks.some(
    (instrumentalBreak) =>
      positionMs >= instrumentalBreak.startMs &&
      positionMs < instrumentalBreak.endMs,
  );

export const ConnectedSyncedLyrics: FC<ConnectedSyncedLyricsProps> = ({
  lyrics,
  offsetMs,
  viewportRef,
  className,
}) => {
  const { t } = useTranslation('lyrics');
  const seekSeconds = useSoundStore((state) => state.seek);
  const isPlaying = useSoundStore((state) => state.status === 'playing');
  const seekTo = useSoundStore((state) => state.seekTo);
  const [autoScroll] = useCoreSetting<boolean>('lyrics.autoScroll');
  const offsetMsRef = useRef(offsetMs);
  offsetMsRef.current = offsetMs;

  const { lines, breaks } = useMemo(() => {
    const flattened = lyrics.sections.flatMap((section) => section.lines);
    const computedBreaks: { startMs: number; endMs: number }[] = [];
    flattened.forEach((line, index) => {
      const startMs = flattened[index - 1]?.endMs ?? 0;
      const endMs = line.startMs;
      if (endMs - startMs >= INSTRUMENTAL_BREAK_GAP_MS) {
        computedBreaks.push({ startMs, endMs });
      }
    });
    return { lines: flattened, breaks: computedBreaks };
  }, [lyrics.sections]);

  const shouldUpdate = useCallback(
    (nextPositionMs: number, renderedPositionMs: number) => {
      if (lyrics.type === 'wordSynced') {
        return true;
      }
      const nextAdjusted = nextPositionMs - offsetMsRef.current;
      const renderedAdjusted = renderedPositionMs - offsetMsRef.current;
      if (
        isInBreak(breaks, nextAdjusted) ||
        isInBreak(breaks, renderedAdjusted)
      ) {
        return true;
      }
      const nextIndex = findLastIndex(
        lines,
        (line) => line.startMs <= nextAdjusted,
      );
      const renderedIndex = findLastIndex(
        lines,
        (line) => line.startMs <= renderedAdjusted,
      );
      if (nextIndex !== renderedIndex) {
        return true;
      }
      const activeLine = lines[nextIndex];
      if (!activeLine) {
        return false;
      }
      const wasActive = renderedAdjusted < activeLine.endMs;
      const isNowActive = nextAdjusted < activeLine.endMs;
      return wasActive !== isNowActive;
    },
    [breaks, lines, lyrics.type],
  );

  const { positionMs, getPositionMs } = usePlaybackClock(
    seekSeconds,
    isPlaying,
    { shouldUpdate },
  );

  const getAdjustedPositionMs = useCallback(
    (frameTime: number) => getPositionMs(frameTime) - offsetMsRef.current,
    [getPositionMs],
  );

  return (
    <SyncedLyrics
      data-testid="lyrics-content"
      className={className}
      lyrics={lyrics}
      positionMs={positionMs - offsetMs}
      onSeek={(lineStartMs) => seekTo((lineStartMs + offsetMs) / 1000)}
      labels={{ currentLine: t('currentLine') }}
      viewportRef={viewportRef}
      autoScroll={Boolean(autoScroll)}
      isPlaying={isPlaying}
      getPositionMs={getAdjustedPositionMs}
    />
  );
};
