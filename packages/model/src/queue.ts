import type { Track } from './index';

export type QueueItem = {
  id: string;
  track: Track;
  playlistId?: string;
  queuedByUser?: boolean;
  isPlaylistHistory?: boolean;
  isRecommendation?: boolean;
  status: 'idle' | 'loading' | 'success' | 'error';
  error?: string;
  addedAtIso: string;
};

export type RepeatMode = 'off' | 'all' | 'one';

export type Queue = {
  items: QueueItem[];
  currentIndex: number;
};
