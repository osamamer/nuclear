import { platform } from '@tauri-apps/plugin-os';
import debounce from 'lodash-es/debounce';

import {
  normalizeServerUrl,
  SyncServerApi,
  SyncServerError,
} from '../../apis/syncServerApi';
import { useAccountStore } from '../../stores/accountStore';
import { useBlacklistStore } from '../../stores/blacklistStore';
import { useFavoritesStore } from '../../stores/favoritesStore';
import { usePlaylistStore } from '../../stores/playlistStore';
import { useStreamVerificationStore } from '../../stores/streamVerificationStore';
import { errorMessage } from '../../utils/errorMessage';
import { eventBus } from '../eventBus';
import { Logger } from '../logger';
import { commands } from '../tauri/bindings';
import { unwrapResult } from '../tauri/results';
import { restoreFromAccount, runSync } from './syncEngine';
import { loadSyncState, saveSyncState } from './syncState';

const SYNC_INTERVAL_MS = 2 * 60 * 1000;
const CHANGE_DELAY_MS = 8 * 1000;
const START_DELAY_MS = 5 * 1000;
const PLATFORM_NAMES: Partial<Record<string, string>> = {
  linux: 'Linux',
  macos: 'macOS',
  windows: 'Windows',
};

export type SignInRequest = {
  serverUrl: string;
  username: string;
  password: string;
  inviteCode?: string;
};

export const accountApi = (): SyncServerApi => {
  const { session } = useAccountStore.getState();
  if (!session) {
    throw new SyncServerError('signed_out', 'Not signed in');
  }
  return new SyncServerApi(session.serverUrl, session.token);
};

let running: Promise<void> | null = null;

const isReady = () =>
  usePlaylistStore.getState().loaded &&
  useFavoritesStore.getState().loaded &&
  useStreamVerificationStore.getState().loaded;

const handleFailure = async (error: unknown): Promise<void> => {
  const { setSession, setStatus } = useAccountStore.getState();
  const code = error instanceof SyncServerError ? error.code : 'internal';
  await Logger.account.warn(`Sync failed (${code}): ${errorMessage(error)}`);
  if (code === 'signed_out') {
    await setSession(null);
  }
  if (
    error instanceof SyncServerError &&
    code === 'mass_delete' &&
    error.collection
  ) {
    setStatus({
      phase: 'needsConfirmation',
      collection: error.collection,
      count: error.count ?? 0,
    });
    return;
  }
  setStatus({ phase: 'failed', code, message: errorMessage(error) });
};

const track = (
  work: (api: SyncServerApi, userId: string) => Promise<void>,
): Promise<void> => {
  const { session, setStatus, markSynced } = useAccountStore.getState();
  if (!session || !isReady()) {
    return Promise.resolve();
  }
  setStatus({ phase: 'syncing' });
  const isCurrent = () =>
    useAccountStore.getState().session?.token === session.token;
  running = work(accountApi(), session.userId)
    .then(
      () => (isCurrent() ? markSynced() : undefined),
      (error: unknown) => (isCurrent() ? handleFailure(error) : undefined),
    )
    .finally(() => {
      running = null;
    });
  return running;
};

export const syncNow = async (
  options: { confirmMassDelete?: boolean } = {},
): Promise<void> => {
  if (running) {
    await running;
  }
  await track((api, userId) => runSync(api, userId, options));
};

export const restoreLibrary = async (): Promise<void> => {
  if (running) {
    await running;
  }
  await track(restoreFromAccount);
};

const syncAutomatically = (): void => {
  const { session, status } = useAccountStore.getState();
  if (session && !running && status.phase !== 'needsConfirmation') {
    void syncNow();
  }
};

export const signIn = async (request: SignInRequest): Promise<void> => {
  const serverUrl = normalizeServerUrl(request.serverUrl);
  const api = new SyncServerApi(serverUrl);
  const credentials = {
    username: request.username.trim(),
    password: request.password,
    deviceName: `Nuclear (${PLATFORM_NAMES[platform()] ?? platform()})`,
  };
  const session = request.inviteCode
    ? await api.register({ ...credentials, inviteCode: request.inviteCode })
    : await api.login(credentials);

  const syncState = await loadSyncState(session.userId);
  if (!syncState.isLinked) {
    unwrapResult(await commands.historyResetSync());
    await saveSyncState(syncState);
  }
  await useAccountStore.getState().setSession({ serverUrl, ...session });
  void syncNow();
};

export const signOut = async (): Promise<void> => {
  await accountApi()
    .logout()
    .catch((error: unknown) =>
      Logger.account.warn(`Could not reach the server: ${errorMessage(error)}`),
    );
  await useAccountStore.getState().setSession(null);
};

export const deleteAccount = async (password: string): Promise<void> => {
  await accountApi().deleteAccount(password);
  await useAccountStore.getState().setSession(null);
};

export const startAccountSync = (): (() => void) => {
  const syncSoon = debounce(syncAutomatically, CHANGE_DELAY_MS);
  const syncAfterPlay = async () => syncSoon();
  const unsubscribes = [
    usePlaylistStore.subscribe((state, previous) => {
      if (previous.loaded && state.index !== previous.index) {
        syncSoon();
      }
    }),
    useFavoritesStore.subscribe(syncSoon),
    useBlacklistStore.subscribe(syncSoon),
    useStreamVerificationStore.subscribe(syncSoon),
    useAccountStore.subscribe((state, previous) => {
      if (state.preferences !== previous.preferences) {
        syncSoon();
      }
    }),
    eventBus.on('trackFinished', syncAfterPlay),
    eventBus.on('playbackSkipped', syncAfterPlay),
    eventBus.on('playbackStopped', syncAfterPlay),
  ];
  const start = setTimeout(syncAutomatically, START_DELAY_MS);
  const interval = setInterval(syncAutomatically, SYNC_INTERVAL_MS);

  return () => {
    unsubscribes.forEach((unsubscribe) => unsubscribe());
    syncSoon.cancel();
    clearTimeout(start);
    clearInterval(interval);
  };
};
