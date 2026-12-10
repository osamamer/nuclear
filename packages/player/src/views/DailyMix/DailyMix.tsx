import { useParams } from '@tanstack/react-router';
import { Disc3 } from 'lucide-react';
import { FC, useMemo } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { EmptyState, formatTimeMillis } from '@nuclearplayer/ui';

import { ConnectedTrackTable } from '../../components/ConnectedTrackTable';
import { DetailActions } from '../../components/DetailActions';
import { useCurrentQueueItem } from '../../hooks/useCurrentQueueItem';
import { playbackManager } from '../../services/playback';
import { useDailyMixesStore } from '../../stores/dailyMixesStore';
import { MixCover, mixCoverUrls } from '../Dashboard/components/MixCover';

const TABLE_FEATURES = { header: true, filterable: false };

export const DailyMix: FC = () => {
  const { t } = useTranslation('dashboard');
  const { t: tPlaylists } = useTranslation('playlists');
  const { mixId } = useParams({ from: '/mix/$mixId' });
  const mixes = useDailyMixesStore((state) => state.cached?.mixes);
  const index = (mixes ?? []).findIndex((mix) => mix.id === mixId);
  const mix = mixes?.[index];
  const currentTrack = useCurrentQueueItem()?.track;
  const tracks = useMemo(() => mix?.tracks ?? [], [mix]);
  const tableDisplay = useMemo(
    () => ({
      displayThumbnail: true,
      displayArtist: true,
      displayDuration: tracks.some((track) => track.durationMs != null),
      displayQueueControls: true,
    }),
    [tracks],
  );

  if (!mix) {
    return (
      <EmptyState
        data-testid="daily-mix-missing"
        icon={<Disc3 size={48} />}
        title={t('dailyMixes.missing')}
        description={t('dailyMixes.missingDescription')}
        className="h-full"
      />
    );
  }

  const number = index + 1;
  const backdrop = mixCoverUrls(tracks)[0];
  const totalDurationMs = tracks.reduce(
    (total, track) => total + (track.durationMs ?? 0),
    0,
  );

  const header = (
    <section className="border-foreground/10 bg-card @container relative isolate mb-4 flex flex-col overflow-hidden rounded-2xl border">
      <div
        aria-hidden="true"
        className="from-primary/30 via-card to-background pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-radial-[at_80%_0%]"
      >
        {backdrop && (
          <img
            src={backdrop}
            alt=""
            decoding="async"
            className="absolute inset-0 size-full scale-110 object-cover opacity-65 blur-3xl"
          />
        )}
        <div className="from-background via-background/65 pointer-events-none absolute inset-0 bg-linear-to-t to-transparent" />
      </div>
      <div className="flex min-w-0 items-end gap-4 px-4 pt-6 pb-4 @md:gap-6 @md:px-6 @md:pt-8 @md:pb-5">
        <MixCover
          mix={mix}
          number={number}
          className="w-[clamp(4.75rem,18cqw,10rem)] shrink-0 rounded-xl shadow-lg shadow-black/25"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-primary text-xs font-bold tracking-[0.2em] uppercase">
            {t('dailyMixes.label')}
          </p>
          <h1
            data-testid="daily-mix-title"
            className="font-heading text-[clamp(1.5rem,6cqw,3.75rem)] leading-none font-extrabold tracking-tight"
          >
            {t('dailyMixes.name', { number })}
          </h1>
          <p className="text-foreground/75 line-clamp-2 text-sm @md:text-base">
            {t('dailyMixes.artists', { artists: mix.artists.join(', ') })}
          </p>
          <div className="text-foreground/60 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm tabular-nums">
            <span>{tPlaylists('trackCount', { count: tracks.length })}</span>
            {totalDurationMs > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatTimeMillis(totalDurationMs)}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {t('dailyMixes.makeup', {
                own: tracks.length - mix.newCount,
                fresh: mix.newCount,
              })}
            </span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4 pb-4 @md:px-6 @md:pb-5">
        <DetailActions tracks={tracks} />
      </div>
    </section>
  );

  return (
    <div
      data-testid="daily-mix-view"
      className="surface-background flex h-full min-h-0 flex-col px-6 pt-4 pb-6"
    >
      <div className="min-h-0 flex-1">
        <ConnectedTrackTable
          key={mix.id}
          tracks={tracks}
          onPlayTrack={(_, trackIndex) =>
            playbackManager.playCollection(tracks, trackIndex)
          }
          scrollHeader={header}
          activeTrackKey={
            currentTrack
              ? `${currentTrack.source.provider}/${currentTrack.source.id}`
              : undefined
          }
          features={TABLE_FEATURES}
          display={tableDisplay}
        />
      </div>
    </div>
  );
};
