import type { Cache } from './cache.ts';
import type { CatalogArtist, CatalogTrack, MusicCatalog } from './deezer.ts';
import type { SyncStore } from './syncStore.ts';
import { buildTaste } from './taste.ts';
import type { SuggestedTrack, Taste, TasteArtist } from './taste.ts';
import { normalizeName, songKey } from './text.ts';

const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const SEED_POOL = 30;
const SEED_COUNT = 8;
const CANDIDATE_COUNT = 20;
const KNOWN_ARTIST_FACTOR = 0.35;
const MADE_FOR_YOU_SIZE = 30;
const TRACKS_PER_ARTIST = 2;
const SHELF_COUNT = 3;
const SHELF_SIZE = 12;
const SHELF_MINIMUM = 4;
const NEW_ARTIST_COUNT = 12;
const FORGOTTEN_SIZE = 20;

export type SuggestedArtist = {
  name: string;
  imageUrl: string | null;
  because: string[];
};

export type Suggestions = {
  generatedAt: number;
  isCatalogAvailable: boolean;
  madeForYou: SuggestedTrack[];
  becauseYouListen: { artist: string; tracks: SuggestedTrack[] }[];
  newArtists: SuggestedArtist[];
  forgotten: SuggestedTrack[];
};

type Candidate = {
  artist: CatalogArtist;
  score: number;
  because: Set<string>;
  isKnown: boolean;
};

const weightedSample = <Item>(
  items: Item[],
  weightOf: (item: Item) => number,
  count: number,
  random: () => number,
): Item[] =>
  items
    .map((item) => ({
      item,
      rank: Math.pow(random(), 1 / Math.max(weightOf(item), 1e-3)),
    }))
    .sort((first, second) => second.rank - first.rank)
    .slice(0, count)
    .map(({ item }) => item);

const toSuggestion = (
  track: CatalogTrack,
  because: string[],
): SuggestedTrack => ({
  title: track.title,
  artists: track.artists,
  albumTitle: track.albumTitle,
  durationMs: track.durationMs,
  artworkUrl: track.artworkUrl,
  provider: 'deezer',
  providerId: String(track.id),
  because,
});

const isFresh = (taste: Taste, track: CatalogTrack): boolean =>
  !taste.knownSongKeys.has(songKey(track.artists[0] ?? '', track.title)) &&
  !taste.isRejected(track.artists, track.title, track.albumTitle ?? '');

const uniqueSongs = (tracks: SuggestedTrack[]): SuggestedTrack[] => [
  ...new Map(
    tracks.map((track) => [
      songKey(track.artists[0] ?? '', track.title),
      track,
    ]),
  ).values(),
];

export class SuggestionEngine {
  readonly #store: SyncStore;
  readonly #catalog: MusicCatalog;
  readonly #cache: Cache;
  readonly #random: () => number;
  readonly #running = new Map<string, Promise<Suggestions>>();

  constructor(
    store: SyncStore,
    catalog: MusicCatalog,
    cache: Cache,
    random: () => number = Math.random,
  ) {
    this.#store = store;
    this.#catalog = catalog;
    this.#cache = cache;
    this.#random = random;
  }

  async forUser(userId: string, refresh: boolean): Promise<Suggestions> {
    const cached = refresh
      ? undefined
      : this.#cache.get<Suggestions>(`suggestions:${userId}`, MAX_AGE_MS);
    const suggestions = cached ?? (await this.#generateOnce(userId));
    return this.#withoutRejected(userId, suggestions);
  }

  #generateOnce(userId: string): Promise<Suggestions> {
    const running = this.#running.get(userId);
    if (running) {
      return running;
    }
    const started = this.#generate(userId).finally(() =>
      this.#running.delete(userId),
    );
    this.#running.set(userId, started);
    return started;
  }

  async #generate(userId: string): Promise<Suggestions> {
    const taste = buildTaste(this.#store, userId);
    const pool = taste.artists
      .filter((artist) => artist.weight > 0)
      .slice(0, SEED_POOL);
    const seeds = weightedSample(
      pool,
      (artist) => artist.weight,
      SEED_COUNT,
      this.#random,
    ).sort((first, second) => second.weight - first.weight);

    let failures = 0;
    const attempt = async <Result>(
      work: () => Promise<Result>,
      fallback: Result,
    ): Promise<Result> => {
      try {
        return await work();
      } catch {
        failures += 1;
        return fallback;
      }
    };

    const related = await Promise.all(
      seeds.map(async (seed) => ({
        seed,
        artists: await attempt(async () => {
          const artist = await this.#catalog.findArtist(seed.name);
          return artist ? this.#catalog.relatedArtists(artist.id) : [];
        }, []),
      })),
    );
    const candidates = this.#rankCandidates(taste, related).slice(
      0,
      CANDIDATE_COUNT,
    );
    const picks = await Promise.all(
      candidates.map(async (candidate) => ({
        candidate,
        tracks: (
          await attempt(() => this.#catalog.topTracks(candidate.artist.id), [])
        )
          .filter((track) => isFresh(taste, track))
          .map((track) => toSuggestion(track, [...candidate.because])),
      })),
    );

    const rounds = Array.from({ length: TRACKS_PER_ARTIST }, (_, round) =>
      picks.flatMap(({ tracks }) => tracks.slice(round, round + 1)),
    );
    const madeForYou = uniqueSongs(rounds.flat()).slice(0, MADE_FOR_YOU_SIZE);
    const used = new Set(madeForYou.map((track) => track.providerId));
    const shelves: Suggestions['becauseYouListen'] = [];
    related.forEach(({ seed }) => {
      const tracks = uniqueSongs(
        picks
          .filter(({ candidate }) => candidate.because.has(seed.name))
          .flatMap(({ tracks: candidateTracks }) =>
            candidateTracks
              .filter((track) => !used.has(track.providerId))
              .slice(0, TRACKS_PER_ARTIST),
          ),
      ).slice(0, SHELF_SIZE);
      if (tracks.length >= SHELF_MINIMUM && shelves.length < SHELF_COUNT) {
        tracks.forEach((track) => used.add(track.providerId));
        shelves.push({ artist: seed.name, tracks });
      }
    });

    const isCatalogAvailable =
      failures === 0 || madeForYou.length > 0 || seeds.length === 0;
    const suggestions: Suggestions = {
      generatedAt: Date.now(),
      isCatalogAvailable,
      madeForYou,
      becauseYouListen: shelves,
      newArtists: candidates
        .filter((candidate) => !candidate.isKnown)
        .slice(0, NEW_ARTIST_COUNT)
        .map(({ artist, because }) => ({
          name: artist.name,
          imageUrl: artist.imageUrl,
          because: [...because],
        })),
      forgotten: weightedSample(
        taste.forgotten,
        () => 1,
        FORGOTTEN_SIZE,
        this.#random,
      ),
    };
    if (isCatalogAvailable && seeds.length > 0) {
      this.#cache.set(`suggestions:${userId}`, suggestions);
    }
    return suggestions;
  }

  #rankCandidates(
    taste: Taste,
    related: { seed: TasteArtist; artists: CatalogArtist[] }[],
  ): Candidate[] {
    const seedKeys = new Set(related.map(({ seed }) => seed.key));
    const candidates = new Map<string, Candidate>();
    related.forEach(({ seed, artists }) =>
      artists.forEach((artist, rank) => {
        const key = normalizeName(artist.name);
        if (seedKeys.has(key) || taste.isRejected([artist.name], '')) {
          return;
        }
        const isKnown = taste.knownArtistKeys.has(key);
        const candidate = candidates.get(key) ?? {
          artist,
          score: 0,
          because: new Set<string>(),
          isKnown,
        };
        candidate.score +=
          (0.5 + seed.weight / 2) *
          (1 - (rank / artists.length) * 0.6) *
          (isKnown ? KNOWN_ARTIST_FACTOR : 1);
        candidate.because.add(seed.name);
        candidates.set(key, candidate);
      }),
    );
    return [...candidates.values()]
      .map((candidate) => ({
        ...candidate,
        score: candidate.score * (0.75 + this.#random() * 0.5),
      }))
      .sort((first, second) => second.score - first.score);
  }

  #withoutRejected(userId: string, suggestions: Suggestions): Suggestions {
    const { isRejected } = buildTaste(this.#store, userId);
    const accepted = (tracks: SuggestedTrack[]) =>
      tracks.filter(
        (track) =>
          !isRejected(track.artists, track.title, track.albumTitle ?? ''),
      );
    return {
      ...suggestions,
      madeForYou: accepted(suggestions.madeForYou),
      forgotten: accepted(suggestions.forgotten),
      becauseYouListen: suggestions.becauseYouListen
        .filter((shelf) => !isRejected([shelf.artist], ''))
        .map((shelf) => ({ ...shelf, tracks: accepted(shelf.tracks) }))
        .filter((shelf) => shelf.tracks.length > 0),
      newArtists: suggestions.newArtists.filter(
        (artist) => !isRejected([artist.name], ''),
      ),
    };
  }
}
