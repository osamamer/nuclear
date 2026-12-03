import { ComponentProps, FC } from 'react';

import { cn } from '../../utils';
import { Skeleton } from '../Skeleton';

type DetailHeroSkeletonProps = ComponentProps<'div'> & {
  shape?: 'square' | 'round';
};

export const DetailHeroSkeleton: FC<DetailHeroSkeletonProps> = ({
  shape = 'square',
  className,
  ...props
}) => (
  <div className={cn('w-full shrink-0', className)} {...props}>
    <div className="flex flex-col gap-6 px-6 pt-10 pb-6 md:flex-row md:items-end">
      <Skeleton
        className={cn(
          'size-48 shrink-0 lg:size-60',
          shape === 'round' ? 'rounded-full' : 'rounded-md',
        )}
      />
      <div className="flex flex-1 flex-col gap-3">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-16 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
      </div>
    </div>
    <div className="flex items-center gap-3 px-6 pb-6">
      <Skeleton className="size-14 rounded-full" />
      <Skeleton className="size-10 rounded-full" />
      <Skeleton className="size-10 rounded-full" />
    </div>
  </div>
);
