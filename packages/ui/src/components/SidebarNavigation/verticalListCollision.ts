import type { CollisionDetection } from '@dnd-kit/core';

const MAX_OVERLAP_PX = 20;

export const verticalListCollision: CollisionDetection = ({
  active,
  collisionRect,
  droppableRects,
  droppableContainers,
}) => {
  const activeRect = droppableRects.get(active.id);
  if (!activeRect) {
    return [];
  }

  const isMovingDown = collisionRect.top > activeRect.top;
  const passed = droppableContainers.filter(({ id }) => {
    const rect = droppableRects.get(id);
    if (!rect || id === active.id) {
      return false;
    }
    const overlap = Math.min(rect.height / 2, MAX_OVERLAP_PX);
    return isMovingDown
      ? rect.top > activeRect.top && collisionRect.bottom >= rect.top + overlap
      : rect.top < activeRect.top && collisionRect.top <= rect.bottom - overlap;
  });

  const distanceFromActive = (id: string | number) =>
    Math.abs((droppableRects.get(id)?.top ?? 0) - activeRect.top);
  const furthest = passed.sort(
    (first, second) =>
      distanceFromActive(second.id) - distanceFromActive(first.id),
  )[0];

  return [{ id: furthest?.id ?? active.id }];
};
