import { Disc3 } from 'lucide-react';
import { FC, useMemo } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork } from '@nuclearplayer/model';
import { ArtistLinks, DetailHero, formatTimeMillis } from '@nuclearplayer/ui';

import { ConnectedFavoriteButton } from '../../../components/ConnectedFavoriteButton';
import { DetailActions } from '../../../components/DetailActions';
import { useImageViewerLabels } from '../../../hooks/useImageViewerLabels';
import { useSongNavigation } from '../../../hooks/useSongNavigation';
import { albumToTracks, useAlbumDetails } from '../../../queries/albumDetails';

type AlbumHeaderProps = {
  providerId: string;
  albumId: string;
};

export const AlbumHeader: FC<AlbumHeaderProps> = ({ providerId, albumId }) => {
  const imageViewerLabels = useImageViewerLabels();
  const { t } = useTranslation('album');
  const { openArtist } = useSongNavigation();
  const {
    data: album,
    isLoading,
    isError,
  } = useAlbumDetails(providerId, albumId);
  const tracks = useMemo(() => (album ? albumToTracks(album) : []), [album]);

  if (isLoading) {
    return <DetailHero.Skeleton data-testid="album-header-skeleton" />;
  }

  if (isError) {
    return (
      <div className="flex h-100 w-full flex-col items-center justify-center gap-3 p-6">
        <div className="text-accent-red">{t('errors.failedToLoadDetails')}</div>
      </div>
    );
  }

  if (!album) {
    return null;
  }

  const releaseYear = album.releaseDate
    ? new Date(album.releaseDate.dateIso).getUTCFullYear()
    : undefined;
  const totalDurationMs = tracks.reduce(
    (total, track) => total + (track.durationMs ?? 0),
    0,
  );
  const facts = [
    releaseYear,
    t('songs', { count: tracks.length }),
    totalDurationMs > 0 && formatTimeMillis(totalDurationMs),
  ].filter(Boolean);

  return (
    <DetailHero
      data-testid="album-header"
      eyebrow={t('title')}
      title={album.title}
      artworkUrl={pickArtwork(album.artwork, 'cover', 600)?.url}
      fullArtworkUrl={pickArtwork(album.artwork, 'cover', 1600)?.url}
      imageViewerLabels={imageViewerLabels}
      backdropUrl={pickArtwork(album.artwork, 'cover', 300)?.url}
      placeholder={<Disc3 size={72} className="text-foreground/30" />}
      meta={
        <>
          <div className="flex flex-wrap items-center gap-x-2 text-sm">
            <ArtistLinks
              className="font-bold"
              artists={album.artists}
              onArtistClick={openArtist}
            />
            {facts.map((fact) => (
              <span key={String(fact)} className="text-foreground/70">
                · {fact}
              </span>
            ))}
          </div>
          {album.genres && album.genres.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {album.genres.map((genre) => (
                <span
                  key={genre}
                  className="bg-foreground/10 rounded-full px-3 py-1 text-xs font-semibold"
                >
                  {genre}
                </span>
              ))}
            </div>
          )}
        </>
      }
      actions={
        <>
          <DetailActions tracks={tracks} />
          <ConnectedFavoriteButton
            type="album"
            source={{ provider: providerId, id: albumId }}
            data={{ title: album.title, artwork: album.artwork }}
            className="rounded-full"
            data-testid="album-favorite-button"
          />
        </>
      }
    />
  );
};
