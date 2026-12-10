import { listen } from '@tauri-apps/api/event';
import { relaunch } from '@tauri-apps/plugin-process';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { create } from 'zustand';

import { Logger } from '../services/logger';
import { commands } from '../services/tauri/bindings';
import { unwrapResult } from '../services/tauri/results';
import { errorMessage } from '../utils/errorMessage';
import { reportError } from '../utils/logging';
import { getSetting } from './settingsStore';

const UPDATE_PROGRESS_EVENT = 'updater:progress';

type UpdateProgress = {
  downloadedBytes: number;
  totalBytes: number | null;
  isDifferential: boolean;
};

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
    const stopListening = await listen<UpdateProgress>(
      UPDATE_PROGRESS_EVENT,
      ({ payload }) => {
        const percentage = payload.totalBytes
          ? Math.min(
              100,
              Math.round((payload.downloadedBytes / payload.totalBytes) * 100),
            )
          : 0;
        set({ downloadProgress: percentage });
      },
    );
    try {
      const outcome = unwrapResult(await commands.installUpdate());
      if (outcome.installed) {
        Logger.updates.info(
          `Installed ${outcome.version} after downloading ${Math.round((outcome.downloadedBytes ?? 0) / 1024)} KB of ${Math.round((outcome.packageBytes ?? 0) / 1024)} KB`,
        );
      }
      set({
        isDownloading: false,
        isInstalling: false,
        isReadyToRestart: outcome.installed,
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
    } finally {
      stopListening();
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
