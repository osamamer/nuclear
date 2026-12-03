import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';

import { SlideFrame } from './SlideFrame';
import type { WrappedSlideProps } from './types';

const numberFormat = new Intl.NumberFormat();
const MINUTE_MS = 60_000;

export const TimeSlide: FC<WrappedSlideProps> = ({
  data: { summary },
  periodLabel,
}) => {
  const { t } = useTranslation('history');
  const minutes = Math.max(1, Math.round(summary.msPlayed / MINUTE_MS));

  return (
    <SlideFrame tone="primary" title={t('wrapped.time.title')}>
      <div className="flex flex-1 flex-col justify-center">
        <div
          data-testid="wrapped-minutes"
          className="font-heading text-8xl leading-none font-extrabold tracking-tight break-all tabular-nums"
        >
          {numberFormat.format(minutes)}
        </div>
        <div className="mt-2 text-3xl font-bold">
          {t('wrapped.time.unit', { count: minutes })}
        </div>
      </div>
      <div className="flex flex-wrap justify-between gap-2 font-semibold">
        <span>
          {t('wrapped.plays', { count: summary.plays })} ·{' '}
          {t('wrapped.time.songs', { count: summary.tracks })}
        </span>
        <span>{periodLabel}</span>
      </div>
    </SlideFrame>
  );
};
