import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { openUrl } from '@tauri-apps/plugin-opener';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useMemo, useState, type FC, type ReactNode } from 'react';
import { toast } from 'sonner';

import { useTranslation } from '@nuclearplayer/i18n';
import {
  pickArtwork,
  type PlaylistIndexEntry,
  type ProviderRef,
  type SearchCategory,
  type SearchResults,
} from '@nuclearplayer/model';
import type { MetadataProvider } from '@nuclearplayer/plugin-sdk';
import {
  Button,
  Card,
  CardGrid,
  FilterChips,
  ViewShell,
} from '@nuclearplayer/ui';

import { ConnectedTrackTable } from '../../components/ConnectedTrackTable';
import { useActiveProvider } from '../../hooks/useActiveProvider';
import { useNavigateToPlaylist } from '../../hooks/useNavigateToPlaylist';
import { metadataHost } from '../../services/metadataHost';
import { PlaylistIndexTree } from '../../stores/PlaylistIndexTree';
import { usePlaylistStore } from '../../stores/playlistStore';
import { errorMessage } from '../../utils/errorMessage';
import { reportError } from '../../utils/logging';
import { useAiBackend } from '../Discover/hooks/useDiscover';
import { PlaylistCard } from '../Playlists/components/PlaylistCard';
import { playlistResultUrl } from './playlistResultUrl';
import { SearchEmptyState } from './SearchEmptyState';

const TRACK_PREVIEW_COUNT = 4;
const CARD_PREVIEW_COUNT = 5;
const PREVIEW_ROW_HEIGHT = 48;
const RESULT_CARD_GRID =
  'grid-cols-[repeat(auto-fill,minmax(min(100%,10.5rem),10.5rem))] *:w-full';

const ResultSection: FC<{
  title: string;
  showAll?: () => void;
  children: ReactNode;
}> = ({ title, showAll, children }) => {
  const { t } = useTranslation('search');

  return (
    <section aria-label={title} className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold tracking-tight">{title}</h2>
        {showAll && (
          <Button size="sm" variant="text" onClick={showAll}>
            {t('showAllResults', { category: title })}
            <ArrowRight size={14} className="ml-1.5" />
          </Button>
        )}
      </div>
      {children}
    </section>
  );
};

const SearchContent: FC<{
  provider: MetadataProvider | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  results: SearchResults | undefined;
  refetch: () => void;
  localPlaylists: PlaylistIndexEntry[];
}> = ({
  provider,
  isLoading,
  isError,
  error,
  results,
  refetch,
  localPlaylists,
}) => {
  const { t } = useTranslation(['search', 'common']);
  const navigate = useNavigate();
  const navigateToPlaylist = useNavigateToPlaylist();
  const openPlaylistResult = async (source: ProviderRef) => {
    const url = playlistResultUrl(source);
    if (!url) {
      toast.error(t('search:playlistUnavailable'));
      return;
    }
    try {
      if (!navigateToPlaylist(url)) {
        await openUrl(url);
      }
    } catch (error) {
      reportError('playlists', {
        userMessage: t('search:playlistUnavailable'),
        error,
      });
    }
  };
  const [filter, setFilter] = useState('all');
  const tracks = results?.tracks ?? [];
  const artists = results?.artists ?? [];
  const albums = results?.albums ?? [];
  const playlists = results?.playlists ?? [];
  const playlistCount = localPlaylists.length + playlists.length;
  const categories: { id: SearchCategory; count: number }[] = [
    { id: 'tracks', count: tracks.length },
    { id: 'artists', count: artists.length },
    { id: 'albums', count: albums.length },
    { id: 'playlists', count: playlistCount },
  ];
  const availableCategories = categories.filter(({ count }) => count > 0);
  const selected = availableCategories.some(({ id }) => id === filter)
    ? filter
    : 'all';
  const isOverview = selected === 'all' && availableCategories.length > 1;
  const showAllFor = (category: SearchCategory, limit: number) =>
    isOverview &&
    categories.some(({ id, count }) => id === category && count > limit)
      ? () => setFilter(category)
      : undefined;
  const cardLimit = isOverview ? CARD_PREVIEW_COUNT : undefined;
  const playlistGrid = (
    <CardGrid className={RESULT_CARD_GRID}>
      {localPlaylists.slice(0, cardLimit).map((playlist) => (
        <PlaylistCard
          key={playlist.id}
          playlist={playlist}
          onClick={() =>
            navigate({
              to: '/playlists/$playlistId',
              params: { playlistId: playlist.id },
            })
          }
        />
      ))}
      {playlists
        .slice(
          0,
          isOverview
            ? Math.max(0, CARD_PREVIEW_COUNT - localPlaylists.length)
            : undefined,
        )
        .map((playlist) => (
          <Card
            key={`${playlist.source.provider}:${playlist.source.id}`}
            title={playlist.name}
            src={pickArtwork(playlist.artwork, 'cover', 300)?.url}
            onClick={() => void openPlaylistResult(playlist.source)}
          />
        ))}
    </CardGrid>
  );
  const localResults = localPlaylists.length > 0 && (
    <ResultSection title={t('search:results.playlists')}>
      {playlistGrid}
    </ResultSection>
  );

  if (!provider) {
    return localResults || <SearchEmptyState />;
  }

  if (isLoading) {
    return localResults || <CardGrid.Skeleton data-testid="search-skeleton" />;
  }

  if (isError) {
    return (
      <div className="space-y-3">
        <div className="text-accent-red">{t('search:failedToLoad')}</div>
        <p
          data-testid="search-error-detail"
          className="text-foreground/60 text-sm break-words"
        >
          {errorMessage(error)}
        </p>
        <Button
          onClick={() => {
            void refetch();
          }}
        >
          {t('common:actions.retry')}
        </Button>
        {localResults}
      </div>
    );
  }

  if (availableCategories.length === 0) {
    return <p className="text-foreground/65 py-6">{t('search:noResults')}</p>;
  }

  const visible = (category: SearchCategory, count: number) =>
    count > 0 && (selected === 'all' || selected === category);
  const visibleTracks = isOverview
    ? tracks.slice(0, TRACK_PREVIEW_COUNT)
    : tracks;

  return (
    <div className="flex flex-col gap-6 pb-6">
      {availableCategories.length > 1 && (
        <FilterChips
          aria-label={t('search:filterResults')}
          items={[
            { id: 'all', label: t('search:filters.all') },
            ...availableCategories.map(({ id }) => ({
              id,
              label: t(`search:results.${id}`),
            })),
          ]}
          selected={selected}
          onChange={setFilter}
        />
      )}
      {visible('tracks', tracks.length) && (
        <ResultSection
          title={t('search:results.tracks')}
          showAll={showAllFor('tracks', TRACK_PREVIEW_COUNT)}
        >
          <div className="border-border/60 bg-muted/25 overflow-hidden rounded-2xl border p-1">
            <div
              style={{
                height: isOverview
                  ? visibleTracks.length * PREVIEW_ROW_HEIGHT
                  : 'min(60vh, 36rem)',
              }}
            >
              <ConnectedTrackTable
                key={String(isOverview)}
                showSpotifyStreams
                rowHeight={PREVIEW_ROW_HEIGHT}
                features={
                  isOverview
                    ? { header: false, filterable: false, sortable: false }
                    : { playAll: true, addAllToQueue: true }
                }
                tracks={visibleTracks}
              />
            </div>
          </div>
        </ResultSection>
      )}
      {visible('artists', artists.length) && (
        <ResultSection
          title={t('search:results.artists')}
          showAll={showAllFor('artists', CARD_PREVIEW_COUNT)}
        >
          <CardGrid className={RESULT_CARD_GRID}>
            {artists.slice(0, cardLimit).map((artist) => (
              <Card
                key={artist.source.id}
                title={artist.name}
                subtitle={artist.disambiguation}
                src={pickArtwork(artist.artwork, 'avatar', 300)?.url}
                className="[&_.aspect-square]:rounded-full"
                onClick={() =>
                  navigate({ to: `/artist/${provider.id}/${artist.source.id}` })
                }
              />
            ))}
          </CardGrid>
        </ResultSection>
      )}
      {visible('albums', albums.length) && (
        <ResultSection
          title={t('search:results.albums')}
          showAll={showAllFor('albums', CARD_PREVIEW_COUNT)}
        >
          <CardGrid className={RESULT_CARD_GRID}>
            {albums.slice(0, cardLimit).map((album) => (
              <Card
                key={album.source.id}
                title={album.title}
                subtitle={album.artists?.map(({ name }) => name).join(', ')}
                src={pickArtwork(album.artwork, 'cover', 300)?.url}
                onClick={() =>
                  navigate({ to: `/album/${provider.id}/${album.source.id}` })
                }
              />
            ))}
          </CardGrid>
        </ResultSection>
      )}
      {visible('playlists', playlistCount) && (
        <ResultSection
          title={t('search:results.playlists')}
          showAll={showAllFor('playlists', CARD_PREVIEW_COUNT)}
        >
          {playlistGrid}
        </ResultSection>
      )}
    </div>
  );
};

const AskAiBanner: FC<{ query: string }> = ({ query }) => {
  const { t } = useTranslation('discovery');
  const navigate = useNavigate();
  const { data: backend } = useAiBackend();

  if (!backend || !query) {
    return null;
  }

  return (
    <button
      type="button"
      data-testid="search-ask-ai"
      onClick={() => navigate({ to: '/discover', search: { ai: query } })}
      className="border-border bg-primary/10 hover:bg-primary/15 text-foreground mb-4 flex w-full cursor-pointer items-center gap-3 rounded-xl border-(length:--border-width) px-4 py-3 text-left text-sm transition-colors"
    >
      <Sparkles size={18} className="text-primary shrink-0" />
      <span className="min-w-0 flex-1 truncate">
        {t('ai.askAboutSearch', { query })}
      </span>
    </button>
  );
};

export const Search: FC = () => {
  const { t } = useTranslation(['search', 'common']);
  const { q } = useSearch({ from: '/search' });
  const index = usePlaylistStore((state) => state.index);
  const query = q.trim().toLowerCase();
  const localPlaylists = useMemo(
    () =>
      query
        ? new PlaylistIndexTree(index)
            .playlists()
            .filter((playlist) => playlist.name.toLowerCase().includes(query))
        : [],
    [index, query],
  );

  const provider = useActiveProvider('metadata') as
    MetadataProvider | undefined;

  const {
    data: results,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<SearchResults>({
    queryKey: ['metadata-search', provider?.id, q],
    queryFn: () =>
      metadataHost.search({
        query: q,
      }),
    enabled: Boolean(provider && q),
  });

  return (
    <ViewShell
      data-testid="search-view"
      title={t('search:title')}
      subtitle={`${t('search:query')}: "${q}"`}
    >
      <AskAiBanner query={q} />
      <SearchContent
        key={q}
        provider={provider}
        isLoading={isLoading}
        isError={isError}
        error={error}
        results={results}
        refetch={refetch}
        localPlaylists={localPlaylists}
      />
    </ViewShell>
  );
};
