import { LazyStore } from '@tauri-apps/plugin-store';
import omit from 'lodash-es/omit';

import type { StreamCandidate, Track } from '@nuclearplayer/model';
import { canonicalSongId } from '@nuclearplayer/model';

import { providersHost } from '../providersHost';

const MAX_AGE_MS = 30 * 24 * 3600 * 1000;
const MAX_CANDIDATES = 8;

type CachedVersions = {
  candidates: StreamCandidate[];
  savedAtMs: number;
};

const store = new LazyStore('stream-versions.json', { autoSave: 2000 });

const withoutStream = (candidate: StreamCandidate): StreamCandidate => ({
  ...omit(candidate, ['stream', 'lastResolvedAtIso', 'userSelected']),
  failed: false,
});

const keyFor = (track: Track): string | undefined => {
  const provider = providersHost.getActive('streaming');
  const song = canonicalSongId(track);
  return provider && song !== '::' ? `${provider}|${song}` : undefined;
};

const read = async (key: string): Promise<CachedVersions | undefined> => {
  const entry = await store.get<CachedVersions>(key);
  if (!entry || Date.now() - entry.savedAtMs > MAX_AGE_MS) {
    return undefined;
  }
  return entry;
};

const write = (key: string, candidates: StreamCandidate[]) =>
  candidates.length === 0
    ? store.delete(key).then(() => undefined)
    : store.set(key, {
        candidates: candidates.slice(0, MAX_CANDIDATES),
        savedAtMs: Date.now(),
      });

export const versionCache = {
  async get(track: Track): Promise<StreamCandidate[] | undefined> {
    const key = keyFor(track);
    return key ? (await read(key))?.candidates : undefined;
  },

  async set(track: Track, candidates: StreamCandidate[]): Promise<void> {
    const key = keyFor(track);
    if (key) {
      await write(key, candidates.map(withoutStream));
    }
  },

  async promote(track: Track, candidateId: string): Promise<void> {
    const key = keyFor(track);
    const entry = key ? await read(key) : undefined;
    const promoted = entry?.candidates.find(
      (candidate) => candidate.id === candidateId,
    );
    if (!key || !entry || !promoted || entry.candidates[0] === promoted) {
      return;
    }
    await write(key, [
      promoted,
      ...entry.candidates.filter((candidate) => candidate !== promoted),
    ]);
  },

  async drop(track: Track): Promise<void> {
    const key = keyFor(track);
    if (key) {
      await store.delete(key);
    }
  },

  async forget(track: Track, candidateId: string): Promise<void> {
    const key = keyFor(track);
    const entry = key ? await read(key) : undefined;
    if (key && entry) {
      await write(
        key,
        entry.candidates.filter((candidate) => candidate.id !== candidateId),
      );
    }
  },
};
