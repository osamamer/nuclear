import { Disc3 } from 'lucide-react';
import { FC } from 'react';

import { pickArtwork, type Track } from '@nuclearplayer/model';
import { cn } from '@nuclearplayer/ui';

import type { DailyMix } from '../../../services/discover/dailyMixes';

export const mixCoverUrls = (tracks: Track[]) =>
  tracks
    .map((track) => pickArtwork(track.artwork, 'cover', 300)?.url)
    .filter((url): url is string => Boolean(url))
    .filter((url, index, urls) => urls.indexOf(url) === index)
    .slice(0, 4);

type MixCoverProps = {
  mix: DailyMix;
  number: number;
  className?: string;
};

export const MixCover: FC<MixCoverProps> = ({ mix, number, className }) => {
  const urls = mixCoverUrls(mix.tracks);

  return (
    <div
      aria-hidden="true"
      className={cn(
        'border-border bg-muted relative aspect-square overflow-hidden rounded-lg border-(length:--border-width)',
        className,
      )}
    >
      {urls.length >= 4 ? (
        <div className="grid size-full grid-cols-2 grid-rows-2">
          {urls.map((url) => (
            <img
              key={url}
              src={url}
              alt=""
              loading="lazy"
              className="size-full object-cover"
            />
          ))}
        </div>
      ) : urls.length > 0 ? (
        <img
          src={urls[0]}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <span className="flex size-full items-center justify-center">
          <Disc3 size={48} className="text-foreground/30" />
        </span>
      )}
      <div className="from-background/90 via-background/20 absolute inset-0 bg-linear-to-t to-transparent" />
      <span className="font-heading absolute bottom-2 left-3 text-6xl leading-none font-extrabold tracking-tighter">
        {String(number).padStart(2, '0')}
      </span>
    </div>
  );
};
