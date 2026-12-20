import { useEffect } from 'react';

import type { QueueItem } from '@nuclearplayer/model';

import { streamPreloader } from '../services/streamResolution/streamPreloader';
import { upcomingShuffledItemIds, useQueueStore } from '../stores/queueStore';
import { getSetting } from '../stores/settingsStore';
import { useCoreSetting } from './useCoreSetting';

const upcomingItemIds = (
  items: QueueItem[],
  currentIndex: number,
  count: number,
): string[] => {
  if (count <= 0) {
    return [];
  }
  if (getSetting('core.playback.shuffle') === true) {
    return upcomingShuffledItemIds(count);
  }
  const wraps = getSetting('core.playback.repeat') === 'all';
  const upcoming: string[] = [];
  for (
    let offset = 1;
    offset < items.length && upcoming.length < count;
    offset++
  ) {
    const index = currentIndex + offset;
    if (index >= items.length && !wraps) {
      break;
    }
    upcoming.push(items[index % items.length].id);
  }
  return upcoming;
};

const isCurrentSettled = (item: QueueItem | undefined): boolean =>
  item?.status === 'success' || item?.status === 'error';

export const useStreamPreloading = (): void => {
  const [preloadCount] = useCoreSetting<number>('playback.preloadCount');
  const count = preloadCount ?? 0;

  useEffect(() => {
    const sync = () => {
      const { items, currentIndex, getCurrentItem } = useQueueStore.getState();
      streamPreloader.sync(
        isCurrentSettled(getCurrentItem())
          ? upcomingItemIds(items, currentIndex, count)
          : [],
      );
    };

    sync();
    return useQueueStore.subscribe(sync);
  }, [count]);
};
