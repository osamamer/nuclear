import { Link } from '@tanstack/react-router';
import { EllipsisVertical, Music, Play, Plus } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork, type Track } from '@nuclearplayer/model';
import {
  ArtistLinks,
  Button,
  FavoriteButton,
  formatTimeMillis,
  StatChip,
} from '@nuclearplayer/ui';

import { ConnectedTrackContextMenu } from '../../../components/ConnectedTrackContextMenu';
import { useSongNavigation } from '../../../hooks/useSongNavigation';
import { useTrackActions } from '../../../hooks/useTrackActions';
import { providersHost } from '../../../services/providersHost';

const streamCountFormat = new Intl.NumberFormat();

type SongHeaderProps = {
  track: Track;
};

export const SongHeader: FC<SongHeaderProps> = ({ track }) => {
  const { t } = useTranslation('song');
  const { t: tTrack } = useTranslation('track');
  const trackActions = useTrackActions();
  const { openArtist } = useSongNavigation();
  const cover = pickArtwork(track.artwork, 'cover', 600);
  const album = track.album;
  const canOpenAlbum =
    album !== undefined &&
    providersHost.get(album.source.provider, 'metadata') !== undefined;

  return (
    <div className="border-border surface-card shadow-shadow flex flex-col gap-6 rounded-md border-(length:--border-width) p-6 md:flex-row">
      <div className="border-border bg-muted flex size-60 shrink-0 items-center justify-center overflow-hidden rounded-md border-(length:--border-width)">
        {cover ? (
          <img
            src={cover.url}
            alt={track.title}
            className="size-full object-cover select-none"
          />
        ) : (
          <Music size={64} className="text-foreground/30" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1
            data-testid="song-title"
            dir="auto"
            className="font-heading text-4xl font-extrabold tracking-tight break-words"
          >
            {track.title}
          </h1>
          <ArtistLinks
            data-testid="song-artists"
            className="text-lg"
            artists={track.artists}
            onArtistClick={openArtist}
          />
          {album && (
            <div data-testid="song-album" className="text-foreground/60">
              {canOpenAlbum ? (
                <Link
                  to="/album/$providerId/$albumId"
                  params={{
                    providerId: album.source.provider,
                    albumId: album.source.id,
                  }}
                  className="hover:underline"
                >
                  {album.title}
                </Link>
              ) : (
                album.title
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          {track.durationMs !== undefined && (
            <StatChip
              value={formatTimeMillis(track.durationMs)}
              label={t('duration')}
            />
          )}
          {track.spotifyStreamCount !== undefined && (
            <StatChip
              value={streamCountFormat.format(track.spotifyStreamCount)}
              label={t('spotifyStreams')}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            data-testid="song-play"
            onClick={() => trackActions.playNow(track)}
          >
            <Play size={16} className="mr-2" />
            {tTrack('actions.playNow')}
          </Button>
          <Button variant="text" onClick={() => trackActions.addToQueue(track)}>
            <Plus size={16} className="mr-2" />
            {tTrack('actions.addToQueue')}
          </Button>
          <FavoriteButton
            isFavorite={trackActions.isFavorite(track)}
            onToggle={() => trackActions.toggleFavorite(track)}
            ariaLabelAdd={tTrack('actions.addToFavorites')}
            ariaLabelRemove={tTrack('actions.removeFromFavorites')}
          />
          <ConnectedTrackContextMenu track={track}>
            <Button size="icon" variant="text" aria-label={t('options')}>
              <EllipsisVertical size={18} />
            </Button>
          </ConnectedTrackContextMenu>
        </div>
      </div>
    </div>
  );
};
