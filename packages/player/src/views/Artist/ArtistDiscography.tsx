import { Link, useParams } from '@tanstack/react-router';
import groupBy from 'lodash-es/groupBy';
import { ArrowLeft, Disc3 } from 'lucide-react';
import { FC, useMemo, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import {
  CardGrid,
  EmptyState,
  FilterChips,
  ScrollableArea,
} from '@nuclearplayer/ui';

import { ConnectedAlbumCard } from '../../components/ConnectedAlbumCard';
import {
  useDatedDiscography,
  type DatedAlbum,
} from '../../queries/artistDiscography';
import { useArtistBio } from './hooks/useArtistBio';

type DiscographyOrder = 'oldest' | 'newest';

const groupByYear = (albums: DatedAlbum[], order: DiscographyOrder) => {
  const direction = order === 'oldest' ? 1 : -1;
  const dated = albums
    .filter(({ releasedAt }) => releasedAt)
    .sort(
      (first, second) =>
        direction *
        (first.releasedAt!.toMillis() - second.releasedAt!.toMillis()),
    );
  const byYear = groupBy(dated, ({ releasedAt }) => releasedAt!.year);
  const years = Object.keys(byYear).sort(
    (first, second) => direction * (Number(first) - Number(second)),
  );
  return {
    years: years.map((year) => ({ year, albums: byYear[year] })),
    undated: albums.filter(({ releasedAt }) => !releasedAt),
  };
};

const AlbumsOfYear: FC<{ title?: string; albums: DatedAlbum[] }> = ({
  title,
  albums,
}) => (
  <section data-testid="discography-year" className="mb-8">
    {title && (
      <h2 className="mb-3 text-xl font-bold tracking-tight">{title}</h2>
    )}
    <CardGrid className="pr-0">
      {albums.map(({ album }) => (
        <ConnectedAlbumCard
          key={album.source.id}
          album={album}
          className="w-full"
          subtitle=""
          actionsOnHover
        />
      ))}
    </CardGrid>
  </section>
);

export const ArtistDiscography: FC = () => {
  const { t } = useTranslation('artist');
  const { providerId, artistId } = useParams({
    from: '/artist/$providerId/$artistId_/discography',
  });
  const [order, setOrder] = useState<DiscographyOrder>('oldest');
  const { data: artist } = useArtistBio(providerId, artistId);
  const {
    data: albums,
    isLoading,
    isError,
  } = useDatedDiscography(providerId, artistId);
  const { years, undated } = useMemo(
    () => groupByYear(albums ?? [], order),
    [albums, order],
  );

  return (
    <ScrollableArea
      className="surface-background"
      data-testid="discography-view"
    >
      <div className="flex flex-col p-6">
        <Link
          to="/artist/$providerId/$artistId"
          params={{ providerId, artistId }}
          className="text-foreground/70 hover:text-foreground mb-3 inline-flex items-center gap-1 self-start text-sm font-semibold transition-colors"
        >
          <ArrowLeft size={16} />
          {artist?.name ?? t('backToArtist')}
        </Link>
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-4xl font-extrabold tracking-tight">
            {t('discography')}
          </h1>
          {years.length > 0 && (
            <FilterChips
              items={[
                { id: 'oldest', label: t('oldestFirst') },
                { id: 'newest', label: t('newestFirst') },
              ]}
              selected={order}
              onChange={(id) => setOrder(id as DiscographyOrder)}
            />
          )}
        </div>
        {isLoading && (
          <CardGrid.Skeleton count={18} data-testid="discography-skeleton" />
        )}
        {isError && (
          <div className="text-accent-red">
            {t('errors.failedToLoadAlbums')}
          </div>
        )}
        {albums?.length === 0 && (
          <EmptyState icon={<Disc3 size={48} />} title={t('noAlbums')} />
        )}
        {years.map(({ year, albums: yearAlbums }) => (
          <AlbumsOfYear key={year} title={year} albums={yearAlbums} />
        ))}
        {undated.length > 0 && (
          <AlbumsOfYear
            title={years.length > 0 ? t('unknownYear') : undefined}
            albums={undated}
          />
        )}
      </div>
    </ScrollableArea>
  );
};
