import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { InlineLink } from '@nuclearplayer/ui';

import { useSongNavigation } from '../../../../../hooks/useSongNavigation';
import { formatListeningDuration } from '../../../utils/format';
import { HeroRow } from './HeroRow';
import { RankedList } from './RankedList';
import { SlideFrame } from './SlideFrame';
import type { WrappedSlideProps } from './types';

export const ArtistSlide: FC<WrappedSlideProps> = ({ data }) => {
  const { t } = useTranslation('history');
  const { openArtist } = useSongNavigation();
  const [top, ...rest] = data.artists;

  return (
    <SlideFrame title={t('wrapped.artist.title')} artworkUrl={top.artworkUrl}>
      <HeroRow
        artworkUrl={top.artworkUrl}
        name={
          <InlineLink onClick={() => openArtist(top)}>{top.name}</InlineLink>
        }
        stats={`${formatListeningDuration(top.msPlayed)} · ${t('wrapped.plays', { count: top.plays })}`}
      />
      <RankedList
        firstRank={2}
        items={rest.map((artist) => ({
          id: artist.name,
          name: (
            <InlineLink onClick={() => openArtist(artist)}>
              {artist.name}
            </InlineLink>
          ),
          value: formatListeningDuration(artist.msPlayed),
        }))}
      />
    </SlideFrame>
  );
};
