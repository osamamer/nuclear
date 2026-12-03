import { waitFor } from '@testing-library/react';

import { useAccountStore } from '../../stores/accountStore';
import { TauriCommandMocks } from '../../test/utils/commandMocks';
import type { SyncTestServer } from '../../test/utils/syncTestServer';
import { startSyncTestServer } from '../../test/utils/syncTestServer';
import { createAccountWrapper } from './Account.test-wrapper';

const mocks = vi.hoisted(() => ({
  commands: undefined as TauriCommandMocks | undefined,
}));

vi.mock('../../services/tauri/bindings', async () => {
  const { TauriCommandMocks: Mocks } =
    await import('../../test/utils/commandMocks');
  mocks.commands = new Mocks();
  return mocks.commands.moduleFactory();
});

vi.mock('@tauri-apps/api/core', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  invoke: async (
    command: string,
    { request }: { request: RequestInit & { url: string } },
  ) => {
    if (command !== 'http_fetch') {
      return undefined;
    }
    const response = await fetch(request.url, request);
    return {
      status: response.status,
      headers: {},
      body: await response.text(),
    };
  },
}));

describe('Account', () => {
  let server: SyncTestServer;
  let wrapper: ReturnType<typeof createAccountWrapper>;

  beforeEach(async () => {
    wrapper = createAccountWrapper(mocks.commands!);
    wrapper.init();
    server = await startSyncTestServer();
  });
  afterEach(async () => {
    useAccountStore.setState({ session: null });
    await server.stop();
  });

  it('explains a wrong password and an unreachable server', async () => {
    await server.register('mobile');
    await wrapper.mount();
    await wrapper.signIn({ serverUrl: server.url, password: 'wrong one' });
    expect(await wrapper.findError()).toHaveTextContent(
      'Wrong username or password.',
    );
    await wrapper.signIn({ serverUrl: 'http://127.0.0.1:1' });
    await waitFor(async () =>
      expect(await wrapper.findError()).toHaveTextContent(
        "Can't reach the sync server",
      ),
    );
  });

  it('creates an account, syncs, invites someone and signs out', async () => {
    await wrapper.mount();
    await wrapper.createAccount(server.url, server.inviteCode);

    expect(await wrapper.findSynced()).toBeInTheDocument();
    expect(await wrapper.findDevices()).toHaveLength(1);
    expect(await wrapper.createInvite()).toHaveTextContent(
      /^\w{4}-\w{4}-\w{4}$/,
    );

    await wrapper.signOut();
    expect(await wrapper.findSignInForm()).toBeInTheDocument();
  });

  it('shows plays from the phone and lets you adjust your taste', async () => {
    const { token } = await server.register('mobile');
    await server.call(
      'POST',
      '/push',
      {
        plays: [
          {
            id: '1',
            title: 'Creep',
            artists: ['Radiohead'],
            startedAt: Date.now(),
            msPlayed: 200_000,
            endReason: 'finished',
          },
        ],
      },
      token,
    );
    await wrapper.mount();
    await wrapper.signIn({ serverUrl: server.url });
    const plays = await wrapper.findCount('play');
    expect(plays.getByText('1')).toBeInTheDocument();

    await wrapper.openTaste();
    await wrapper.chooseForArtist('Radiohead', 'More');
    expect(await wrapper.findChoice('Radiohead', 'More')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
