import { Disc3, Play, RefreshCw } from 'lucide-react';
import { FC, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork, type Track } from '@nuclearplayer/model';
import { Button, cn, Skeleton } from '@nuclearplayer/ui';

import { ConnectedTrackTable } from '../../../components/ConnectedTrackTable';
import { DetailActions } from '../../../components/DetailActions';
import type { DailyMix } from '../../../services/discover/dailyMixes';
import { MIX_COUNT } from '../../../services/discover/dailyMixes';
import { playbackManager } from '../../../services/playback';
import { useDailyMixes } from '../hooks/useDailyMixes';

const GRID_CLASS = 'grid grid-cols-2 gap-4 md:grid-cols-4';
const TABLE_DISPLAY = {
  displayThumbnail: true,
  displayArtist: true,
  displayQueueControls: true,
};
const TABLE_FEATURES = { header: false, filterable: false };

const coverUrls = (tracks: Track[]) =>
  tracks
    .map((track) => pickArtwork(track.artwork, 'cover', 300)?.url)
    .filter((url): url is string => Boolean(url))
    .filter((url, index, urls) => urls.indexOf(url) === index)
    .slice(0, 4);

const MixCover: FC<{ mix: DailyMix; number: number }> = ({ mix, number }) => {
  const urls = coverUrls(mix.tracks);

  return (
    <div
      aria-hidden="true"
      className="border-border bg-muted relative aspect-square overflow-hidden rounded-lg border-(length:--border-width)"
    >
      {urls.length >= 4 ? (
        <div className="grid size-full grid-cols-2 grid-rows-2">
          {urls.map((url) => (
            <img
              key={url}
              src={url}
              alt=""
              loading="lazy"
              className="size-full object-cover"
            />
          ))}
        </div>
      ) : urls.length > 0 ? (
        <img
          src={urls[0]}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <span className="flex size-full items-center justify-center">
          <Disc3 size={48} className="text-foreground/30" />
        </span>
      )}
      <div className="from-background/90 via-background/20 absolute inset-0 bg-linear-to-t to-transparent" />
      <span className="font-heading absolute bottom-2 left-3 text-6xl leading-none font-extrabold tracking-tighter">
        {String(number).padStart(2, '0')}
      </span>
    </div>
  );
};

type MixCardProps = {
  mix: DailyMix;
  number: number;
  isOpen: boolean;
  onOpen: () => void;
};

const MixCard: FC<MixCardProps> = ({ mix, number, isOpen, onOpen }) => {
  const { t } = useTranslation('dashboard');
  const name = t('dailyMixes.name', { number });

  return (
    <div className="group relative min-w-0">
      <button
        type="button"
        data-testid="daily-mix-card"
        aria-expanded={isOpen}
        className={cn(
          'flex w-full cursor-pointer flex-col gap-2 rounded-xl p-2 text-left transition-colors',
          isOpen ? 'bg-muted' : 'hover:bg-muted/60',
        )}
        onClick={onOpen}
      >
        <MixCover mix={mix} number={number} />
        <span data-testid="daily-mix-name" className="truncate font-semibold">
          {name}
        </span>
        <span
          data-testid="daily-mix-subtitle"
          className="text-foreground/60 line-clamp-2 text-xs"
        >
          {t('dailyMixes.artists', { artists: mix.artists.join(', ') })}
        </span>
      </button>
      <div className="pointer-events-none absolute inset-x-2 top-2 flex aspect-square items-end justify-end p-3">
        <button
          type="button"
          aria-label={t('dailyMixes.play', { name })}
          className="surface-primary pointer-events-auto flex size-11 translate-y-2 cursor-pointer items-center justify-center rounded-full opacity-0 shadow-lg transition-all group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100"
          onClick={() => playbackManager.playTracks(mix.tracks)}
        >
          <Play size={18} fill="currentColor" />
        </button>
      </div>
    </div>
  );
};

const OpenMix: FC<{ mix: DailyMix; number: number }> = ({ mix, number }) => {
  const { t } = useTranslation('dashboard');

  return (
    <div
      data-testid="daily-mix-tracks"
      className="border-border surface-card mt-4 rounded-xl border-(length:--border-width) p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold">
            {t('dailyMixes.name', { number })}
          </h3>
          <p className="text-card-foreground/60 text-xs">
            {t('dailyMixes.makeup', {
              own: mix.tracks.length - mix.newCount,
              fresh: mix.newCount,
            })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <DetailActions tracks={mix.tracks} />
        </div>
      </div>
      <ConnectedTrackTable
        tracks={mix.tracks}
        features={TABLE_FEATURES}
        display={TABLE_DISPLAY}
      />
    </div>
  );
};

export const DailyMixesSection: FC = () => {
  const { t } = useTranslation('dashboard');
  const { data: mixes, isPending, isFetching, refetch } = useDailyMixes();
  const [openId, setOpenId] = useState<string | null>(null);
  const openIndex = (mixes ?? []).findIndex((mix) => mix.id === openId);

  if (!isPending && (mixes ?? []).length === 0) {
    return null;
  }

  return (
    <section data-testid="dashboard-daily-mixes" className="mb-10 w-full">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-primary mb-2 text-xs font-bold tracking-[0.2em] uppercase">
            {t('dailyMixes.label')}
          </p>
          <h2 className="text-foreground text-2xl font-bold tracking-tight sm:text-3xl">
            {t('dailyMixes.title')}
          </h2>
          <p className="text-foreground/55 mt-1 max-w-2xl text-sm">
            {t('dailyMixes.subtitle')}
          </p>
        </div>
        <Button
          size="sm"
          variant="text"
          data-testid="daily-mixes-refresh"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          <RefreshCw
            size={15}
            className={isFetching ? 'mr-1.5 animate-spin' : 'mr-1.5'}
          />
          {t('dailyMixes.refresh')}
        </Button>
      </div>
      {isPending ? (
        <div data-testid="daily-mixes-skeleton" className={GRID_CLASS}>
          {Array.from({ length: MIX_COUNT }, (_, index) => (
            <Skeleton key={index} className="aspect-square rounded-lg" />
          ))}
        </div>
      ) : (
        <div className={GRID_CLASS}>
          {(mixes ?? []).map((mix, index) => (
            <MixCard
              key={mix.id}
              mix={mix}
              number={index + 1}
              isOpen={mix.id === openId}
              onOpen={() =>
                setOpenId((current) => (current === mix.id ? null : mix.id))
              }
            />
          ))}
        </div>
      )}
      {mixes && openIndex !== -1 && (
        <OpenMix mix={mixes[openIndex]} number={openIndex + 1} />
      )}
    </section>
  );
};
