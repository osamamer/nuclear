import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { z } from 'zod';

import { inTransaction } from './database.ts';
import { ApiError } from './errors.ts';
import type { loginSchema, Platform, registerSchema } from './schemas.ts';

const INVITE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const LAST_SEEN_INTERVAL_MS = 60 * 1000;
const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export type Session = {
  userId: string;
  username: string;
  isAdmin: boolean;
  deviceId: string;
  platform: Platform;
};

type UserRow = {
  id: string;
  username: string;
  password_hash: string;
  is_admin: number;
};

const deriveKey = (password: string, salt: Buffer): Promise<Buffer> =>
  new Promise((resolve, reject) =>
    scrypt(password, salt, KEY_LENGTH, SCRYPT_OPTIONS, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );

const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return `${salt.toString('base64')}:${key.toString('base64')}`;
};

const verifyPassword = async (
  password: string,
  stored: string,
): Promise<boolean> => {
  const [salt, expected] = stored
    .split(':')
    .map((part) => Buffer.from(part, 'base64'));
  return timingSafeEqual(await deriveKey(password, salt), expected);
};

const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

const usernameKey = (username: string): string =>
  username.normalize('NFKC').toLowerCase();

const newInviteCode = (): string => {
  const letters = [...randomBytes(12)].map(
    (byte) => INVITE_ALPHABET[byte % INVITE_ALPHABET.length],
  );
  return [0, 4, 8]
    .map((start) => letters.slice(start, start + 4).join(''))
    .join('-');
};

export class Accounts {
  readonly #database: DatabaseSync;
  readonly #attempts = new Map<string, number[]>();
  #unknownUserHash: Promise<string> | undefined;

  constructor(database: DatabaseSync) {
    this.#database = database;
  }

  hasUsers(): boolean {
    return Boolean(this.#database.prepare('SELECT 1 FROM users LIMIT 1').get());
  }

  createInvite(): { code: string; expiresAt: number } {
    const code = newInviteCode();
    const now = Date.now();
    const expiresAt = now + INVITE_LIFETIME_MS;
    this.#database.prepare('DELETE FROM invites WHERE expires_at < ?').run(now);
    this.#database
      .prepare(
        'INSERT INTO invites (code, created_at, expires_at) VALUES (?, ?, ?)',
      )
      .run(code, now, expiresAt);
    return { code, expiresAt };
  }

  async register(request: z.infer<typeof registerSchema>, address: string) {
    this.#checkAttempts(`register:${address}`);
    const passwordHash = await hashPassword(request.password);
    const code = request.inviteCode.toUpperCase();
    const userId = randomUUID();

    return inTransaction(this.#database, () => {
      const invite = this.#database
        .prepare('SELECT code FROM invites WHERE code = ? AND expires_at > ?')
        .get(code, Date.now());
      if (!invite) {
        this.#recordAttempt(`register:${address}`);
        throw new ApiError(
          403,
          'invalid_invite',
          'This invite code is not valid or has expired',
        );
      }
      const taken = this.#database
        .prepare('SELECT 1 FROM users WHERE username_key = ?')
        .get(usernameKey(request.username));
      if (taken) {
        throw new ApiError(409, 'username_taken', 'This username is taken');
      }
      const isAdmin = !this.hasUsers();
      this.#database.prepare('DELETE FROM invites WHERE code = ?').run(code);
      this.#database
        .prepare(
          'INSERT INTO users (id, username, username_key, password_hash, is_admin, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .run(
          userId,
          request.username,
          usernameKey(request.username),
          passwordHash,
          isAdmin ? 1 : 0,
          Date.now(),
        );
      return this.#openSession(
        { id: userId, username: request.username, is_admin: isAdmin ? 1 : 0 },
        request,
      );
    });
  }

  async login(request: z.infer<typeof loginSchema>, address: string) {
    const attemptKey = `login:${address}:${usernameKey(request.username)}`;
    this.#checkAttempts(attemptKey);
    const user = this.#database
      .prepare('SELECT * FROM users WHERE username_key = ?')
      .get(usernameKey(request.username)) as UserRow | undefined;

    this.#unknownUserHash ??= hashPassword(randomUUID());
    const storedHash = user?.password_hash ?? (await this.#unknownUserHash);
    const isCorrect = await verifyPassword(request.password, storedHash);
    if (!user || !isCorrect) {
      this.#recordAttempt(attemptKey);
      throw new ApiError(
        401,
        'invalid_credentials',
        'Wrong username or password',
      );
    }
    this.#attempts.delete(attemptKey);
    return this.#openSession(user, request);
  }

  authenticate(token: string | undefined): Session {
    const row = token
      ? (this.#database
          .prepare(
            `SELECT devices.id AS device_id, devices.platform, devices.last_seen_at,
                    users.id AS user_id, users.username, users.is_admin
             FROM devices JOIN users ON users.id = devices.user_id
             WHERE devices.token_hash = ?`,
          )
          .get(hashToken(token)) as
          | {
              device_id: string;
              platform: Platform;
              last_seen_at: number;
              user_id: string;
              username: string;
              is_admin: number;
            }
          | undefined)
      : undefined;
    if (!row) {
      throw new ApiError(401, 'signed_out', 'This device is signed out');
    }
    const now = Date.now();
    if (now - row.last_seen_at > LAST_SEEN_INTERVAL_MS) {
      this.#database
        .prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?')
        .run(now, row.device_id);
    }
    return {
      userId: row.user_id,
      username: row.username,
      isAdmin: row.is_admin === 1,
      deviceId: row.device_id,
      platform: row.platform,
    };
  }

  devices(session: Session) {
    return this.#database
      .prepare(
        'SELECT id, name, platform, created_at, last_seen_at FROM devices WHERE user_id = ? ORDER BY last_seen_at DESC',
      )
      .all(session.userId)
      .map((row) => ({
        id: row.id as string,
        name: row.name as string,
        platform: row.platform as Platform,
        createdAt: row.created_at as number,
        lastSeenAt: row.last_seen_at as number,
        isCurrent: row.id === session.deviceId,
      }));
  }

  removeDevice(session: Session, deviceId: string): void {
    const { changes } = this.#database
      .prepare('DELETE FROM devices WHERE id = ? AND user_id = ?')
      .run(deviceId, session.userId);
    if (changes === 0) {
      throw new ApiError(404, 'not_found', 'This device does not exist');
    }
  }

  async changePassword(
    session: Session,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    await this.#requirePassword(session, currentPassword);
    const passwordHash = await hashPassword(newPassword);
    inTransaction(this.#database, () => {
      this.#database
        .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
        .run(passwordHash, session.userId);
      this.#database
        .prepare('DELETE FROM devices WHERE user_id = ? AND id <> ?')
        .run(session.userId, session.deviceId);
    });
  }

  async resetPassword(username: string, newPassword: string): Promise<void> {
    const passwordHash = await hashPassword(newPassword);
    const user = this.#database
      .prepare(
        'UPDATE users SET password_hash = ? WHERE username_key = ? RETURNING id',
      )
      .get(passwordHash, usernameKey(username)) as { id: string } | undefined;
    if (!user) {
      throw new Error(`There is no user called ${username}`);
    }
    this.#database
      .prepare('DELETE FROM devices WHERE user_id = ?')
      .run(user.id);
  }

  async deleteAccount(session: Session, password: string): Promise<void> {
    await this.#requirePassword(session, password);
    inTransaction(this.#database, () => {
      this.#database
        .prepare('DELETE FROM users WHERE id = ?')
        .run(session.userId);
      this.#database
        .prepare('DELETE FROM cache WHERE key = ?')
        .run(`suggestions:${session.userId}`);
      if (session.isAdmin) {
        this.#database
          .prepare(
            'UPDATE users SET is_admin = 1 WHERE id = (SELECT id FROM users ORDER BY created_at LIMIT 1)',
          )
          .run();
      }
    });
  }

  #openSession(
    user: Pick<UserRow, 'id' | 'username' | 'is_admin'>,
    device: { deviceName: string; platform: Platform },
  ) {
    const token = randomBytes(32).toString('base64url');
    const deviceId = randomUUID();
    const now = Date.now();
    this.#database
      .prepare(
        'INSERT INTO devices (id, user_id, name, platform, token_hash, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        deviceId,
        user.id,
        device.deviceName,
        device.platform,
        hashToken(token),
        now,
        now,
      );
    return {
      token,
      deviceId,
      userId: user.id,
      username: user.username,
      isAdmin: user.is_admin === 1,
    };
  }

  async #requirePassword(session: Session, password: string): Promise<void> {
    const attemptKey = `password:${session.userId}`;
    this.#checkAttempts(attemptKey);
    const user = this.#database
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(session.userId) as { password_hash: string };
    if (!(await verifyPassword(password, user.password_hash))) {
      this.#recordAttempt(attemptKey);
      throw new ApiError(403, 'wrong_password', 'Wrong password');
    }
  }

  #checkAttempts(key: string): void {
    const recent = (this.#attempts.get(key) ?? []).filter(
      (at) => Date.now() - at < ATTEMPT_WINDOW_MS,
    );
    if (recent.length === 0) {
      this.#attempts.delete(key);
      return;
    }
    this.#attempts.set(key, recent);
    if (recent.length >= MAX_ATTEMPTS) {
      throw new ApiError(
        429,
        'too_many_attempts',
        'Too many attempts. Try again in 15 minutes',
      );
    }
  }

  #recordAttempt(key: string): void {
    this.#attempts.set(key, [...(this.#attempts.get(key) ?? []), Date.now()]);
  }
}
