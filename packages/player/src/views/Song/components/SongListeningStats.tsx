import { useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import type { Track } from '@nuclearplayer/model';
import { StatChip } from '@nuclearplayer/ui';

import { commands } from '../../../services/tauri/bindings';
import { unwrapResult } from '../../../services/tauri/results';
import { formatListeningDuration } from '../../History/utils/format';

const formatDate = (millis: number) =>
  DateTime.fromMillis(millis).toLocaleString(DateTime.DATE_MED);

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
    <section data-testid="song-listening-stats">
      <h2 className="mb-2 text-lg font-semibold">{t('yourListening')}</h2>
      {!stats.plays ? (
        <p className="text-foreground/60 text-sm">{t('neverPlayed')}</p>
      ) : (
        <div className="flex flex-wrap gap-3">
          <StatChip value={stats.plays} label={t('plays')} />
          <StatChip
            value={formatListeningDuration(stats.msPlayed)}
            label={t('timeListened')}
          />
          {stats.firstPlayedAt && (
            <StatChip
              value={formatDate(stats.firstPlayedAt)}
              label={t('firstPlayed')}
            />
          )}
          {stats.lastPlayedAt && (
            <StatChip
              value={formatDate(stats.lastPlayedAt)}
              label={t('lastPlayed')}
            />
          )}
        </div>
      )}
    </section>
  );
};
