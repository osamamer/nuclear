import { ComponentProps } from 'react';

import type { ArtistCredit } from '@nuclearplayer/model';

export type HistoryRowLabels = {
  favorite: string;
  unfavorite: string;
  addToQueue: string;
};

export type HistoryRowClasses = {
  root?: string;
  thumbnail?: string;
  title?: string;
  artist?: string;
  time?: string;
};

export type HistoryRowProps = ComponentProps<'div'> & {
  title: string;
  artists: ArtistCredit[];
  time: string;
  artworkUrl?: string | null;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onAddToQueue?: () => void;
  onPlayNow?: () => void;
  onTitleClick?: () => void;
  onArtistClick?: (artist: ArtistCredit) => void;
  labels: HistoryRowLabels;
  classes?: HistoryRowClasses;
};
