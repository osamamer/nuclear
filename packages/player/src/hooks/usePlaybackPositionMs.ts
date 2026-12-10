import { useEffect, useRef, useState } from 'react';

import { PlaybackClock } from '../utils/playbackClock';
import { secondsToMs } from '../utils/time';

export const usePlaybackPositionMs = (
  seekSeconds: number,
  isAdvancing: boolean,
) => {
  const clockRef = useRef<PlaybackClock | null>(null);
  clockRef.current ??= new PlaybackClock();
  const [, setFrame] = useState(0);

  useEffect(() => {
    if (!isAdvancing) {
      return;
    }
    const tick = () => {
      setFrame((frame) => frame + 1);
      frame = requestAnimationFrame(tick);
    };
    let frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isAdvancing]);

  const now = performance.now();
  clockRef.current.report(secondsToMs(seekSeconds), now, isAdvancing);
  return clockRef.current.read(now);
};
