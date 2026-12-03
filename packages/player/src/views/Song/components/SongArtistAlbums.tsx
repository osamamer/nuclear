import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import type { Track } from '@nuclearplayer/model';
import { CardGrid } from '@nuclearplayer/ui';

import { ConnectedAlbumCard } from '../../../components/ConnectedAlbumCard';
import { artistDiscographyQuery } from '../../../queries/artistDiscography';
import { pickEssentialAlbums } from '../../../services/discography';
import { useSongArtistSource } from '../hooks/useSongArtistSource';

const VISIBLE_ALBUMS = 6;

type SongArtistAlbumsProps = {
  track: Track;
};

export const SongArtistAlbums: FC<SongArtistAlbumsProps> = ({ track }) => {
  const { t } = useTranslation('album');
  const { t: tArtist } = useTranslation('artist');
  const { artist, source, supports } = useSongArtistSource(track);
  const { data: discography } = useQuery({
    ...artistDiscographyQuery(source?.provider ?? '', source?.id ?? ''),
    enabled: supports('artistAlbums'),
  });

  if (!artist || !source || !discography) {
    return null;
  }

  const albums = pickEssentialAlbums(discography, [], VISIBLE_ALBUMS);

  if (albums.length === 0) {
    return null;
  }

  return (
    <section data-testid="song-artist-albums">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight">
          {t('moreBy', { artist: artist.name })}
        </h2>
        <Link
          to="/artist/$providerId/$artistId/discography"
          params={{ providerId: source.provider, artistId: source.id }}
          className="text-foreground/70 hover:text-foreground flex shrink-0 items-center gap-1 text-sm font-semibold transition-colors"
        >
          {tArtist('showAllAlbums')}
          <ArrowRight size={16} />
        </Link>
      </div>
      <CardGrid className="grid-cols-2 pr-0 pb-0 sm:grid-cols-3 xl:grid-cols-6">
        {albums.map((album) => (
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
