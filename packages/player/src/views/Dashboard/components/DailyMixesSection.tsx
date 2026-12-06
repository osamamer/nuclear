import { useNavigate } from '@tanstack/react-router';
import { Play, RefreshCw } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { Button, Skeleton } from '@nuclearplayer/ui';

import type { DailyMix } from '../../../services/discover/dailyMixes';
import { MIX_COUNT } from '../../../services/discover/dailyMixes';
import { playbackManager } from '../../../services/playback';
import { useDailyMixes } from '../hooks/useDailyMixes';
import { MixCover } from './MixCover';

const GRID_CLASS = 'grid grid-cols-2 gap-4 md:grid-cols-4';

type MixCardProps = {
  mix: DailyMix;
  number: number;
  onOpen: () => void;
};

const MixCard: FC<MixCardProps> = ({ mix, number, onOpen }) => {
  const { t } = useTranslation('dashboard');
  const name = t('dailyMixes.name', { number });

  return (
    <div className="group relative min-w-0">
      <button
        type="button"
        data-testid="daily-mix-card"
        className="hover:bg-muted/60 flex w-full cursor-pointer flex-col gap-2 rounded-xl p-2 text-left transition-colors"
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

export const DailyMixesSection: FC = () => {
  const { t } = useTranslation('dashboard');
  const { data: mixes, isPending, isFetching, refetch } = useDailyMixes();
  const navigate = useNavigate();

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
              onOpen={() =>
                navigate({ to: '/mix/$mixId', params: { mixId: mix.id } })
              }
            />
          ))}
        </div>
      )}
    </section>
  );
};
