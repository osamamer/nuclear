import {
  Heart,
  Layers,
  ListEnd,
  ListMusicIcon,
  ListStart,
  PencilLine,
  Play,
  ThumbsDown,
  Trash2,
} from 'lucide-react';
import { FC, ReactNode } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork, Track } from '@nuclearplayer/model';
import { TrackContextMenu } from '@nuclearplayer/ui';

import { useTrackActions } from '../hooks/useTrackActions';
import { playbackManager } from '../services/playback';
import { trackPreferenceId, useAccountStore } from '../stores/accountStore';
import { usePlaylistPickerStore } from '../stores/playlistPickerStore';
import { useSongInfoPickerStore } from '../stores/songInfoPickerStore';
import { useVersionPickerStore } from '../stores/versionPickerStore';

type ConnectedTrackContextMenuProps = {
  track: Track;
  children: ReactNode;
  playlistId?: string;
  playlistTracks?: Track[];
  index?: number;
  onRemoveFromPlaylist?: () => void;
  contextOnly?: boolean;
};

export const ConnectedTrackContextMenu: FC<ConnectedTrackContextMenuProps> = ({
  track,
  children,
  playlistId,
  playlistTracks,
  index,
  onRemoveFromPlaylist,
  contextOnly,
}) => {
  const { t } = useTranslation('track');
  const { t: tPlaylists } = useTranslation('playlists');
  const trackActions = useTrackActions();
  const openPlaylistPicker = usePlaylistPickerStore((state) => state.open);
  const openVersionPicker = useVersionPickerStore((state) => state.open);
  const openSongInfoPicker = useSongInfoPickerStore((state) => state.open);

  const mainArtist = track.artists[0]?.name ?? '';
  const preferenceId = trackPreferenceId(mainArtist, track.title);
  const isSignedIn = useAccountStore((state) => state.session !== null);
  const isRejected = useAccountStore(
    (state) => preferenceId in state.preferences,
  );
  const toggleRejected = () => {
    const { rejectTrack, removePreference } = useAccountStore.getState();
    void (isRejected
      ? removePreference(preferenceId)
      : rejectTrack(mainArtist, track.title));
  };

  const isFavorite = trackActions.isFavorite(track);
  const thumbnail = pickArtwork(track.artwork, 'thumbnail', 64)?.url;
  const artistNames = track.artists.map((a) => a.name).join(', ');
  const playNow = () => {
    if (playlistId && playlistTracks && index !== undefined) {
      playbackManager.playTracks(playlistTracks, playlistId, index);
      return;
    }
    trackActions.playNow(track);
  };

  return (
    <TrackContextMenu>
      <TrackContextMenu.Trigger contextOnly={contextOnly}>
        {children}
      </TrackContextMenu.Trigger>
      <TrackContextMenu.Content>
        <TrackContextMenu.Header
          title={track.title}
          subtitle={artistNames}
          coverUrl={thumbnail}
        />
        <TrackContextMenu.Action icon={<Play size={16} />} onClick={playNow}>
          {t('actions.playNow')}
        </TrackContextMenu.Action>
        <TrackContextMenu.Action
          icon={<ListStart size={16} />}
          onClick={() => trackActions.addNext(track, playlistId)}
        >
          {t('actions.playNext')}
        </TrackContextMenu.Action>
        <TrackContextMenu.Action
          icon={<ListEnd size={16} />}
          onClick={() => trackActions.addToQueue(track, playlistId)}
        >
          {t('actions.addToQueue')}
        </TrackContextMenu.Action>
        <TrackContextMenu.Action
          icon={<Layers size={16} />}
          onClick={() => openVersionPicker(track, playlistId)}
          data-testid="choose-version-action"
        >
          {t('actions.chooseVersion')}
        </TrackContextMenu.Action>
        <TrackContextMenu.Action
          icon={<PencilLine size={16} />}
          onClick={() => openSongInfoPicker(track, playlistId)}
          data-testid="fix-song-info-action"
        >
          {t('actions.fixSongInfo')}
        </TrackContextMenu.Action>
        <TrackContextMenu.Action
          icon={<Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} />}
          onClick={() => trackActions.toggleFavorite(track)}
        >
          {isFavorite
            ? t('actions.removeFromFavorites')
            : t('actions.addToFavorites')}
        </TrackContextMenu.Action>
        {isSignedIn && (
          <TrackContextMenu.Action
            icon={<ThumbsDown size={16} />}
            onClick={toggleRejected}
            data-testid="not-interested-action"
          >
            {isRejected
              ? t('actions.interestedAgain')
              : t('actions.notInterested')}
          </TrackContextMenu.Action>
        )}
        <TrackContextMenu.Action
          icon={<ListMusicIcon size={16} />}
          onClick={() => openPlaylistPicker(track)}
          data-testid="add-to-playlist-action"
        >
          {tPlaylists('addToPlaylist')}
        </TrackContextMenu.Action>
        {onRemoveFromPlaylist && (
          <TrackContextMenu.Action
            icon={<Trash2 size={16} />}
            onClick={onRemoveFromPlaylist}
          >
            {t('actions.removeFromPlaylist')}
          </TrackContextMenu.Action>
        )}
      </TrackContextMenu.Content>
    </TrackContextMenu>
  );
};
