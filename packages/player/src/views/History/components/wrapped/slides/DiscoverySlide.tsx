import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';

import { SlideFrame } from './SlideFrame';
import type { WrappedSlideProps } from './types';

const numberFormat = new Intl.NumberFormat();

export const DiscoverySlide: FC<WrappedSlideProps> = ({
  data: { summary },
}) => {
  const { t } = useTranslation('history');

  return (
    <SlideFrame tone="primary" title={t('wrapped.discovery.title')}>
      <div className="flex flex-1 flex-col justify-center">
        <div className="font-heading text-8xl leading-none font-extrabold tracking-tight tabular-nums">
          {numberFormat.format(summary.artists)}
        </div>
        <div className="mt-2 text-3xl font-bold">
          {t('wrapped.discovery.artists', { count: summary.artists })}
        </div>
      </div>
      <p data-testid="wrapped-new-artists" className="text-lg font-semibold">
        {t('wrapped.discovery.new', { count: summary.newArtists })}
      </p>
    </SlideFrame>
  );
};
