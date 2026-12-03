import { z } from 'zod';

import type { Cache } from './cache.ts';
import { normalizeName } from './text.ts';

const BASE_URL = 'https://api.deezer.com';
export const CATALOG_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 10_000;
const REQUEST_GAP_MS = 120;

const artistSchema = z.object({
  id: z.number(),
  name: z.string(),
  picture_medium: z.string().nullish(),
});

const trackSchema = z.object({
  id: z.number(),
  title: z.string(),
  duration: z.number(),
  artist: z.object({ name: z.string() }),
  contributors: z.array(z.object({ name: z.string() })).optional(),
  album: z
    .object({ title: z.string(), cover_medium: z.string().nullish() })
    .optional(),
});

export type CatalogArtist = {
  id: number;
  name: string;
  imageUrl: string | null;
};

export type CatalogTrack = {
  id: number;
  title: string;
  artists: string[];
  albumTitle: string | null;
  durationMs: number;
  artworkUrl: string | null;
};

export type MusicCatalog = {
  findArtist: (name: string) => Promise<CatalogArtist | null>;
  relatedArtists: (artistId: number) => Promise<CatalogArtist[]>;
  topTracks: (artistId: number) => Promise<CatalogTrack[]>;
};

const toArtist = (artist: z.infer<typeof artistSchema>): CatalogArtist => ({
  id: artist.id,
  name: artist.name,
  imageUrl: artist.picture_medium ?? null,
});

const toTrack = (track: z.infer<typeof trackSchema>): CatalogTrack => ({
  id: track.id,
  title: track.title,
  artists: track.contributors?.map((artist) => artist.name) ?? [
    track.artist.name,
  ],
  albumTitle: track.album?.title ?? null,
  durationMs: track.duration * 1000,
  artworkUrl: track.album?.cover_medium ?? null,
});

export class DeezerCatalog implements MusicCatalog {
  readonly #cache: Cache;
  #queue: Promise<unknown> = Promise.resolve();

  constructor(cache: Cache) {
    this.#cache = cache;
  }

  async findArtist(name: string): Promise<CatalogArtist | null> {
    const artists = await this.#list(
      `/search/artist?limit=5&q=${encodeURIComponent(name)}`,
      artistSchema,
    );
    const match = artists.find(
      (artist) => normalizeName(artist.name) === normalizeName(name),
    );
    return match ? toArtist(match) : null;
  }

  async relatedArtists(artistId: number): Promise<CatalogArtist[]> {
    const artists = await this.#list(
      `/artist/${artistId}/related?limit=15`,
      artistSchema,
    );
    return artists.map(toArtist);
  }

  async topTracks(artistId: number): Promise<CatalogTrack[]> {
    const tracks = await this.#list(
      `/artist/${artistId}/top?limit=15`,
      trackSchema,
    );
    return tracks.map(toTrack);
  }

  async #list<Schema extends z.ZodType>(
    path: string,
    schema: Schema,
  ): Promise<z.infer<Schema>[]> {
    const key = `deezer:${path}`;
    const cached = this.#cache.get<z.infer<Schema>[]>(key, CATALOG_MAX_AGE_MS);
    if (cached) {
      return cached;
    }
    const turn = this.#queue;
    this.#queue = turn.then(
      () => new Promise((resolve) => setTimeout(resolve, REQUEST_GAP_MS)),
    );
    await turn;
    const result = await fetch(`${BASE_URL}${path}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!result.ok) {
      throw new Error(`Deezer answered ${result.status}`);
    }
    const { data } = z
      .object({ data: z.array(schema) })
      .parse(await result.json());
    this.#cache.set(key, data);
    return data;
  }
}
