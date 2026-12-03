import { LazyStore } from '@tauri-apps/plugin-store';

const store = new LazyStore('sync-state.json');

export type SyncState = {
  userId: string;
  isLinked: boolean;
  cursor: number;
  includeOwn: boolean;
  records: Record<string, { rev: number; hash: string }>;
  playlistIds: Record<string, string>;
};

export const emptySyncState = (userId: string): SyncState => ({
  userId,
  isLinked: false,
  cursor: 0,
  includeOwn: true,
  records: {},
  playlistIds: {},
});

export const loadSyncState = async (userId: string): Promise<SyncState> => {
  const saved = await store.get<SyncState>('state');
  return saved?.userId === userId ? saved : emptySyncState(userId);
};

export const saveSyncState = async (state: SyncState): Promise<void> => {
  await store.set('state', state);
  await store.save();
};

export const saveBackup = async (contents: unknown): Promise<void> => {
  const backup = new LazyStore(`backups/before-sync-${Date.now()}.json`);
  await backup.set('library', contents);
  await backup.save();
};
