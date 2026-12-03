import { Music, Plus } from 'lucide-react';
import { FC } from 'react';

import { cn } from '../../utils';
import { Button } from '../Button';
import { FavoriteButton } from '../FavoriteButton';
import { ArtistLinks, InlineLink } from '../InlineLink';
import type { HistoryRowProps } from './types';

export const HistoryRow: FC<HistoryRowProps> = ({
  title,
  artists,
  time,
  artworkUrl,
  isFavorite = false,
  onToggleFavorite,
  onAddToQueue,
  onPlayNow,
  onTitleClick,
  onArtistClick,
  labels,
  classes,
  className,
  ...props
}) => (
  <div
    data-testid="history-row"
    className={cn(
      'border-border bg-muted group grid grid-cols-[auto_auto_1fr_1fr_auto] items-center border-b-(length:--border-width) select-none last:border-b-0',
      { 'hover:bg-primary/10 cursor-pointer': onPlayNow },
      classes?.root,
      className,
    )}
    onClick={onPlayNow}
    {...props}
  >
    <div className="flex w-10 justify-center">
      {onToggleFavorite && (
        <FavoriteButton
          data-testid="history-row-favorite"
          size="sm"
          isFavorite={isFavorite}
          onToggle={onToggleFavorite}
          ariaLabelAdd={labels.favorite}
          ariaLabelRemove={labels.unfavorite}
        />
      )}
    </div>

    <div
      data-testid="history-row-thumbnail"
      className={cn(
        'flex h-10 w-10 min-w-10 items-center justify-center overflow-hidden',
        classes?.thumbnail,
      )}
    >
      {artworkUrl ? (
        <img
          src={artworkUrl}
          alt={title}
          className="h-full w-full object-cover"
        />
      ) : (
        <Music
          size={20}
          absoluteStrokeWidth
          className="text-foreground opacity-20"
        />
      )}
    </div>

    <div
      data-testid="history-row-artist"
      className={cn('truncate px-2', classes?.artist)}
    >
      <ArtistLinks artists={artists} onArtistClick={onArtistClick} />
    </div>

    <div className="truncate px-2">
      <div className="flex items-center justify-between gap-2">
        <InlineLink
          data-testid="history-row-title"
          className={cn('min-w-0 truncate', classes?.title)}
          onClick={onTitleClick}
        >
          {title}
        </InlineLink>
        {onAddToQueue && (
          <Button
            data-testid="history-row-add-to-queue"
            size="icon-sm"
            variant="text"
            className="opacity-0 transition-none group-hover:opacity-100"
            aria-label={labels.addToQueue}
            onClick={(e) => {
              e.stopPropagation();
              onAddToQueue();
            }}
          >
            <Plus size={16} />
          </Button>
        )}
      </div>
    </div>

    <div
      data-testid="history-row-played-at"
      className={cn('w-24 px-2 whitespace-nowrap tabular-nums', classes?.time)}
    >
      {time}
    </div>
  </div>
);
