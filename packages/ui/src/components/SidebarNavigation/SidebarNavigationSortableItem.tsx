import { useSortable } from '@dnd-kit/sortable';
import { GripVertical } from 'lucide-react';
import { FC, ReactNode } from 'react';

import { cn } from '../../utils';
import { useSidebarCompact } from './SidebarCompactContext';

type SidebarNavigationSortableItemProps = {
  id: string;
  handleLabel: string;
  children: ReactNode;
};

export const SidebarNavigationSortableItem: FC<
  SidebarNavigationSortableItemProps
> = ({ id, handleLabel, children }) => {
  const isCompact = useSidebarCompact();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  const isDraggable = !attributes['aria-disabled'];

  return (
    <div
      ref={setNodeRef}
      data-testid="sidebar-sortable-item"
      style={{
        transform: transform
          ? `translate3d(0, ${transform.y}px, 0)`
          : undefined,
        transition,
      }}
      className={cn('group/sortable relative shrink-0', {
        'bg-background z-10 rounded-xl shadow-lg': isDragging,
      })}
    >
      {children}
      {isDraggable && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          data-testid="sidebar-drag-handle"
          className={cn(
            'text-foreground/45 hover:text-foreground absolute top-0 left-0 flex w-3.5 cursor-grab touch-none items-center justify-center opacity-0 transition-opacity group-hover/sortable:opacity-100 focus-visible:opacity-100 active:cursor-grabbing',
            isCompact ? 'h-9' : 'h-10',
          )}
          {...attributes}
          {...listeners}
          aria-label={handleLabel}
        >
          <GripVertical size={12} absoluteStrokeWidth className="shrink-0" />
        </button>
      )}
    </div>
  );
};
