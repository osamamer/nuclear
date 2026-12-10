import type { FC } from 'react';

import { useCurrentQueueItem } from '../hooks/useCurrentQueueItem';
import { useLyrics } from '../hooks/useLyrics';
import { useProviders } from '../hooks/useProviders';

export const LyricsPreloader: FC = () => {
  const currentItem = useCurrentQueueItem();
  const providers = useProviders('lyrics');
  useLyrics(currentItem, providers);
  return null;
};
