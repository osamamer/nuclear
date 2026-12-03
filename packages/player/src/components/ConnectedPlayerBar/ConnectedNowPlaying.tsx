import { Layers } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork } from '@nuclearplayer/model';
import { Button, FavoriteButton, PlayerBar, Tooltip } from '@nuclearplayer/ui';

import { useHeartTrack } from '../../hooks/useHeartTrack';
import { useSongNavigation } from '../../hooks/useSongNavigation';
import { useFavoritesStore } from '../../stores/favoritesStore';
import { useQueueStore } from '../../stores/queueStore';
import { useVersionPickerStore } from '../../stores/versionPickerStore';
import { ConnectedTrackContextMenu } from '../ConnectedTrackContextMenu';

export const ConnectedNowPlaying: FC = () => {
  const { t } = useTranslation('playerBar');
  const { t: tTrack } = useTranslation('track');
  const { openSong, openArtist } = useSongNavigation();
  const currentItem = useQueueStore((s) => s.getCurrentItem());
  const isTrackFavorite = useFavoritesStore((state) => state.isTrackFavorite);
  useFavoritesStore((state) => state.tracks);
  const heartTrack = useHeartTrack();
  const openVersionPicker = useVersionPickerStore((state) => state.open);

  const track = currentItem?.track;
  const isFavorite = track ? isTrackFavorite(track.source) : false;

  const artwork = pickArtwork(track?.artwork, 'thumbnail', 64);
  const title = track?.title ?? t('noTrackPlaying');
  const artist = track?.artists[0]?.name ?? '';
  const chooseVersionLabel = tTrack('actions.chooseVersion');

  const handleToggleFavorite = () => {
    if (track) {
      heartTrack(track);
    }
  };

  const nowPlaying = (
    <PlayerBar.NowPlaying
      title={title}
      artist={artist}
      coverUrl={artwork?.url}
      onArtistClick={
        track?.artists[0] ? () => openArtist(track.artists[0]) : undefined
      }
      onTitleClick={track ? () => openSong(track) : undefined}
      action={
        currentItem && (
          <div className="flex shrink-0 items-center gap-2">
            <FavoriteButton
              size="sm"
              isFavorite={isFavorite}
              onToggle={handleToggleFavorite}
              ariaLabelAdd={tTrack('actions.like')}
              ariaLabelRemove={tTrack('actions.liked')}
            />
            <Tooltip content={chooseVersionLabel} side="top">
              <Button
                size="icon-sm"
                variant="text"
                className="focus-visible:ring-2 focus-visible:ring-inset"
                aria-label={chooseVersionLabel}
                aria-haspopup="dialog"
                onClick={() =>
                  openVersionPicker(currentItem.track, currentItem.playlistId)
                }
              >
                <Layers size={16} />
              </Button>
            </Tooltip>
          </div>
        )
      }
    />
  );

  return currentItem ? (
    <ConnectedTrackContextMenu
      track={currentItem.track}
      playlistId={currentItem.playlistId}
      contextOnly
    >
      <div className="min-w-0" tabIndex={0}>
        {nowPlaying}
      </div>
    </ConnectedTrackContextMenu>
  ) : (
    nowPlaying
  );
};
