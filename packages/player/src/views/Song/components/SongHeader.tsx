import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { EllipsisVertical, Music, Play, Plus } from 'lucide-react';
import { DateTime } from 'luxon';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork, type Album, type Track } from '@nuclearplayer/model';
import {
  ArtistLinks,
  Button,
  DetailHero,
  FavoriteButton,
  formatTimeMillis,
  Tooltip,
} from '@nuclearplayer/ui';

import { ConnectedTrackContextMenu } from '../../../components/ConnectedTrackContextMenu';
import { useImageViewerLabels } from '../../../hooks/useImageViewerLabels';
import { useSongNavigation } from '../../../hooks/useSongNavigation';
import { useTrackActions } from '../../../hooks/useTrackActions';
import { providersHost } from '../../../services/providersHost';
import { commands } from '../../../services/tauri/bindings';
import { unwrapResult } from '../../../services/tauri/results';
import { useSongDetails } from '../hooks/useSongDetails';

const streamCountFormat = new Intl.NumberFormat();

type SongHeaderProps = {
  track: Track;
};

const SongAlbum: FC<{ album: NonNullable<Track['album']> }> = ({ album }) => {
  const canOpen =
    providersHost.get(album.source.provider, 'metadata') !== undefined;

  return (
    <span data-testid="song-album" className="font-semibold">
      {canOpen ? (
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
    </span>
  );
};

const formatReleaseDate = (album: Album) => {
  if (!album.releaseDate) {
    return null;
  }
  const date = DateTime.fromISO(album.releaseDate.dateIso);
  if (!date.isValid) {
    return null;
  }
  if (album.releaseDate.precision === 'year') {
    return String(date.year);
  }
  if (album.releaseDate.precision === 'month') {
    return date.toFormat('LLLL yyyy');
  }
  return date.toLocaleString(DateTime.DATE_MED);
};

export const SongHeader: FC<SongHeaderProps> = ({ track: initialTrack }) => {
  const imageViewerLabels = useImageViewerLabels();
  const { t } = useTranslation('song');
  const { t: tTrack } = useTranslation('track');
  const trackActions = useTrackActions();
  const { openArtist } = useSongNavigation();
  const { track, album } = useSongDetails(initialTrack);
  const artists = initialTrack.artists.map((artist) => artist.name);
  const { data: stats } = useQuery({
    queryKey: ['history', 'trackStats', artists, initialTrack.title],
    queryFn: async () =>
      unwrapResult(
        await commands.historyTrackStats(artists, initialTrack.title),
      ),
  });
  const releaseDate = album ? formatReleaseDate(album) : null;
  const genres = [...(album?.genres ?? []), ...(track.tags ?? [])]
    .filter(
      (genre, index, all) =>
        all.findIndex(
          (other) => other.toLowerCase() === genre.toLowerCase(),
        ) === index,
    )
    .slice(0, 4);
  const facts = [
    releaseDate && t('released', { date: releaseDate }),
    track.trackNumber !== undefined &&
      t('trackNumber', { number: track.trackNumber }),
    track.durationMs !== undefined && formatTimeMillis(track.durationMs),
    track.spotifyStreamCount !== undefined &&
      t('streams', {
        count: track.spotifyStreamCount,
        formatted: streamCountFormat.format(track.spotifyStreamCount),
      }),
    Boolean(stats?.plays) && t('yourPlays', { count: stats?.plays ?? 0 }),
    stats?.lastPlayedAt &&
      t('lastPlayedOn', {
        date: DateTime.fromMillis(stats.lastPlayedAt).toRelativeCalendar(),
      }),
  ].filter((fact): fact is string => Boolean(fact));

  return (
    <DetailHero
      data-testid="song-header"
      eyebrow={t('title')}
      title={track.title}
      artworkUrl={pickArtwork(track.artwork, 'cover', 600)?.url}
      fullArtworkUrl={pickArtwork(track.artwork, 'cover', 1600)?.url}
      imageViewerLabels={imageViewerLabels}
      backdropUrl={pickArtwork(track.artwork, 'cover', 300)?.url}
      placeholder={<Music size={72} className="text-foreground/30" />}
      meta={
        <div className="flex flex-wrap items-center gap-x-2 text-sm">
          <ArtistLinks
            data-testid="song-artists"
            className="font-bold"
            artists={track.artists}
            onArtistClick={openArtist}
          />
          {track.album && (
            <>
              <span className="text-foreground/70">·</span>
              <SongAlbum album={track.album} />
            </>
          )}
          {facts.map((fact) => (
            <span
              key={fact}
              data-testid="song-fact"
              className="text-foreground/70"
            >
              · {fact}
            </span>
          ))}
          {genres.length > 0 && (
            <div className="mt-2 flex w-full flex-wrap gap-1.5">
              {genres.map((genre) => (
                <span
                  key={genre}
                  data-testid="song-genre"
                  className="border-foreground/20 bg-foreground/5 rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize"
                >
                  {genre}
                </span>
              ))}
            </div>
          )}
        </div>
      }
      actions={
        <>
          <Tooltip content={tTrack('actions.playNow')} side="bottom">
            <Button
              size="flexible"
              className="surface-primary hover:bg-primary size-14 justify-center rounded-full transition-transform hover:scale-105"
              data-testid="song-play"
              aria-label={tTrack('actions.playNow')}
              onClick={() => trackActions.playNow(initialTrack)}
            >
              <Play size={22} fill="currentColor" />
            </Button>
          </Tooltip>
          <Tooltip content={tTrack('actions.addToQueue')} side="bottom">
            <Button
              size="icon"
              variant="text"
              className="rounded-full"
              aria-label={tTrack('actions.addToQueue')}
              onClick={() => trackActions.addToQueue(initialTrack)}
            >
              <Plus size={22} />
            </Button>
          </Tooltip>
          <FavoriteButton
            isFavorite={trackActions.isFavorite(initialTrack)}
            onToggle={() => trackActions.heart(initialTrack)}
            className="rounded-full"
            ariaLabelAdd={tTrack('actions.like')}
            ariaLabelRemove={tTrack('actions.liked')}
          />
          <ConnectedTrackContextMenu track={initialTrack}>
            <Button
              size="icon"
              variant="text"
              className="rounded-full"
              aria-label={t('options')}
            >
              <EllipsisVertical size={20} />
            </Button>
          </ConnectedTrackContextMenu>
        </>
      }
    />
  );
};
