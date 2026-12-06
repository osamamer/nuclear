import { createMemoryHistory, createRouter } from '@tanstack/react-router';
import { check, Update } from '@tauri-apps/plugin-updater';
import { render, RenderResult, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import App from '../App';
import { routeTree } from '../routeTree.gen';
import { useSettingsStore } from '../stores/settingsStore';
import { useUpdaterStore } from '../stores/updaterStore';

const user = userEvent.setup();

export const UpdateWrapper = {
  async mount(): Promise<RenderResult> {
    const history = createMemoryHistory({ initialEntries: ['/dashboard'] });
    const router = createRouter({ routeTree, history });
    const result = render(<App routerProp={router} />);
    await screen.findByTestId('sidebar-toggle-right');
    return result;
  },

  headerMenu: {
    get button() {
      return screen.getByTestId('header-menu-button');
    },
    async open() {
      await user.click(this.button);
      await screen.findByTestId('action-menu');
    },
    get checkForUpdatesItem() {
      return screen.getByTestId('header-menu-check-for-updates');
    },
    async checkForUpdates() {
      await this.open();
      await user.click(this.checkForUpdatesItem);
    },
  },

  toast: {
    async findByText(text: string) {
      return screen.findByText(text);
    },
    async clickAction(label: string) {
      await user.click(await screen.findByRole('button', { name: label }));
    },
  },

  seedCheckResult(update: Partial<Update> | null) {
    vi.mocked(check).mockResolvedValue(update as Update | null);
  },

  seedCheckFailure(message: string) {
    vi.mocked(check).mockRejectedValue(new Error(message));
  },

  createUpdate(version: string, installError?: string) {
    const downloadAndInstall = vi.fn(
      async (callback?: (event: unknown) => void) => {
        callback?.({ event: 'Started', data: { contentLength: 10 } });
        callback?.({ event: 'Finished', data: {} });
        if (installError) {
          throw new Error(installError);
        }
      },
    );
    return { version, downloadAndInstall } as unknown as Update;
  },

  setChecksEnabled(enabled: boolean) {
    useSettingsStore.setState({
      values: {
        ...useSettingsStore.getState().values,
        'core.updates.checkForUpdates': enabled,
      },
    });
  },

  badge: {
    get element() {
      return screen.queryByTestId('update-badge');
    },
    async click() {
      await user.click(screen.getByTestId('update-badge'));
    },
  },

  seedUpdateAvailable(options?: {
    downloadBehavior?: 'immediate' | 'pending';
  }) {
    const downloadAndInstall = vi.fn(
      async (callback?: (event: unknown) => void) => {
        if (options?.downloadBehavior !== 'pending') {
          callback?.({ event: 'Started', data: { contentLength: 1000 } });
          callback?.({ event: 'Progress', data: { chunkLength: 500 } });
          callback?.({ event: 'Progress', data: { chunkLength: 500 } });
          callback?.({ event: 'Finished', data: {} });
        }
      },
    );

    useUpdaterStore.setState({
      isUpdateAvailable: true,
      updateInfo: { downloadAndInstall } as unknown as Update,
    });

    return { downloadAndInstall };
  },

  seedDownloading(progress: number) {
    useUpdaterStore.setState({
      isDownloading: true,
      downloadProgress: progress,
    });
  },

  seedReadyToRestart() {
    useUpdaterStore.setState({
      isReadyToRestart: true,
    });
  },

  setAutoInstall(enabled: boolean) {
    useSettingsStore.setState({
      values: {
        ...useSettingsStore.getState().values,
        'core.updates.autoInstall': enabled,
      },
    });
  },
};
