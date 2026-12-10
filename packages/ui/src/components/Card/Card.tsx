import { CassetteTape } from 'lucide-react';
import { FC, ReactNode, useRef } from 'react';

import { cn } from '../../utils';
import { ImageReveal } from '../ImageReveal';
import { CardActions, CardLabels } from './CardActions';
import { CardSkeleton } from './CardSkeleton';

type CardProps = {
  src?: string;
  image?: ReactNode;
  title?: string;
  subtitle?: string;
  className?: string;
  onClick?: () => void;
  onPlay?: () => void;
  menuItems?: ReactNode;
  labels?: CardLabels;
  isLoading?: boolean;
  imageReveal?: boolean;
  menuOnContextClick?: boolean;
  actionsOnHover?: boolean;
};

const CardBase: FC<CardProps> = ({
  src,
  image,
  title,
  subtitle,
  className,
  onClick,
  onPlay,
  menuItems,
  labels,
  isLoading,
  imageReveal = true,
  menuOnContextClick = false,
  actionsOnHover = false,
}) => {
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <div
      data-testid="card-container"
      className={cn('group relative w-42', className)}
      onContextMenu={
        menuOnContextClick && menuItems && !isLoading
          ? (event) => {
              const menuButton = menuButtonRef.current;
              if (menuButton) {
                event.preventDefault();
                event.stopPropagation();
                if (menuButton.getAttribute('aria-expanded') !== 'true') {
                  menuButton.click();
                }
              }
            }
          : undefined
      }
    >
      <button
        type="button"
        data-testid="card"
        className="focus-visible:ring-primary group-hover:bg-foreground/6 flex w-full cursor-pointer flex-col items-stretch gap-2.5 rounded-xl p-2 text-left transition-colors duration-200 outline-none focus-visible:ring-2"
        onClick={onClick}
      >
        <div className="bg-muted relative aspect-square w-full overflow-hidden rounded-lg shadow-[0_6px_18px_-8px_rgb(0_0_0/0.55)] ring-1 ring-black/5 transition-[translate,box-shadow] duration-300 ease-out group-hover:-translate-y-1 group-hover:shadow-[0_16px_32px_-12px_rgb(0_0_0/0.6)] motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 dark:ring-white/8">
          <div className="absolute inset-0 transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100">
            {image ?? (
              <ImageReveal
                enabled={imageReveal}
                src={src}
                alt={title}
                className="absolute inset-0 flex items-center justify-center"
                imgClassName="h-full w-full object-cover"
                placeholder={
                  <CassetteTape
                    size={72}
                    absoluteStrokeWidth
                    className="opacity-20"
                  />
                }
              />
            )}
          </div>
          <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/45 via-black/0 to-black/0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        </div>

        {(title || subtitle) && (
          <div className="min-w-0 px-0.5">
            {title && (
              <div
                data-testid="card-title"
                className="text-foreground truncate text-sm leading-snug font-semibold"
              >
                {title}
              </div>
            )}
            {subtitle && (
              <div
                data-testid="card-subtitle"
                className="text-foreground/60 mt-0.5 truncate text-xs"
              >
                {subtitle}
              </div>
            )}
          </div>
        )}
      </button>

      {(onPlay || menuItems) && (
        <CardActions
          onPlay={onPlay}
          menuItems={menuItems}
          labels={labels}
          isLoading={isLoading}
          revealOnHover={actionsOnHover}
          menuButtonRef={menuOnContextClick ? menuButtonRef : undefined}
        />
      )}
    </div>
  );
};

export const Card = Object.assign(CardBase, { Skeleton: CardSkeleton });
