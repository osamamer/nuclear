import type { AddressInfo } from 'node:net';

import { Accounts } from './accounts.ts';
import { openDatabase } from './database.ts';
import type { MusicCatalog } from './deezer.ts';
import { createSyncServer } from './httpServer.ts';
import type { Platform } from './schemas.ts';

type Json = Record<string, unknown>;
type AnyJson = ReturnType<typeof JSON.parse>;

export const emptyCatalog: MusicCatalog = {
  findArtist: async () => null,
  relatedArtists: async () => [],
  topTracks: async () => [],
};

export const startTestServer = async (catalog = emptyCatalog) => {
  const database = openDatabase(':memory:');
  const accounts = new Accounts(database);
  const server = createSyncServer({
    database,
    port: 4780,
    catalog,
    random: () => 0.5,
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  const call = async <Body = AnyJson>(
    method: string,
    path: string,
    options: { token?: string; body?: unknown } = {},
  ): Promise<{ status: number; body: Body }> => {
    const response = await fetch(`http://127.0.0.1:${port}/v1${path}`, {
      method,
      headers: options.token
        ? { Authorization: `Bearer ${options.token}` }
        : {},
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    return { status: response.status, body: (await response.json()) as Body };
  };

  const deviceFor = (token: string) => ({
    token,
    call: (method: string, path: string, body?: unknown) =>
      call(method, path, { token, body }),
    push: (body: Json) => call('POST', '/push', { token, body }),
    changes: (since = 0, query = '') =>
      call('GET', `/changes?since=${since}${query}`, { token }),
  });

  return {
    call,
    invite: () => accounts.createInvite().code,
    register: async (
      platform: Platform = 'desktop',
      username = 'osama',
      inviteCode = accounts.createInvite().code,
    ) => {
      const { body } = await call('POST', '/auth/register', {
        body: {
          username,
          password: 'correct horse',
          deviceName: platform,
          platform,
          inviteCode,
        },
      });
      return deviceFor(body.token);
    },
    login: async (platform: Platform, username = 'osama') => {
      const { body } = await call('POST', '/auth/login', {
        body: {
          username,
          password: 'correct horse',
          deviceName: platform,
          platform,
        },
      });
      return deviceFor(body.token);
    },
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
};

export type TestServer = Awaited<ReturnType<typeof startTestServer>>;
