import { DateTime, Info } from 'luxon';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';

import { formatHour, formatListeningDuration } from '../../../utils/format';
import { listeningRhythm } from '../../../utils/listeningRhythm';
import { SlideFrame } from './SlideFrame';
import type { WrappedSlideProps } from './types';

export const RhythmSlide: FC<WrappedSlideProps> = ({
  data: { hourly, daily },
}) => {
  const { t } = useTranslation('history');
  const { peakHour, persona, weekdayIndex, biggestDay } = listeningRhythm(
    hourly,
    daily,
  );
  const peakValue = hourly[peakHour];

  return (
    <SlideFrame title={t('wrapped.rhythm.title')}>
      <div
        data-testid="wrapped-persona"
        className="font-heading text-5xl font-extrabold tracking-tight"
      >
        {t(`wrapped.rhythm.${persona}`)}
      </div>
      <div aria-hidden="true" className="flex h-32 items-end gap-1">
        {hourly.map((value, hour) => (
          <div
            key={hour}
            className={
              hour === peakHour
                ? 'bg-primary min-h-1 flex-1 rounded-t-sm'
                : 'bg-foreground/25 min-h-1 flex-1 rounded-t-sm'
            }
            style={{ height: `${(value / peakValue) * 100}%` }}
          />
        ))}
      </div>
      <div className="flex flex-col gap-1 text-lg">
        <p>{t('wrapped.rhythm.peak', { hour: formatHour(peakHour) })}</p>
        {biggestDay && (
          <>
            <p>
              {t('wrapped.rhythm.weekday', {
                weekday: Info.weekdays('long')[weekdayIndex],
              })}
            </p>
            <p>
              {t('wrapped.rhythm.biggestDay', {
                date: DateTime.fromISO(biggestDay.date).toLocaleString(
                  DateTime.DATE_FULL,
                ),
                duration: formatListeningDuration(biggestDay.value),
              })}
            </p>
          </>
        )}
      </div>
    </SlideFrame>
  );
};
