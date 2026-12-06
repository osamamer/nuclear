import { RefObject, useEffect } from 'react';

const GESTURE_GAP_MS = 250;
const GESTURE_WINDOW_MS = 3000;
const GESTURES_TO_STOP = 2;

export const useManualScrollStopsAutoScroll = (
  viewportRef: RefObject<HTMLDivElement | null>,
  isAutoScrolling: boolean,
  stopAutoScroll: () => void,
) => {
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !isAutoScrolling) {
      return;
    }
    let lastEventAt = -Infinity;
    let gestureStarts: number[] = [];

    const onUserScroll = () => {
      const now = performance.now();
      const startsNewGesture = now - lastEventAt > GESTURE_GAP_MS;
      lastEventAt = now;
      if (!startsNewGesture) {
        return;
      }
      gestureStarts = [
        ...gestureStarts.filter((start) => now - start < GESTURE_WINDOW_MS),
        now,
      ];
      if (gestureStarts.length >= GESTURES_TO_STOP) {
        stopAutoScroll();
      }
    };

    viewport.addEventListener('wheel', onUserScroll, { passive: true });
    viewport.addEventListener('touchmove', onUserScroll, { passive: true });
    return () => {
      viewport.removeEventListener('wheel', onUserScroll);
      viewport.removeEventListener('touchmove', onUserScroll);
    };
  }, [viewportRef, isAutoScrolling, stopAutoScroll]);
};
