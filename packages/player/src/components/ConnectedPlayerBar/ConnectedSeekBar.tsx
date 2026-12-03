import { FC, useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { PlayerBar } from '@nuclearplayer/ui';

import { useQueueStore } from '../../stores/queueStore';
import { useSoundStore } from '../../stores/soundStore';

const LOADING_INDICATOR_DELAY_MS = 300;

export const ConnectedSeekBar: FC = () => {
  const currentItem = useQueueStore((s) => s.getCurrentItem());
  const streamLoadingItemId = useSoundStore((s) => s.streamLoadingItemId);
  const isLoading = currentItem?.status === 'loading';
  const loadingId =
    isLoading && currentItem.id === streamLoadingItemId
      ? streamLoadingItemId
      : undefined;
  const [indicatorId, setIndicatorId] = useState<string>();

  useEffect(() => {
    setIndicatorId(undefined);
    if (!loadingId) {
      return;
    }
    const timeout = setTimeout(
      () => setIndicatorId(loadingId),
      LOADING_INDICATOR_DELAY_MS,
    );
    return () => clearTimeout(timeout);
  }, [loadingId]);

  const { seek, duration, seekTo } = useSoundStore(
    useShallow((s) => ({
      seek: s.seek,
      duration: s.duration,
      seekTo: s.seekTo,
    })),
  );

  const safePosition = Number.isFinite(seek) ? seek : 0;
  const safeDuration = Number.isFinite(duration) ? duration : 0;
  const progress = safeDuration > 0 ? (safePosition / safeDuration) * 100 : 0;

  const handleSeek = (percent: number) => {
    if (duration > 0) {
      seekTo((percent / 100) * duration);
    }
  };

  return (
    <PlayerBar.SeekBar
      progress={progress}
      isLoading={isLoading}
      showLoadingIndicator={
        loadingId !== undefined && indicatorId === loadingId
      }
      onSeek={handleSeek}
    />
  );
};
