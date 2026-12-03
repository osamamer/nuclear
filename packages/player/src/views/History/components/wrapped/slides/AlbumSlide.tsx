import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { InlineLink } from '@nuclearplayer/ui';

import { useSongNavigation } from '../../../../../hooks/useSongNavigation';
import { formatListeningDuration } from '../../../utils/format';
import { HeroRow } from './HeroRow';
import { RankedList } from './RankedList';
import { SlideFrame } from './SlideFrame';
import type { WrappedSlideProps } from './types';

export const AlbumSlide: FC<WrappedSlideProps> = ({ data }) => {
  const { t } = useTranslation('history');
  const { openArtist } = useSongNavigation();
  const [top, ...rest] = data.albums;

  return (
    <SlideFrame title={t('wrapped.album.title')} artworkUrl={top.artworkUrl}>
      <HeroRow
        artworkUrl={top.artworkUrl}
        name={top.title}
        detail={
          <InlineLink onClick={() => openArtist({ name: top.artist })}>
            {top.artist}
          </InlineLink>
        }
        stats={`${formatListeningDuration(top.msPlayed)} · ${t('wrapped.plays', { count: top.plays })}`}
      />
      <RankedList
        firstRank={2}
        items={rest.map((album) => ({
          id: `${album.artist} - ${album.title}`,
          name: (
            <>
              {album.title}
              <span className="font-normal opacity-70">
                {' · '}
                <InlineLink onClick={() => openArtist({ name: album.artist })}>
                  {album.artist}
                </InlineLink>
              </span>
            </>
          ),
          value: formatListeningDuration(album.msPlayed),
        }))}
      />
    </SlideFrame>
  );
};
