import { createMemoryHistory, createRouter } from '@tanstack/react-router';
import { invoke } from '@tauri-apps/api/core';
import { check, Update } from '@tauri-apps/plugin-updater';
import { render, RenderResult, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import App from '../App';
import { routeTree } from '../routeTree.gen';
import { useSettingsStore } from '../stores/settingsStore';
import { useUpdaterStore } from '../stores/updaterStore';

const user = userEvent.setup();

const mockInstall = (outcome: 'installed' | 'pending' | { error: string }) => {
  const fallback = vi.mocked(invoke).getMockImplementation();
  vi.mocked(invoke).mockImplementation(async (command, ...rest) => {
    if (command !== 'install_update') {
      return fallback?.(command, ...rest);
    }
    if (outcome === 'pending') {
      return new Promise(() => {});
    }
    if (outcome !== 'installed') {
      throw outcome.error;
    }
    return {
      installed: true,
      version: '2.0.0',
      downloadedBytes: 1000,
      packageBytes: 1000,
    };
  });
};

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
    mockInstall(installError ? { error: installError } : 'installed');
    return { version } as unknown as Update;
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
    mockInstall(
      options?.downloadBehavior === 'pending' ? 'pending' : 'installed',
    );

    useUpdaterStore.setState({
      isUpdateAvailable: true,
      updateInfo: { version: '2.0.0' } as unknown as Update,
    });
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
