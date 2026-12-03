import type { Playlist, PlaylistItem } from './schemas.ts';
import { normalizeName } from './text.ts';

const songOf = (item: PlaylistItem): string =>
  normalizeName(`${item.track.artists[0]?.name ?? ''}::${item.track.title}`);

const idsOf = (items: PlaylistItem[]): Set<string> =>
  new Set(items.map((item) => item.id));

const pickChanged = <Value>(
  base: Value | undefined,
  current: Value,
  incoming: Value,
): Value =>
  JSON.stringify(incoming) === JSON.stringify(base) ? current : incoming;

const insertAfterNeighbour = (
  items: PlaylistItem[],
  added: PlaylistItem,
  order: PlaylistItem[],
): void => {
  const before = order
    .slice(
      0,
      order.findIndex((item) => item.id === added.id),
    )
    .reverse();
  const positions = new Map(items.map((item, index) => [item.id, index]));
  const neighbour = before.find((item) => positions.has(item.id));
  const position = neighbour ? positions.get(neighbour.id)! + 1 : 0;
  items.splice(position, 0, added);
};

const orderChanged = (
  base: PlaylistItem[],
  changed: PlaylistItem[],
): boolean => {
  const changedIds = idsOf(changed);
  const baseIds = idsOf(base);
  const before = base.filter((item) => changedIds.has(item.id));
  const after = changed.filter((item) => baseIds.has(item.id));
  return before.some((item, index) => item.id !== after[index].id);
};

export const mergePlaylists = (
  base: Playlist | undefined,
  current: Playlist,
  incoming: Playlist,
): Playlist => {
  const baseIds = idsOf(base?.items ?? []);
  const currentIds = idsOf(current.items);
  const incomingIds = idsOf(incoming.items);

  const keepsCurrentOrder = !base || !orderChanged(base.items, incoming.items);
  const [leading, following] = keepsCurrentOrder
    ? [current.items, incoming.items]
    : [incoming.items, current.items];
  const followingIds = keepsCurrentOrder ? incomingIds : currentIds;
  const leadingIds = keepsCurrentOrder ? currentIds : incomingIds;

  const items = leading.filter(
    (item) => followingIds.has(item.id) || !baseIds.has(item.id),
  );
  const leadingSongs = base
    ? new Set<string>()
    : new Set(leading.map((item) => songOf(item)));
  following
    .filter((item) => !leadingIds.has(item.id) && !baseIds.has(item.id))
    .filter((item) => !leadingSongs.has(songOf(item)))
    .forEach((item) => insertAfterNeighbour(items, item, following));

  return {
    ...current,
    ...incoming,
    name: pickChanged(base?.name, current.name, incoming.name),
    description: pickChanged(
      base?.description,
      current.description,
      incoming.description,
    ),
    artwork: pickChanged(base?.artwork, current.artwork, incoming.artwork),
    items,
  };
};
