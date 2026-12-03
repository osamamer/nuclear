import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import type { MetadataProvider } from '@nuclearplayer/plugin-sdk';
import { CardGrid } from '@nuclearplayer/ui';

import { ConnectedAlbumCard } from '../../../components/ConnectedAlbumCard';
import { useAlbumDetails } from '../../../queries/albumDetails';
import { artistDiscographyQuery } from '../../../queries/artistDiscography';
import { pickEssentialAlbums } from '../../../services/discography';
import { normalizeTitle } from '../../../services/discover/trackKeys';
import { providersHost } from '../../../services/providersHost';

const VISIBLE_ALBUMS = 6;

type MoreByArtistProps = {
  providerId: string;
  albumId: string;
};

export const MoreByArtist: FC<MoreByArtistProps> = ({
  providerId,
  albumId,
}) => {
  const { t } = useTranslation('album');
  const { t: tArtist } = useTranslation('artist');
  const { data: album } = useAlbumDetails(providerId, albumId);
  const artist = album?.artists[0];
  const artistId =
    artist?.source?.provider === providerId ? artist.source.id : '';
  const hasAlbums = providersHost
    .get<MetadataProvider>(providerId, 'metadata')
    ?.artistMetadataCapabilities?.includes('artistAlbums');
  const { data: discography } = useQuery({
    ...artistDiscographyQuery(providerId, artistId),
    enabled: Boolean(artistId && hasAlbums),
  });

  if (!album || !artist || !discography) {
    return null;
  }

  const others = pickEssentialAlbums(discography, [], VISIBLE_ALBUMS + 1)
    .filter(
      (other) =>
        other.source.id !== albumId &&
        normalizeTitle(other.title) !== normalizeTitle(album.title),
    )
    .slice(0, VISIBLE_ALBUMS);

  if (others.length === 0) {
    return null;
  }

  return (
    <section data-testid="album-more-by-artist">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight">
          {t('moreBy', { artist: artist.name })}
        </h2>
        <Link
          to="/artist/$providerId/$artistId/discography"
          params={{ providerId, artistId }}
          className="text-foreground/70 hover:text-foreground flex shrink-0 items-center gap-1 text-sm font-semibold transition-colors"
        >
          {tArtist('showAllAlbums')}
          <ArrowRight size={16} />
        </Link>
      </div>
      <CardGrid className="grid-cols-2 pr-0 pb-0 sm:grid-cols-3 xl:grid-cols-6">
        {others.map((other) => (
          <ConnectedAlbumCard
            key={other.source.id}
            album={other}
            className="w-full"
            actionsOnHover
          />
        ))}
      </CardGrid>
    </section>
  );
};
