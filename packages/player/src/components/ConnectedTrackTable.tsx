import { FC, useCallback, useMemo } from 'react';

import type { Track } from '@nuclearplayer/model';
import {
  ContextMenuWrapperProps,
  TrackTable,
  TrackTableActions,
  TrackTableProps,
} from '@nuclearplayer/ui';

import { useCurrentQueueItem } from '../hooks/useCurrentQueueItem';
import { usePlaybackActivity } from '../hooks/usePlaybackActivity';
import { useQueueActions } from '../hooks/useQueueActions';
import { useSongNavigation } from '../hooks/useSongNavigation';
import { useTrackActions } from '../hooks/useTrackActions';
import { useTrackTableLabels } from '../hooks/useTrackTableLabels';
import { playbackManager } from '../services/playback';
import { ConnectedTrackContextMenu } from './ConnectedTrackContextMenu';

type ConnectedTrackTableProps = Omit<
  TrackTableProps<Track>,
  'actions' | 'meta' | 'labels'
> & {
  actions?: Pick<TrackTableActions<Track>, 'onRemove' | 'onReorder'>;
  activeTrackKey?: string;
  showSpotifyStreams?: boolean;
  sourcePlaylistId?: string;
  onPlayTrack?: (track: Track, index: number) => void;
};

export const ConnectedTrackTable: FC<ConnectedTrackTableProps> = (props) => {
  const {
    actions: externalActions,
    activeTrackKey,
    showSpotifyStreams,
    sourcePlaylistId,
    onPlayTrack,
    ...restProps
  } = props;
  const { tracks, display } = restProps;
  const trackActions = useTrackActions();
  const queueActions = useQueueActions();
  const { openSong, openArtist } = useSongNavigation();
  const labels = useTrackTableLabels();
  const { hasStartedPlayback, isPaused } = usePlaybackActivity();
  const currentTrack = useCurrentQueueItem()?.track;
  const playingTrackKey =
    activeTrackKey ??
    (currentTrack
      ? `${currentTrack.source.provider}/${currentTrack.source.id}`
      : undefined);
  const onRemove = externalActions?.onRemove;
  const onReorder = externalActions?.onReorder;

  const playNow = useCallback(
    (track: Track, index: number) => {
      if (onPlayTrack) {
        onPlayTrack(track, index);
        return;
      }
      if (sourcePlaylistId) {
        playbackManager.playTracks(tracks, sourcePlaylistId, index);
        return;
      }
      trackActions.playNow(track);
    },
    [onPlayTrack, sourcePlaylistId, tracks, trackActions],
  );

  const TrackContextMenuWrapper = useMemo<FC<ContextMenuWrapperProps<Track>>>(
    () =>
      function TrackContextMenuWrapper({ track, children, index }) {
        return (
          <ConnectedTrackContextMenu
            track={track}
            playlistId={sourcePlaylistId}
            playlistTracks={tracks}
            index={index}
            onRemoveFromPlaylist={
              onRemove && index !== undefined
                ? () => onRemove(track, index)
                : undefined
            }
          >
            {children}
          </ConnectedTrackContextMenu>
        );
      },
    [sourcePlaylistId, tracks, onRemove],
  );

  const resolvedDisplay = useMemo(
    () => ({
      displayFavorite: true,
      ...display,
      displaySpotifyStreams:
        showSpotifyStreams &&
        tracks.some((track) => track.spotifyStreamCount !== undefined),
    }),
    [display, showSpotifyStreams, tracks],
  );

  const actions = useMemo<TrackTableActions<Track>>(
    () => ({
      onAddToQueue: (track: Track) =>
        queueActions.addToQueue([track], sourcePlaylistId),
      onRowClick: playNow,
      onTitleClick: openSong,
      onArtistClick: openArtist,
      onPlayNext: (track: Track) =>
        queueActions.addNext([track], sourcePlaylistId),
      onToggleFavorite: trackActions.heart,
      onReorder,
      onPlayAll: () => playbackManager.playTracks(tracks, sourcePlaylistId),
      onAddAllToQueue: () => {
        queueActions.addToQueue(tracks, sourcePlaylistId);
      },
    }),
    [
      queueActions,
      sourcePlaylistId,
      playNow,
      openSong,
      openArtist,
      trackActions.heart,
      onReorder,
      tracks,
    ],
  );

  const meta = useMemo(
    () => ({
      isTrackFavorite: trackActions.isFavorite,
      ContextMenuWrapper: TrackContextMenuWrapper,
      activeTrackKey: hasStartedPlayback ? playingTrackKey : undefined,
      isActiveTrackPaused: isPaused,
    }),
    [
      trackActions.isFavorite,
      TrackContextMenuWrapper,
      playingTrackKey,
      hasStartedPlayback,
      isPaused,
    ],
  );

  return (
    <TrackTable
      {...restProps}
      labels={labels}
      display={resolvedDisplay}
      actions={actions}
      meta={meta}
    />
  );
};
