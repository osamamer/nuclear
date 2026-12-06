import type { Playlist, PlaylistItem } from './schemas.ts';
import { leadArtist, songKey } from './text.ts';

const songOf = (item: PlaylistItem): string =>
  songKey(leadArtist(item.track.artists[0]?.name ?? ''), item.track.title);

const idsOf = (items: PlaylistItem[]): Set<string> =>
  new Set(items.map((item) => item.id));

const songsOf = (items: PlaylistItem[]): Set<string> =>
  new Set(items.map((item) => songOf(item)));

const richness = ({ track }: PlaylistItem): number => {
  const album = track.album as { source?: { id?: string } } | undefined;
  return (
    track.artists.length +
    (album?.source?.id ? 1 : 0) +
    (track.artwork?.items.length ?? 0) +
    (track.durationMs ? 1 : 0)
  );
};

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
  const positions = new Map(
    items.flatMap((item, index) => [
      [item.id, index],
      [songOf(item), index],
    ]),
  );
  const neighbourPosition = before
    .map((item) => positions.get(item.id) ?? positions.get(songOf(item)))
    .find((position) => position !== undefined);
  const position = neighbourPosition === undefined ? 0 : neighbourPosition + 1;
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

export const isPlaylistRewrite = (
  known: PlaylistItem[],
  incoming: PlaylistItem[],
): boolean => {
  const knownIds = idsOf(known);
  const knownSongs = songsOf(known);
  const kept = incoming.filter((item) => knownIds.has(item.id)).length;
  const reidentified = incoming.filter(
    (item) => !knownIds.has(item.id) && knownSongs.has(songOf(item)),
  ).length;
  return reidentified > 0 && reidentified >= kept;
};

export const mergePlaylists = (
  base: Playlist | undefined,
  current: Playlist,
  incoming: Playlist,
): Playlist => {
  const baseItems = base?.items ?? [];
  const isRewrite =
    isPlaylistRewrite(baseItems, incoming.items) ||
    isPlaylistRewrite(current.items, incoming.items);
  const removedFrom = (side: PlaylistItem[]): string[] => {
    const sideIds = idsOf(side);
    const sideSongs = songsOf(side);
    return baseItems
      .filter((item) => !sideIds.has(item.id) && !sideSongs.has(songOf(item)))
      .map((item) => item.id);
  };
  const removedIds = new Set([
    ...removedFrom(current.items),
    ...(isRewrite ? [] : removedFrom(incoming.items)),
  ]);

  const incomingLeads =
    !isRewrite && base !== undefined && orderChanged(baseItems, incoming.items);
  const [leading, following] = incomingLeads
    ? [incoming.items, current.items]
    : [current.items, incoming.items];

  const items = leading.filter((item) => !removedIds.has(item.id));
  const presentIds = idsOf(items);
  const presentSongs = songsOf(items);
  following
    .filter((item) => !presentIds.has(item.id) && !removedIds.has(item.id))
    .forEach((item) => {
      if (!presentSongs.has(songOf(item))) {
        insertAfterNeighbour(items, item, following);
        presentSongs.add(songOf(item));
        return;
      }
      const index = items.findIndex(
        (present) => songOf(present) === songOf(item),
      );
      if (richness(item) > richness(items[index])) {
        items[index] = item;
      }
    });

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

export const keepArtwork = (current: Playlist, next: Playlist): Playlist =>
  next.artwork || !current.artwork
    ? next
    : { ...next, artwork: current.artwork };
