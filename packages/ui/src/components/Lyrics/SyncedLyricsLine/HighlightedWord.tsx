import { CSSProperties, FC } from 'react';

import type { TimedLyricsSegment } from '@nuclearplayer/model';

import { LyricsSegment } from '../LyricsLineParts';
import { getTimingState } from '../utils';

type HighlightedWordProps = {
  segment: TimedLyricsSegment;
  positionMs: number;
};

const fillScale = (progress: number) =>
  ({ '--fill-scale': progress }) as CSSProperties;

export const HighlightedWord: FC<HighlightedWordProps> = ({
  segment,
  positionMs,
}) => {
  const { hasStarted, progress } = getTimingState(segment, positionMs);

  return (
    <span
      data-testid="lyrics-word"
      data-active={hasStarted}
      className="before:bg-primary relative isolate before:absolute before:-start-px before:bottom-0 before:-z-10 before:h-[0.1em] before:w-[calc(100%+1px)] before:origin-left before:scale-x-(--fill-scale) rtl:before:origin-right"
      style={fillScale(progress)}
    >
      <LyricsSegment segment={segment} />
    </span>
  );
};
