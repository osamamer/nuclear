import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { FC, useMemo } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { CardGrid } from '@nuclearplayer/ui';

import { ConnectedAlbumCard } from '../../../components/ConnectedAlbumCard';
import { useArtistDiscography } from '../../../queries/artistDiscography';
import { artistTopTracksQuery } from '../../../queries/artistTopTracks';
import { pickEssentialAlbums } from '../../../services/discography';
import { useArtistCapabilities } from '../hooks/useArtistCapabilities';

const ESSENTIAL_LIMIT = 6;
const GRID_CLASS = 'grid-cols-2 pr-0 pb-0 sm:grid-cols-3 xl:grid-cols-6';

type ArtistEssentialAlbumsProps = {
  providerId: string;
  artistId: string;
};

export const ArtistEssentialAlbums: FC<ArtistEssentialAlbumsProps> = ({
  providerId,
  artistId,
}) => {
  const { t } = useTranslation('artist');
  const capabilities = useArtistCapabilities(providerId);
  const {
    data: discography,
    isLoading,
    isError,
  } = useArtistDiscography(providerId, artistId);
  const { data: popularTracks, isLoading: isLoadingTracks } = useQuery({
    ...artistTopTracksQuery(providerId, artistId),
    enabled: capabilities.has('artistTopTracks'),
  });
  const essentials = useMemo(
    () =>
      discography
        ? pickEssentialAlbums(discography, popularTracks ?? [], ESSENTIAL_LIMIT)
        : [],
    [discography, popularTracks],
  );

  if (isLoading || isLoadingTracks) {
    return (
      <CardGrid.Skeleton
        data-testid="artist-albums-skeleton"
        count={ESSENTIAL_LIMIT}
        className={GRID_CLASS}
      />
    );
  }

  if (isError) {
    return (
      <div className="text-accent-red">{t('errors.failedToLoadAlbums')}</div>
    );
  }

  if (!discography || essentials.length === 0) {
    return null;
  }

  return (
    <section data-testid="artist-essential-albums">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight">{t('essentials')}</h2>
        {discography.albums.length > essentials.length && (
          <Link
            to="/artist/$providerId/$artistId/discography"
            params={{ providerId, artistId }}
            data-testid="show-discography"
            className="text-foreground/70 hover:text-foreground flex shrink-0 items-center gap-1 text-sm font-semibold transition-colors"
          >
            {t('showAllAlbums')}
            <ArrowRight size={16} />
          </Link>
        )}
      </div>
      <CardGrid className={GRID_CLASS}>
        {essentials.map((album) => (
          <ConnectedAlbumCard
            key={album.source.id}
            album={album}
            className="w-full"
            actionsOnHover
          />
        ))}
      </CardGrid>
    </section>
  );
};
