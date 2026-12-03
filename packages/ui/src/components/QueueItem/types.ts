import { type VariantProps } from 'class-variance-authority';

import type { ArtistCredit, Track } from '@nuclearplayer/model';

import { queueItemVariants } from './variants';

export type QueueItemLabels = {
  removeButton?: string;
  playbackError?: string;
  recommendation?: string;
};

export type QueueItemProps = VariantProps<typeof queueItemVariants> & {
  track: Track;
  onSelect?: () => void;
  onRemove?: () => void;
  onTitleClick?: (track: Track) => void;
  onArtistClick?: (artist: ArtistCredit) => void;
  errorMessage?: string;
  isPaused?: boolean;
  isRecommendation?: boolean;
  labels: QueueItemLabels;
  classes?: {
    root?: string;
    thumbnail?: string;
    content?: string;
    title?: string;
    artist?: string;
    duration?: string;
    error?: string;
    removeButton?: string;
  };
};
