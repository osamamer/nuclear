import { FC, ReactNode } from 'react';

import { ArtistCredit, Track } from '@nuclearplayer/model';

export type TrackTableLabels = {
  headers: {
    artist: string;
    title: string;
    album: string;
    duration: string;
    spotifyStreams?: string;
  };
  favorite: string;
  unfavorite: string;
  playAll: string;
  addAllToQueue: string;
  addToQueue: string;
  trackOptions: string;
  remove: string;
  filterPlaceholder: string;
  nowPlaying?: string;
};

export type TrackTableSkeletonColumnKind = 'icon' | 'thumbnail' | 'text';

export type TrackTableClasses = {
  root?: string;
};

export type TrackTableActions<T extends Track = Track> = {
  onReorder?: (fromIndex: number, toIndex: number) => void;
  onRowClick?: (track: T, index: number) => void;
  onTitleClick?: (track: T) => void;
  onArtistClick?: (artist: ArtistCredit) => void;
  onPlayNext?: (track: T) => void;
  onAddToQueue?: (track: T) => void;
  onToggleFavorite?: (track: T) => void;
  onRemove?: (track: T, index: number) => void;
  onPlayAll?: () => void;
  onAddAllToQueue?: () => void;
};

export type ContextMenuWrapperProps<T extends Track = Track> = {
  track: T;
  children: ReactNode;
  index?: number;
};

export type TrackTableProps<T extends Track = Track> = {
  tracks: T[];
  scrollHeader?: ReactNode;
  filterValue?: string;
  onFilterChange?: (value: string) => void;
  getItemId?: (track: T, index: number) => string;
  customColumns?: unknown[];
  features?: {
    header?: boolean;
    filterable?: boolean;
    sortable?: boolean;
    selectable?: boolean;
    reorderable?: boolean;
    favorites?: boolean;
    playAll?: boolean;
    addAllToQueue?: boolean;
    contextMenu?: boolean;
  };
  display?: {
    displayDeleteButton?: boolean;
    displayPosition?: boolean;
    displayThumbnail?: boolean;
    displayFavorite?: boolean;
    displayArtist?: boolean;
    displayAlbum?: boolean;
    displayDuration?: boolean;
    displaySpotifyStreams?: boolean;
    displayQueueControls?: boolean;
  };
  actions: TrackTableActions<T>;
  meta?: {
    isTrackFavorite?: (track: T) => boolean;
    ContextMenuWrapper?: FC<ContextMenuWrapperProps<T>>;
    activeTrackKey?: string;
    isActiveTrackPaused?: boolean;
  };
  rowHeight?: number;
  overscan?: number;
  classes?: TrackTableClasses;
  labels: TrackTableLabels;
  'aria-label'?: string;
};
