import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory, createRouter } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import App from '../../App';
import { routeTree } from '../../routeTree.gen';
import { useAccountStore } from '../../stores/accountStore';
import { useFavoritesStore } from '../../stores/favoritesStore';
import { usePlaylistStore } from '../../stores/playlistStore';
import { useStreamVerificationStore } from '../../stores/streamVerificationStore';
import type { TauriCommandMocks } from '../../test/utils/commandMocks';
import { ok } from '../../test/utils/commandMocks';
import { resetInMemoryTauriStore } from '../../test/utils/inMemoryTauriStore';

const user = userEvent.setup();

const fill = async (label: string, value: string) => {
  const input = screen.getByLabelText(label);
  await user.clear(input);
  await user.type(input, value);
};

export const createAccountWrapper = (commandMocks: TauriCommandMocks) => ({
  init() {
    commandMocks.reset();
    resetInMemoryTauriStore();
    usePlaylistStore.setState({
      index: [],
      playlists: new Map(),
      loaded: true,
    });
    useFavoritesStore.setState({ loaded: true });
    useStreamVerificationStore.setState({ loaded: true });
    useAccountStore.setState({
      session: null,
      status: { phase: 'idle' },
      lastSyncedAt: null,
      preferences: {},
    });
    commandMocks.command('historyResetSync').mockResolvedValue(ok(null));
    commandMocks
      .command('historyPendingPlays')
      .mockResolvedValue(ok({ plays: [], deletedPlayIds: [] }));
    commandMocks.command('historyApplyRemotePlays').mockResolvedValue(ok(null));
  },

  async mount() {
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ['/account'] }),
    });
    render(
      <App
        routerProp={router}
        queryClientProp={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      />,
    );
    await screen.findByTestId('account-view');
  },

  async signIn({
    serverUrl,
    username = 'osama',
    password = 'correct horse',
  }: {
    serverUrl: string;
    username?: string;
    password?: string;
  }) {
    await fill('Sync server', serverUrl);
    await fill('Username', username);
    await fill('Password', password);
    await user.click(screen.getByTestId('account-submit'));
  },

  async createAccount(serverUrl: string, inviteCode: string) {
    await user.click(screen.getByRole('radio', { name: 'Create account' }));
    await fill('Invite code', inviteCode);
    await this.signIn({ serverUrl });
  },

  async openTaste() {
    await user.click(await screen.findByRole('radio', { name: 'Taste' }));
  },

  async chooseForArtist(artist: string, choice: 'More' | 'Less' | 'Never') {
    await user.click(
      await screen.findByRole('button', { name: `${choice}: ${artist}` }),
    );
  },

  async signOut() {
    await user.click(await screen.findByTestId('account-sign-out'));
  },

  async createInvite() {
    await user.click(
      await screen.findByRole('button', { name: 'Create invite code' }),
    );
    return screen.findByTestId('account-invite-code');
  },

  findError: () => screen.findByRole('alert'),
  findDevices: () => screen.findAllByTestId('account-device'),
  findSignInForm: () => screen.findByTestId('account-submit'),
  findSynced: () => screen.findByText(/Last synced/),
  async findCount(name: string) {
    return within(await screen.findByTestId(`account-count-${name}`));
  },
  async findChoice(artist: string, choice: string) {
    return screen.findByRole('button', { name: `${choice}: ${artist}` });
  },
});
