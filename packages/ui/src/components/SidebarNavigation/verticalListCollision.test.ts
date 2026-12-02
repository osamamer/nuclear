import type { ClientRect } from '@dnd-kit/core';

import { verticalListCollision } from './verticalListCollision';

const rectAt = (top: number, height: number): ClientRect => ({
  top,
  height,
  bottom: top + height,
  left: 0,
  right: 200,
  width: 200,
});

const rects = new Map([
  ['dashboard', rectAt(0, 40)],
  ['playlists', rectAt(40, 800)],
  ['history', rectAt(840, 40)],
]);

const overWhenDragged = (activeId: string, offset: number) => {
  const start = rects.get(activeId)!;
  const [collision] = verticalListCollision({
    active: { id: activeId },
    collisionRect: rectAt(start.top + offset, start.height),
    droppableRects: rects,
    droppableContainers: [...rects.keys()].map((id) => ({ id })),
    pointerCoordinates: null,
  } as unknown as Parameters<typeof verticalListCollision>[0]);
  return collision.id;
};

describe('verticalListCollision', () => {
  it.each([
    ['dashboard', 0, 'dashboard'],
    ['dashboard', 10, 'dashboard'],
    ['dashboard', 25, 'playlists'],
    ['dashboard', 830, 'history'],
    ['playlists', 25, 'history'],
    ['playlists', -25, 'dashboard'],
    ['history', -25, 'playlists'],
    ['history', -830, 'dashboard'],
  ])('drags %s by %ipx over %s', (activeId, offset, expected) => {
    expect(overWhenDragged(activeId, offset)).toBe(expected);
  });
});
