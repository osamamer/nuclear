import { FC } from 'react';

import { cn } from '../../utils';
import { Skeleton } from '../Skeleton';

type CardSkeletonProps = {
  className?: string;
};

export const CardSkeleton: FC<CardSkeletonProps> = ({ className }) => (
  <div
    data-testid="card-skeleton"
    className={cn('flex w-42 flex-col items-stretch gap-2.5 p-2', className)}
  >
    <Skeleton className="aspect-square w-full rounded-lg border-0" />

    <div className="flex min-w-0 flex-col px-0.5">
      <div className="flex h-5 items-center">
        <Skeleton className="h-3.5 w-3/4" />
      </div>
      <div className="flex h-4 items-center">
        <Skeleton className="h-2.5 w-1/2" />
      </div>
    </div>
  </div>
);
