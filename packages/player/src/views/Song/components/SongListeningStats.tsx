import { useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import type { Track } from '@nuclearplayer/model';

import { commands } from '../../../services/tauri/bindings';
import { unwrapResult } from '../../../services/tauri/results';
import { formatListeningDuration } from '../../History/utils/format';

const formatDate = (millis: number) =>
  DateTime.fromMillis(millis).toLocaleString(DateTime.DATE_MED);

type StatProps = {
  value: string | number;
  label: string;
  isLarge?: boolean;
};

const Stat: FC<StatProps> = ({ value, label, isLarge = false }) => (
  <div className="flex flex-col">
    <span
      className={
        isLarge
          ? 'font-heading text-5xl leading-none font-extrabold tracking-tight'
          : 'text-lg leading-tight font-bold'
      }
    >
      {value}
    </span>
    <span className="text-card-foreground/60 mt-1 text-xs font-semibold tracking-wide uppercase">
      {label}
    </span>
  </div>
);

type SongListeningStatsProps = {
  track: Track;
};

export const SongListeningStats: FC<SongListeningStatsProps> = ({ track }) => {
  const { t } = useTranslation('song');
  const artists = track.artists.map((artist) => artist.name);
  const { data: stats } = useQuery({
    queryKey: ['history', 'trackStats', artists, track.title],
    queryFn: async () =>
      unwrapResult(await commands.historyTrackStats(artists, track.title)),
  });

  if (!stats) {
    return null;
  }

  return (
    <section
      data-testid="song-listening-stats"
      className="border-border surface-card shadow-shadow w-full shrink-0 self-start rounded-lg border-(length:--border-width) p-5 lg:w-88"
    >
      <h2 className="mb-4 text-lg font-bold">{t('yourListening')}</h2>
      {!stats.plays ? (
        <p className="text-card-foreground/60 text-sm">{t('neverPlayed')}</p>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex items-end gap-8">
            <Stat value={stats.plays} label={t('plays')} isLarge />
            <Stat
              value={formatListeningDuration(stats.msPlayed)}
              label={t('timeListened')}
            />
          </div>
          {(stats.firstPlayedAt || stats.lastPlayedAt) && (
            <div className="border-border/60 grid grid-cols-2 gap-4 border-t pt-4">
              {stats.firstPlayedAt && (
                <Stat
                  value={formatDate(stats.firstPlayedAt)}
                  label={t('firstPlayed')}
                />
              )}
              {stats.lastPlayedAt && (
                <Stat
                  value={formatDate(stats.lastPlayedAt)}
                  label={t('lastPlayed')}
                />
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
