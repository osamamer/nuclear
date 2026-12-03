import type {
  Collection,
  MobilePlaylist,
  MobileTrack,
  Playlist,
  PlaylistItem,
  Track,
} from './schemas.ts';
import {
  mobileFavoriteSchema,
  mobilePlaylistSchema,
  RECORD_SCHEMAS,
} from './schemas.ts';
import { splitArtists } from './text.ts';

type Artwork = { url: string; width?: number; purpose?: string };
type ArtworkSet = { items: Artwork[] };
type Ref = {
  title?: string;
  name?: string;
  artists?: { name: string }[];
  album?: { title: string };
  durationMs?: number;
  artwork?: ArtworkSet;
  source: { provider: string; id: string };
};

type Favorite = { ref: Ref; addedAtIso: string };

const COVER_WIDTH = 600;

const artworkUrl = (artwork: ArtworkSet | undefined): string | null => {
  const items = (artwork?.items ?? []).filter((item) => item.url);
  const [best] = [...items].sort(
    (first, second) =>
      Math.abs((first.width ?? COVER_WIDTH) - COVER_WIDTH) -
      Math.abs((second.width ?? COVER_WIDTH) - COVER_WIDTH),
  );
  return best?.url ?? null;
};

const toMobileTrack = (ref: Ref): MobileTrack => ({
  title: ref.title ?? ref.name ?? '',
  artists: (ref.artists ?? []).map((artist) => artist.name),
  albumTitle: ref.album?.title ?? null,
  durationMs: ref.durationMs ?? null,
  artworkUrl: artworkUrl(ref.artwork),
  provider: ref.source.provider,
  providerId: ref.source.id,
});

const coverSet = (url: string | null | undefined): ArtworkSet | undefined =>
  url ? { items: [{ url, purpose: 'cover' }] } : undefined;

const withoutUndefined = <Value extends object>(value: Value): Value =>
  JSON.parse(JSON.stringify(value)) as Value;

const toDesktopTrack = (
  track: MobileTrack,
  knownArtists: Set<string>,
): Track => {
  const source = {
    provider: track.provider ?? 'mobile',
    id: track.providerId ?? `${track.artists.join(', ')}::${track.title}`,
  };
  return withoutUndefined({
    title: track.title,
    artists: splitArtists(track.artists, knownArtists).map((name) => ({
      name,
      roles: [],
    })),
    album: track.albumTitle
      ? { title: track.albumTitle, source: { ...source, id: track.albumTitle } }
      : undefined,
    durationMs: track.durationMs ?? undefined,
    artwork: track.artworkUrl
      ? {
          items: [
            { url: track.artworkUrl, purpose: 'cover' },
            { url: track.artworkUrl, purpose: 'thumbnail' },
          ],
        }
      : undefined,
    source,
  });
};

const spotifyUrl = (playlist: Playlist): string | null => {
  const url = playlist.origin?.url;
  return typeof url === 'string' && url.includes('spotify.com') ? url : null;
};

const toMobilePlaylist = (playlist: Playlist): MobilePlaylist => ({
  name: playlist.name,
  description: playlist.description ?? null,
  artworkUrl: artworkUrl(playlist.artwork),
  spotifyUrl: spotifyUrl(playlist),
  createdAtIso: playlist.createdAtIso,
  items: playlist.items.map((item) => ({
    ...toMobileTrack(item.track),
    id: item.id,
    addedAtIso: item.addedAtIso,
  })),
});

const fromMobilePlaylist = (
  data: unknown,
  known: Playlist[],
  knownArtists: Set<string>,
): Playlist => {
  const playlist = mobilePlaylistSchema.parse(data);
  const existing = known[0];
  const knownItems = new Map<string, PlaylistItem>(
    [...known]
      .reverse()
      .flatMap((version) =>
        version.items.map((item) => [item.id, item] as const),
      ),
  );
  const origin = playlist.spotifyUrl
    ? {
        id: 'spotify-playlists',
        provider: 'Spotify',
        url: playlist.spotifyUrl,
      }
    : undefined;
  return withoutUndefined({
    ...(existing ?? {
      createdAtIso: playlist.createdAtIso,
      artwork: coverSet(playlist.artworkUrl),
      origin,
    }),
    name: playlist.name,
    description: playlist.description || undefined,
    items: playlist.items.map(
      ({ id, addedAtIso, ...track }) =>
        knownItems.get(id) ?? {
          id,
          addedAtIso,
          track: toDesktopTrack(track, knownArtists),
        },
    ),
  }) as Playlist;
};

const fromMobileFavorite = (
  collection: Collection,
  data: unknown,
  existing: unknown,
  knownArtists: Set<string>,
): unknown => {
  if (existing) {
    return existing;
  }
  const { addedAtIso, ...item } = mobileFavoriteSchema.parse(data);
  const track = toDesktopTrack(item, knownArtists);
  const artwork = track.artwork;
  const artists = track.artists.map((artist) => ({
    name: artist.name,
    source: { provider: track.source.provider, id: artist.name },
  }));
  const refs: Partial<Record<Collection, unknown>> = {
    favoriteTrack: track,
    favoriteAlbum: {
      title: item.title,
      artists,
      artwork,
      source: track.source,
    },
    favoriteArtist: { name: item.title, artwork, source: track.source },
  };
  return withoutUndefined({ ref: refs[collection], addedAtIso });
};

export const toMobileView = (
  collection: Collection,
  data: unknown,
): unknown => {
  switch (collection) {
    case 'playlist':
      return toMobilePlaylist(data as Playlist);
    case 'favoriteTrack':
    case 'favoriteAlbum':
    case 'favoriteArtist': {
      const { ref, addedAtIso } = data as Favorite;
      return { ...toMobileTrack(ref), addedAtIso };
    }
    default:
      return data;
  }
};

export const fromMobileView = (
  collection: Collection,
  data: unknown,
  known: unknown[],
  knownArtists: Set<string>,
): unknown => {
  switch (collection) {
    case 'playlist':
      return fromMobilePlaylist(data, known as Playlist[], knownArtists);
    case 'favoriteTrack':
    case 'favoriteAlbum':
    case 'favoriteArtist':
      return fromMobileFavorite(collection, data, known[0], knownArtists);
    default:
      return RECORD_SCHEMAS[collection].parse(data);
  }
};
