import { cva, VariantProps } from 'class-variance-authority';
import { ComponentProps, FC, ReactNode, useState } from 'react';

import { cn } from '../../utils';
import { ImageViewer, ImageViewerLabels } from '../ImageViewer';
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
    fullArtworkUrl?: string;
    artworkAlt?: string;
    imageViewerLabels?: ImageViewerLabels & { open: string };
    backdropUrl?: string;
    placeholder?: ReactNode;
  };

const DetailHeroBase: FC<DetailHeroProps> = ({
  title,
  eyebrow,
  meta,
  actions,
  artworkUrl,
  fullArtworkUrl = artworkUrl,
  artworkAlt = title,
  imageViewerLabels,
  backdropUrl = artworkUrl,
  placeholder,
  shape,
  className,
  ...props
}) => {
  const [isViewerOpen, setViewerOpen] = useState(false);
  const canView = Boolean(artworkUrl && imageViewerLabels);
  return (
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
          {artworkUrl && canView ? (
            <button
              type="button"
              data-testid="detail-hero-artwork-button"
              aria-label={imageViewerLabels?.open}
              onClick={() => setViewerOpen(true)}
              className="group/artwork relative size-full cursor-zoom-in"
            >
              <img
                src={artworkUrl}
                alt={artworkAlt}
                className="size-full object-cover transition-[filter] duration-200 select-none group-hover/artwork:brightness-110"
              />
            </button>
          ) : artworkUrl ? (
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
      {canView && fullArtworkUrl && imageViewerLabels && (
        <ImageViewer
          isOpen={isViewerOpen}
          onClose={() => setViewerOpen(false)}
          src={fullArtworkUrl}
          alt={artworkAlt}
          labels={imageViewerLabels}
        />
      )}
    </header>
  );
};

export const DetailHero = Object.assign(DetailHeroBase, {
  Skeleton: DetailHeroSkeleton,
});
