import { relaunch } from '@tauri-apps/plugin-process';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { create } from 'zustand';

import { Logger } from '../services/logger';
import { errorMessage } from '../utils/errorMessage';
import { reportError } from '../utils/logging';
import { getSetting } from './settingsStore';

export type UpdateCheckResult = 'available' | 'upToDate' | 'failed' | 'skipped';

type UpdaterState = {
  isUpdateAvailable: boolean;
  updateInfo: Update | null;
  lastChecked: Date | null;
  isChecking: boolean;
  isDownloading: boolean;
  isInstalling: boolean;
  isReadyToRestart: boolean;
  downloadProgress: number;
  error: string | null;
  checkForUpdate: (options?: {
    manual?: boolean;
  }) => Promise<UpdateCheckResult>;
  downloadUpdate: () => Promise<void>;
  restartToUpdate: () => Promise<void>;
  startPeriodicChecks: () => void;
};

export const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

let periodicCheckTimer: ReturnType<typeof setInterval> | null = null;

export const useUpdaterStore = create<UpdaterState>((set, get) => ({
  isUpdateAvailable: false,
  updateInfo: null,
  lastChecked: null,
  isChecking: false,
  isDownloading: false,
  isInstalling: false,
  isReadyToRestart: false,
  downloadProgress: 0,
  error: null,

  checkForUpdate: async (options) => {
    const checkEnabled = getSetting('core.updates.checkForUpdates');
    if (checkEnabled === false && !options?.manual) {
      return 'skipped';
    }

    const { isChecking, isDownloading, isInstalling, isReadyToRestart } = get();
    if (isChecking || isDownloading || isInstalling || isReadyToRestart) {
      return 'skipped';
    }

    set({ isChecking: true, error: null });
    try {
      const update = await check();
      set({
        isUpdateAvailable: update !== null,
        updateInfo: update,
        lastChecked: new Date(),
        isChecking: false,
        error: null,
      });

      if (update !== null) {
        const autoInstall = getSetting('core.updates.autoInstall');
        if (autoInstall === true) {
          await get().downloadUpdate();
        }
        return 'available';
      }
      return 'upToDate';
    } catch (error) {
      const message = errorMessage(error);

      Logger.updates.error(`Failed to check for updates: ${message}`);
      set({
        isChecking: false,
        lastChecked: new Date(),
        error: errorMessage(error),
      });
      return 'failed';
    }
  },

  downloadUpdate: async () => {
    const { updateInfo } = get();
    if (!updateInfo) {
      return;
    }

    set({
      isDownloading: true,
      isInstalling: false,
      isReadyToRestart: false,
      downloadProgress: 0,
      error: null,
    });
    let totalSize = 0;
    let downloadedSize = 0;
    try {
      await updateInfo.downloadAndInstall((event) => {
        if (event.event === 'Started' && event.data.contentLength) {
          totalSize = event.data.contentLength;
          set({ downloadProgress: 0 });
        } else if (event.event === 'Progress') {
          downloadedSize += event.data.chunkLength;
          const percentage =
            totalSize > 0 ? Math.round((downloadedSize / totalSize) * 100) : 0;
          set({ downloadProgress: percentage });
        } else if (event.event === 'Finished') {
          set({
            isDownloading: false,
            isInstalling: true,
            downloadProgress: 100,
          });
        }
      });
      set({
        isDownloading: false,
        isInstalling: false,
        isReadyToRestart: true,
        downloadProgress: 100,
      });
    } catch (error) {
      const message = errorMessage(error);
      Logger.updates.error(`Failed to download/install update: ${message}`);
      set({
        isDownloading: false,
        isInstalling: false,
        isReadyToRestart: false,
        error: message,
      });
    }
  },

  startPeriodicChecks: () => {
    if (periodicCheckTimer !== null) {
      return;
    }
    periodicCheckTimer = setInterval(() => {
      void get().checkForUpdate();
    }, UPDATE_CHECK_INTERVAL_MS);
  },

  restartToUpdate: async () => {
    try {
      await relaunch();
    } catch (error) {
      await reportError('updates', {
        userMessage: 'Failed to restart for update',
        error,
      });
      set({ error: errorMessage(error) });
    }
  },
}));
