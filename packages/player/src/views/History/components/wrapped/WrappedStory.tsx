import { ChevronLeft, ChevronRight } from 'lucide-react';
import { FC, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { Button, cn } from '@nuclearplayer/ui';

import type { WrappedData } from '../../hooks/queries/useWrapped';
import { AlbumSlide } from './slides/AlbumSlide';
import { ArtistSlide } from './slides/ArtistSlide';
import { DiscoverySlide } from './slides/DiscoverySlide';
import { RhythmSlide } from './slides/RhythmSlide';
import { SongSlide } from './slides/SongSlide';
import { SummarySlide } from './slides/SummarySlide';
import { TimeSlide } from './slides/TimeSlide';

type WrappedStoryProps = {
  data: WrappedData;
  periodLabel: string;
};

export const WrappedStory: FC<WrappedStoryProps> = ({ data, periodLabel }) => {
  const { t } = useTranslation('history');
  const [current, setCurrent] = useState(0);
  const slides = [
    { id: 'time', Slide: TimeSlide, isShown: true },
    { id: 'artist', Slide: ArtistSlide, isShown: data.artists.length > 0 },
    { id: 'song', Slide: SongSlide, isShown: data.tracks.length > 0 },
    { id: 'album', Slide: AlbumSlide, isShown: data.albums.length > 0 },
    { id: 'rhythm', Slide: RhythmSlide, isShown: true },
    {
      id: 'discovery',
      Slide: DiscoverySlide,
      isShown: data.artists.length > 0,
    },
    { id: 'summary', Slide: SummarySlide, isShown: true },
  ].filter((slide) => slide.isShown);
  const { id, Slide } = slides[current];

  return (
    <section
      data-testid="wrapped-story"
      className="mx-auto flex w-full max-w-3xl flex-col gap-3"
    >
      <div className="flex items-center gap-1.5">
        <Button
          size="icon-sm"
          variant="text"
          aria-label={t('wrapped.previous')}
          disabled={current === 0}
          onClick={() => setCurrent(current - 1)}
        >
          <ChevronLeft size={18} />
        </Button>
        {slides.map((slide, index) => (
          <button
            key={slide.id}
            type="button"
            aria-label={t('wrapped.slide', { number: index + 1 })}
            aria-current={index === current ? 'step' : undefined}
            onClick={() => setCurrent(index)}
            className="group flex-1 cursor-pointer py-2"
          >
            <span
              className={cn(
                'block h-1.5 rounded-full transition-colors',
                index <= current
                  ? 'bg-primary'
                  : 'bg-foreground/15 group-hover:bg-foreground/30',
              )}
            />
          </button>
        ))}
        <Button
          size="icon-sm"
          variant="text"
          aria-label={t('wrapped.next')}
          disabled={current === slides.length - 1}
          onClick={() => setCurrent(current + 1)}
        >
          <ChevronRight size={18} />
        </Button>
      </div>
      <div
        key={id}
        data-testid={`wrapped-slide-${id}`}
        className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-right-4 motion-safe:duration-400"
      >
        <Slide data={data} periodLabel={periodLabel} />
      </div>
    </section>
  );
};
