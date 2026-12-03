import { cva, VariantProps } from 'class-variance-authority';
import { ComponentProps, FC, ReactNode } from 'react';

import { cn } from '../../utils';
import { DetailHeroSkeleton } from './DetailHeroSkeleton';

const artworkVariants = cva(
  'border-border bg-muted flex size-48 shrink-0 items-center justify-center overflow-hidden border-(length:--border-width) shadow-2xl lg:size-60',
  {
    variants: {
      shape: {
        square: 'rounded-md',
        round: 'rounded-full',
      },
    },
    defaultVariants: {
      shape: 'square',
    },
  },
);

type DetailHeroProps = Omit<ComponentProps<'header'>, 'title'> &
  VariantProps<typeof artworkVariants> & {
    title: string;
    eyebrow?: ReactNode;
    meta?: ReactNode;
    actions?: ReactNode;
    artworkUrl?: string;
    artworkAlt?: string;
    backdropUrl?: string;
    placeholder?: ReactNode;
  };

const DetailHeroBase: FC<DetailHeroProps> = ({
  title,
  eyebrow,
  meta,
  actions,
  artworkUrl,
  artworkAlt = title,
  backdropUrl = artworkUrl,
  placeholder,
  shape,
  className,
  ...props
}) => (
  <header
    className={cn('relative isolate w-full shrink-0', className)}
    {...props}
  >
    {backdropUrl && (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden mask-b-from-30% mask-b-to-100%"
      >
        <img
          src={backdropUrl}
          alt=""
          className="size-full scale-125 object-cover opacity-45 blur-3xl saturate-150"
        />
      </div>
    )}
    <div className="flex flex-col gap-6 px-6 pt-10 pb-6 md:flex-row md:items-end">
      <div className={artworkVariants({ shape })}>
        {artworkUrl ? (
          <img
            src={artworkUrl}
            alt={artworkAlt}
            className="size-full object-cover select-none"
          />
        ) : (
          placeholder
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {eyebrow && (
          <div className="text-foreground/80 text-sm font-semibold">
            {eyebrow}
          </div>
        )}
        <h1
          dir="auto"
          className="font-heading line-clamp-3 pb-1 text-5xl leading-none font-extrabold tracking-tight text-balance break-words lg:text-7xl"
        >
          {title}
        </h1>
        {meta}
      </div>
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-3 px-6 pb-6">
        {actions}
      </div>
    )}
  </header>
);

export const DetailHero = Object.assign(DetailHeroBase, {
  Skeleton: DetailHeroSkeleton,
});
