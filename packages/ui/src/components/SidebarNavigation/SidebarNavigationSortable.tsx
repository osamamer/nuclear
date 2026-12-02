import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { FC, ReactNode } from 'react';

import { verticalListCollision } from './verticalListCollision';

const KEYBOARD_CODES = {
  start: ['Enter'],
  cancel: ['Escape'],
  end: ['Enter', 'Tab'],
};

type SidebarNavigationSortableProps = {
  itemIds: string[];
  instructions: string;
  onReorder: (activeId: string, overId: string) => void;
  children: ReactNode;
};

export const SidebarNavigationSortable: FC<SidebarNavigationSortableProps> = ({
  itemIds,
  instructions,
  onReorder,
  children,
}) => {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      keyboardCodes: KEYBOARD_CODES,
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && over.id !== active.id) {
      onReorder(String(active.id), String(over.id));
    }
  };

  return (
    <DndContext
      sensors={sensors}
      accessibility={{ screenReaderInstructions: { draggable: instructions } }}
      collisionDetection={verticalListCollision}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={itemIds}
        strategy={verticalListSortingStrategy}
        disabled={itemIds.length < 2}
      >
        <div className="flex shrink-0 flex-col gap-1 overflow-clip">
          {children}
        </div>
      </SortableContext>
    </DndContext>
  );
};
