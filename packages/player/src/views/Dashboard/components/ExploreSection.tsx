import { Disc3, ListEnd, Play, RefreshCw } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork, type Track } from '@nuclearplayer/model';
import {
  ArtistLinks,
  Button,
  InlineLink,
  openNearestTrackContextMenu,
  Skeleton,
} from '@nuclearplayer/ui';

import { ConnectedTrackContextMenu } from '../../../components/ConnectedTrackContextMenu';
import { useQueueActions } from '../../../hooks/useQueueActions';
import { useSongNavigation } from '../../../hooks/useSongNavigation';
import type { DiscoverPick } from '../../../services/discover/discoverEngine';
import { EXPLORE_PICKS } from '../../../services/discover/explore';
import { playbackManager } from '../../../services/playback';
import {
  artistPreferenceId,
  trackPreferenceId,
  useAccountStore,
} from '../../../stores/accountStore';
import { useExplore } from '../hooks/useExplore';

const GRID_CLASS =
  'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6';

type ExploreCardProps = {
  pick: DiscoverPick;
  onPlay: () => void;
};

const ExploreCard: FC<ExploreCardProps> = ({ pick, onPlay }) => {
  const { t } = useTranslation('dashboard');
  const { t: tDiscovery } = useTranslation('discovery');
  const { openSong, openArtist } = useSongNavigation();
  const { track, because } = pick;
  const artwork = pickArtwork(track.artwork, 'cover', 300)?.url;

  return (
    <div
      data-testid="explore-card"
      className="group flex min-w-0 flex-col gap-1"
      onContextMenu={openNearestTrackContextMenu}
    >
      <div className="bg-muted relative mb-1 aspect-square overflow-hidden rounded-lg">
        {artwork ? (
          <img
            src={artwork}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <span className="flex size-full items-center justify-center">
            <Disc3 size={48} className="text-foreground/30" />
          </span>
        )}
        <button
          type="button"
          aria-label={tDiscovery('page.playTrack', { title: track.title })}
          className="absolute inset-0 flex cursor-pointer items-end justify-end p-3"
          onClick={onPlay}
        >
          <span className="surface-primary flex size-11 translate-y-2 items-center justify-center rounded-full opacity-0 shadow-lg transition-all group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100">
            <Play size={18} fill="currentColor" />
          </span>
        </button>
      </div>
      <ConnectedTrackContextMenu track={track} contextOnly>
        <div className="truncate text-sm font-semibold">
          <InlineLink
            data-testid="explore-card-title"
            onClick={() => openSong(track)}
          >
            {track.title}
          </InlineLink>
        </div>
      </ConnectedTrackContextMenu>
      <ArtistLinks
        className="text-foreground/60 truncate text-xs"
        artists={track.artists}
        onArtistClick={openArtist}
      />
      {because.length > 0 && (
        <span
          data-testid="explore-card-reason"
          className="text-foreground/45 line-clamp-2 text-xs"
        >
          {t('explore-because', { artists: because.slice(0, 2).join(' & ') })}
        </span>
      )}
    </div>
  );
};

const useIsWanted = () => {
  const preferences = useAccountStore((state) => state.preferences);
  return (track: Track) =>
    track.artists.every(
      ({ name }) =>
        !preferences[trackPreferenceId(name, track.title)] &&
        preferences[artistPreferenceId(name)]?.preference !== 'never',
    );
};

export const ExploreSection: FC = () => {
  const { t } = useTranslation('dashboard');
  const { t: tDiscovery } = useTranslation('discovery');
  const queueActions = useQueueActions();
  const isWanted = useIsWanted();
  const { data, isPending, isFetching, isError, refetch } = useExplore();
  const picks = (data?.picks ?? []).filter(({ track }) => isWanted(track));
  const tracks = picks.map(({ track }) => track);
  const messageKey = isError
    ? 'explore-error'
    : data?.status === 'noTaste'
      ? 'explore-no-taste'
      : data?.status === 'noSource'
        ? 'explore-no-source'
        : 'explore-empty';

  return (
    <section data-testid="dashboard-explore" className="mb-10 w-full">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-primary mb-2 text-xs font-bold tracking-[0.2em] uppercase">
            {t('discover-label')}
          </p>
          <h2 className="text-foreground text-2xl font-bold tracking-tight sm:text-3xl">
            {t('discover-title')}
          </h2>
          <p className="text-foreground/55 mt-1 max-w-2xl text-sm">
            {t('explore-subtitle')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            size="sm"
            variant="text"
            data-testid="explore-refresh"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            <RefreshCw
              size={15}
              className={isFetching ? 'mr-1.5 animate-spin' : 'mr-1.5'}
            />
            {t('explore-refresh')}
          </Button>
          {tracks.length > 0 && (
            <>
              <Button
                size="sm"
                variant="text"
                onClick={() => queueActions.addToQueue(tracks)}
              >
                <ListEnd size={15} className="mr-1.5" />
                {tDiscovery('page.queueAll')}
              </Button>
              <Button
                size="sm"
                data-testid="explore-play-all"
                onClick={() => playbackManager.playTracks(tracks)}
              >
                <Play size={14} className="mr-1.5" />
                {tDiscovery('page.playAll')}
              </Button>
            </>
          )}
        </div>
      </div>
      {isPending && (
        <div data-testid="explore-skeleton" className={GRID_CLASS}>
          {Array.from({ length: EXPLORE_PICKS }, (_, index) => (
            <Skeleton key={index} className="aspect-square rounded-lg" />
          ))}
        </div>
      )}
      {!isPending && picks.length === 0 && (
        <p className="text-foreground/60 text-sm">{t(messageKey)}</p>
      )}
      {picks.length > 0 && (
        <div className={GRID_CLASS}>
          {picks.map((pick, index) => (
            <ExploreCard
              key={`${pick.track.source.provider}/${pick.track.source.id}`}
              pick={pick}
              onPlay={() =>
                playbackManager.playTracks(tracks, undefined, index)
              }
            />
          ))}
        </div>
      )}
    </section>
  );
};
