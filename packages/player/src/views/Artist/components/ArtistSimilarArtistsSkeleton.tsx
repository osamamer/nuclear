import range from 'lodash-es/range';
import { FC } from 'react';

import { Skeleton } from '@nuclearplayer/ui';

type ArtistSimilarArtistsSkeletonProps = Record<string, never>;

export const ArtistSimilarArtistsSkeleton: FC<
  ArtistSimilarArtistsSkeletonProps
> = () => (
  <div data-testid="similar-artists-skeleton" className="flex flex-col">
    <Skeleton className="mb-4 h-8 w-40" />
    <ul className="flex gap-6 overflow-hidden">
      {range(6).map((index) => (
        <li key={index} className="flex shrink-0 flex-col items-center gap-3">
          <Skeleton className="size-34 rounded-full" />
          <Skeleton className="h-4 w-24" />
        </li>
      ))}
    </ul>
  </div>
);
