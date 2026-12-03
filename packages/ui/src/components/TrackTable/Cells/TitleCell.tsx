import { CellContext } from '@tanstack/react-table';
import { DiscIcon, EllipsisVertical, Plus } from 'lucide-react';
import { FC, forwardRef } from 'react';

import { pickArtwork, Track } from '@nuclearplayer/model';

import { cn } from '../../../utils';
import { Button } from '../../Button';
import { ArtistLinks, InlineLink } from '../../InlineLink';
import { MovingEqualizer } from '../../MovingEqualizer';
import { useTrackTableContext } from '../TrackTableContext';
import { ContextMenuWrapperProps } from '../types';

type TitleCellMeta = {
  displayQueueControls?: boolean;
  displayThumbnail?: boolean;
  displayArtist?: boolean;
  activeTrackKey?: string;
  isActiveTrackPaused?: boolean;
  onAddToQueue?: (track: Track) => void;
  ContextMenuWrapper?: FC<ContextMenuWrapperProps>;
};

type AddToQueueButtonProps = {
  label: string;
  onClick: () => void;
};

const AddToQueueButton: FC<AddToQueueButtonProps> = ({ label, onClick }) => (
  <Button
    data-testid="add-to-queue-button"
    size="icon-sm"
    variant="text"
    className="opacity-0 transition-none group-hover:opacity-100"
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    aria-label={label}
  >
    <Plus size={16} />
  </Button>
);

type ContextMenuButtonProps = {
  label: string;
};

const ContextMenuButton = forwardRef<HTMLElement, ContextMenuButtonProps>(
  function ContextMenuButton({ label, ...props }, ref) {
    return (
      <Button
        {...props}
        ref={ref}
        data-testid="track-context-menu-button"
        size="icon-sm"
        variant="text"
        className="opacity-0 transition-none group-hover:opacity-100 focus-visible:opacity-100"
        aria-label={label}
      >
        <EllipsisVertical size={16} />
      </Button>
    );
  },
);

export const TitleCell = <T extends Track>({
  getValue,
  row,
  table,
}: CellContext<T, string | number | undefined>) => {
  const meta = table.options.meta as TitleCellMeta | undefined;
  const { actions, labels } = useTrackTableContext<T>();
  const showControls = meta?.displayQueueControls;
  const ContextMenuWrapper = meta?.ContextMenuWrapper;
  const track = row.original;
  const trackKey = `${track.source.provider}/${track.source.id}`;
  const isActiveTrack = meta?.activeTrackKey === trackKey;
  const artwork = meta?.displayThumbnail
    ? pickArtwork(track.artwork, 'thumbnail', 64)
    : undefined;
  const hasAddToQueue = Boolean(meta?.onAddToQueue);
  const hasContextMenu = Boolean(ContextMenuWrapper);
  const hasActions = hasAddToQueue || hasContextMenu;

  return (
    <td className="min-w-0 px-2">
      <div className="flex min-w-0 items-center gap-3">
        {meta?.displayThumbnail && (
          <div
            className={cn(
              'bg-muted flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md transition-shadow',
              {
                'ring-primary ring-offset-background ring-2 ring-offset-2':
                  isActiveTrack,
              },
            )}
          >
            {artwork?.url ? (
              <img
                src={artwork.url}
                alt={track.title}
                decoding="async"
                className="size-full object-cover"
              />
            ) : (
              <DiscIcon size={20} className="text-foreground/30" />
            )}
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <InlineLink
              data-testid="track-title"
              className={cn(
                'min-w-0 truncate text-sm leading-5 font-semibold',
                {
                  'text-primary': isActiveTrack,
                },
              )}
              aria-current={isActiveTrack ? 'true' : undefined}
              aria-label={
                isActiveTrack && labels.nowPlaying
                  ? `${getValue()} — ${labels.nowPlaying}`
                  : undefined
              }
              onClick={
                actions?.onTitleClick
                  ? () => actions.onTitleClick?.(track)
                  : undefined
              }
            >
              {getValue()}
            </InlineLink>
            {isActiveTrack && (
              <span
                className="text-primary inline-flex shrink-0 items-center"
                data-testid="now-playing-indicator"
              >
                <MovingEqualizer isPaused={meta?.isActiveTrackPaused} />
              </span>
            )}
          </div>
          {meta?.displayArtist && track.artists.length > 0 && (
            <ArtistLinks
              data-testid="track-artists"
              className="text-foreground/60 truncate text-xs leading-4"
              artists={track.artists}
              onArtistClick={actions?.onArtistClick}
            />
          )}
        </div>
        {showControls && hasActions && (
          <div className="flex shrink-0 items-center gap-1">
            {hasAddToQueue && (
              <AddToQueueButton
                label={labels.addToQueue}
                onClick={() => meta?.onAddToQueue?.(track)}
              />
            )}
            {ContextMenuWrapper && (
              <ContextMenuWrapper track={track} index={row.index}>
                <ContextMenuButton label={labels.trackOptions} />
              </ContextMenuWrapper>
            )}
          </div>
        )}
      </div>
    </td>
  );
};
