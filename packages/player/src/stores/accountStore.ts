import { LazyStore } from '@tauri-apps/plugin-store';
import { create } from 'zustand';

import type {
  SyncCollection,
  TasteChoice,
  TastePreference,
} from '../apis/syncServerApi';
import { songId } from '../services/sync/recordIds';

const store = new LazyStore('account.json');

export type AccountSession = {
  serverUrl: string;
  token: string;
  deviceId: string;
  userId: string;
  username: string;
  isAdmin: boolean;
};

export type SyncStatus =
  | { phase: 'idle' }
  | { phase: 'syncing' }
  | { phase: 'failed'; code: string; message: string }
  | { phase: 'needsConfirmation'; collection: SyncCollection; count: number };

type AccountState = {
  session: AccountSession | null;
  serverUrl: string;
  status: SyncStatus;
  lastSyncedAt: number | null;
  libraryChangedAt: number | null;
  preferences: Record<string, TastePreference>;

  loadFromDisk: () => Promise<void>;
  setSession: (session: AccountSession | null) => Promise<void>;
  setStatus: (status: SyncStatus) => void;
  markSynced: () => Promise<void>;
  markLibraryChanged: () => Promise<void>;
  setPreferences: (
    preferences: Record<string, TastePreference>,
  ) => Promise<void>;
  preferArtist: (artist: string, choice: TasteChoice | null) => Promise<void>;
  rejectTrack: (artist: string, title: string) => Promise<void>;
  removePreference: (id: string) => Promise<void>;
};

export const DEFAULT_SERVER_URL = 'http://localhost:4780';

const write = async (key: string, value: unknown) => {
  await store.set(key, value);
  await store.save();
};

export const artistPreferenceId = (artist: string) =>
  `artist:${songId(artist)}`;

export const trackPreferenceId = (artist: string, title: string) =>
  `track:${songId(artist, title)}`;

export const useAccountStore = create<AccountState>((set, get) => ({
  session: null,
  serverUrl: DEFAULT_SERVER_URL,
  status: { phase: 'idle' },
  lastSyncedAt: null,
  libraryChangedAt: null,
  preferences: {},

  loadFromDisk: async () => {
    const session = (await store.get<AccountSession>('session')) ?? null;
    set({
      session,
      serverUrl: (await store.get<string>('serverUrl')) ?? DEFAULT_SERVER_URL,
      lastSyncedAt: (await store.get<number>('lastSyncedAt')) ?? null,
      libraryChangedAt: (await store.get<number>('libraryChangedAt')) ?? null,
      preferences:
        (await store.get<Record<string, TastePreference>>('preferences')) ?? {},
    });
  },

  setSession: async (session) => {
    set({
      session,
      status: { phase: 'idle' },
      ...(session ? { serverUrl: session.serverUrl } : {}),
    });
    if (session) {
      await store.set('serverUrl', session.serverUrl);
    }
    await write('session', session);
  },

  setStatus: (status) => set({ status }),

  markSynced: async () => {
    const lastSyncedAt = Date.now();
    set({ lastSyncedAt, status: { phase: 'idle' } });
    await write('lastSyncedAt', lastSyncedAt);
  },

  markLibraryChanged: async () => {
    const libraryChangedAt = Date.now();
    set({ libraryChangedAt });
    await write('libraryChangedAt', libraryChangedAt);
  },

  setPreferences: async (preferences) => {
    set({ preferences });
    await write('preferences', preferences);
  },

  preferArtist: async (artist, choice) => {
    const id = artistPreferenceId(artist);
    if (choice === null) {
      await get().removePreference(id);
      return;
    }
    await get().setPreferences({
      ...get().preferences,
      [id]: { kind: 'artist', artist, preference: choice },
    });
  },

  rejectTrack: (artist, title) =>
    get().setPreferences({
      ...get().preferences,
      [trackPreferenceId(artist, title)]: {
        kind: 'track',
        artist,
        title,
        preference: 'never',
      },
    }),

  removePreference: async (id) => {
    const remaining = { ...get().preferences };
    delete remaining[id];
    await get().setPreferences(remaining);
  },
}));

export const initializeAccountStore = () =>
  useAccountStore.getState().loadFromDisk();
