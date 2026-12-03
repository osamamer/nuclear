import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

type Json = ReturnType<typeof JSON.parse>;

const SERVER_ENTRY = path.resolve(
  __dirname,
  '../../../../sync-server/src/main.ts',
);

const freePort = () =>
  new Promise<number>((resolve) => {
    const probe = createServer();
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });

export const startSyncTestServer = async () => {
  const port = await freePort();
  const dataDir = mkdtempSync(path.join(tmpdir(), 'nuclear-sync-test-'));
  const child = spawn('node', [SERVER_ENTRY, 'serve'], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      NODE_NO_WARNINGS: '1',
      DATA_DIR: dataDir,
      PORT: String(port),
      HOST: '127.0.0.1',
    },
  });
  let output = '';
  child.stderr.on('data', (chunk) => (output += chunk));
  await new Promise<void>((resolve, reject) => {
    child.stdout.on('data', (chunk) => {
      output += chunk;
      if (output.includes('is listening')) {
        resolve();
      }
    });
    child.on('exit', () => reject(new Error(output)));
  });
  const inviteCode = output.match(/invite code: (\S+)/)![1];
  const url = `http://127.0.0.1:${port}`;

  const call = async (
    method: string,
    endpoint: string,
    body?: unknown,
    token?: string,
  ): Promise<Json> => {
    const response = await fetch(`${url}/v1${endpoint}`, {
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await response.json();
    if (!response.ok) {
      throw new Error(JSON.stringify(json));
    }
    return json;
  };

  const credentials = (platform: string) => ({
    username: 'osama',
    password: 'correct horse',
    deviceName: platform,
    platform,
  });

  return {
    url,
    inviteCode,
    call,
    register: (platform: string): Promise<Json> =>
      call('POST', '/auth/register', { ...credentials(platform), inviteCode }),
    login: (platform: string): Promise<Json> =>
      call('POST', '/auth/login', credentials(platform)),
    stop: async () => {
      child.removeAllListeners('exit');
      const exited = new Promise((resolve) => child.on('exit', resolve));
      child.kill('SIGKILL');
      await exited;
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
};

export type SyncTestServer = Awaited<ReturnType<typeof startSyncTestServer>>;
