import {
  dehydrate,
  hydrate,
  QueryClient,
  type DehydratedState,
  type Query,
} from '@tanstack/react-query';
import { LazyStore } from '@tauri-apps/plugin-store';
import debounce from 'lodash-es/debounce';

import { Logger } from './logger';

const STORE_KEY = 'queries';
const SAVE_DELAY_MS = 3000;
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;
const MAX_QUERIES = 400;
const PERSISTED_PREFIXES = new Set([
  'artist-bio',
  'artist-albums',
  'artist-albums-dated',
  'artist-top-tracks',
  'artist-related-artists',
  'artist-playlists',
  'artist-social-stats',
  'album-details',
  'metadata-search',
  'song-info-search',
  'lyrics',
]);

const store = new LazyStore('query-cache.json');

const isPersisted = (query: Query): boolean =>
  query.state.status === 'success' &&
  typeof query.queryKey[0] === 'string' &&
  PERSISTED_PREFIXES.has(query.queryKey[0]) &&
  Date.now() - query.state.dataUpdatedAt < MAX_AGE_MS;

const newestQueries = (client: QueryClient): Set<Query> =>
  new Set(
    client
      .getQueryCache()
      .getAll()
      .filter(isPersisted)
      .sort(
        (first, second) =>
          second.state.dataUpdatedAt - first.state.dataUpdatedAt,
      )
      .slice(0, MAX_QUERIES),
  );

const save = async (client: QueryClient) => {
  const keep = newestQueries(client);
  const state = dehydrate(client, {
    shouldDehydrateQuery: (query) => keep.has(query),
  });
  await store.set(STORE_KEY, state);
  await store.save();
};

const KEEP_IN_MEMORY_MS = 24 * 3600 * 1000;

export const restoreQueryCache = async (client: QueryClient) => {
  PERSISTED_PREFIXES.forEach((prefix) =>
    client.setQueryDefaults([prefix], { gcTime: KEEP_IN_MEMORY_MS }),
  );
  try {
    const state = await store.get<DehydratedState>(STORE_KEY);
    if (state) {
      hydrate(client, {
        ...state,
        queries: state.queries.filter(
          (query) => Date.now() - query.state.dataUpdatedAt < MAX_AGE_MS,
        ),
      });
    }
  } catch (error) {
    Logger.metadata.warn(`Could not restore cached metadata: ${String(error)}`);
  }
};

export const persistQueryCache = (client: QueryClient): (() => void) => {
  const scheduleSave = debounce(() => {
    void save(client).catch((error) =>
      Logger.metadata.warn(`Could not save cached metadata: ${String(error)}`),
    );
  }, SAVE_DELAY_MS);
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && isPersisted(event.query)) {
      scheduleSave();
    }
  });
  return () => {
    unsubscribe();
    scheduleSave.flush();
  };
};
