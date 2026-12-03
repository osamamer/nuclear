import { useSortable } from '@dnd-kit/sortable';
import { FC, PointerEvent, ReactNode, useEffect } from 'react';

import { cn } from '../../utils';
import { useSidebarCompact } from './SidebarCompactContext';

const CLICK_AFTER_DROP_MS = 50;

const preventClick = (event: MouseEvent) => event.preventDefault();

const usePreventClickAfterDrag = (isDragging: boolean) => {
  useEffect(() => {
    if (!isDragging) {
      return;
    }
    window.addEventListener('click', preventClick, true);
    return () => {
      setTimeout(
        () => window.removeEventListener('click', preventClick, true),
        CLICK_AFTER_DROP_MS,
      );
    };
  }, [isDragging]);
};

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
  usePreventClickAfterDrag(isDragging);

  const startPointerDrag = (event: PointerEvent<HTMLDivElement>) => {
    const row = event.currentTarget.firstElementChild;
    if (row?.contains(event.target as Node)) {
      listeners?.onPointerDown?.(event);
    }
  };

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
      onPointerDown={isDraggable ? startPointerDrag : undefined}
      onDragStart={(event) => event.preventDefault()}
      className={cn('relative shrink-0', {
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
            'ring-primary pointer-events-none absolute inset-x-0 top-0 rounded-xl opacity-0 ring-2 outline-none ring-inset focus-visible:opacity-100',
            isCompact ? 'h-9' : 'h-10',
          )}
          {...attributes}
          onKeyDown={(event) => listeners?.onKeyDown?.(event)}
          aria-label={handleLabel}
        />
      )}
    </div>
  );
};
