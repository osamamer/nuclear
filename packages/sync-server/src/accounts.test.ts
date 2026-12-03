import { startTestServer } from './testClient.ts';
import type { TestServer } from './testClient.ts';

const login = {
  username: 'osama',
  password: 'correct horse',
  deviceName: 'Phone',
  platform: 'mobile',
};

describe('Accounts', () => {
  let server: TestServer;

  beforeEach(async () => {
    server = await startTestServer();
  });
  afterEach(() => server.stop());

  it('needs a valid invite code, and uses each code once', async () => {
    const inviteCode = server.invite();
    const register = (username: string, code: string) =>
      server.call('POST', '/auth/register', {
        body: { ...login, username, inviteCode: code },
      });

    expect((await register('osama', 'WRONG')).body.error).toBe(
      'invalid_invite',
    );
    expect((await register('osama', inviteCode.toLowerCase())).status).toBe(
      200,
    );
    expect((await register('friend', inviteCode)).body.error).toBe(
      'invalid_invite',
    );
  });

  it('does not allow two usernames that differ only in case', async () => {
    await server.register('desktop', 'osama');
    const { body } = await server.call('POST', '/auth/register', {
      body: { ...login, username: 'OSAMA', inviteCode: server.invite() },
    });
    expect(body.error).toBe('username_taken');
  });

  it('lets only the first account invite people', async () => {
    const first = await server.register('desktop', 'osama');
    const { body: invite } = await first.call('POST', '/invites');
    const friend = await server.register('mobile', 'friend', invite.code);

    expect((await friend.call('GET', '/account')).body.username).toBe('friend');
    expect((await friend.call('POST', '/invites')).body.error).toBe(
      'admin_only',
    );
  });

  it('rejects wrong passwords and then slows down guessing', async () => {
    await server.register();
    const guess = () =>
      server.call('POST', '/auth/login', {
        body: { ...login, password: 'wrong' },
      });
    expect((await guess()).body.error).toBe('invalid_credentials');
    await Promise.all(Array.from({ length: 9 }, guess));
    expect((await guess()).status).toBe(429);
  });

  it('signs out a removed device', async () => {
    const desktop = await server.register('desktop');
    const phone = await server.login('mobile');
    const { body } = await desktop.call('GET', '/account');
    const listed = body.devices.find(
      (device: { platform: string }) => device.platform === 'mobile',
    );

    await desktop.call('DELETE', `/devices/${listed.id}`);

    expect((await phone.call('GET', '/account')).body.error).toBe('signed_out');
    expect((await desktop.call('GET', '/account')).body.devices).toHaveLength(
      1,
    );
  });

  it('changes the password and signs out the other devices', async () => {
    const desktop = await server.register('desktop');
    const phone = await server.login('mobile');
    await desktop.call('POST', '/account/password', {
      currentPassword: 'correct horse',
      newPassword: 'battery staple',
    });

    expect((await phone.call('GET', '/account')).status).toBe(401);
    expect((await desktop.call('GET', '/account')).status).toBe(200);
    expect(
      (await server.call('POST', '/auth/login', { body: login })).status,
    ).toBe(401);
  });

  it('deletes the account only with the password', async () => {
    const desktop = await server.register();
    expect(
      (await desktop.call('POST', '/account/delete', { password: 'no' })).body
        .error,
    ).toBe('wrong_password');
    await desktop.call('POST', '/account/delete', {
      password: 'correct horse',
    });
    expect((await desktop.call('GET', '/account')).status).toBe(401);
  });
});
