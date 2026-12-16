import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import type { DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import { z } from 'zod';

import { Accounts } from './accounts.ts';
import type { Session } from './accounts.ts';
import { Cache } from './cache.ts';
import { CATALOG_MAX_AGE_MS, DeezerCatalog } from './deezer.ts';
import type { MusicCatalog } from './deezer.ts';
import { ApiError } from './errors.ts';
import {
  changePasswordSchema,
  deleteAccountSchema,
  loginSchema,
  pushSchema,
  registerSchema,
} from './schemas.ts';
import { SuggestionEngine } from './suggestions.ts';
import { SyncStore } from './syncStore.ts';
import { buildTaste } from './taste.ts';

const SMALL_BODY_BYTES = 64 * 1024;
const SYNC_BODY_BYTES = 64 * 1024 * 1024;
const GZIP_MINIMUM_BYTES = 1024;
const TASTE_LIMIT = 80;
const TASTE_TRACK_LIMIT = 400;

type RequestContext = {
  url: URL;
  address: string;
  params: string[];
  body: () => Promise<unknown>;
};

type SessionContext = RequestContext & { session: Session };

type Route = {
  method: string;
  pattern: RegExp;
  handle: (context: RequestContext, token: string | undefined) => unknown;
};

const readBody = async (
  request: IncomingMessage,
  limit: number,
): Promise<unknown> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > limit) {
      throw new ApiError(413, 'too_large', 'The request is too large');
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw new ApiError(400, 'invalid_request', 'The request is not valid JSON');
  }
};

const bearerToken = (request: IncomingMessage): string | undefined =>
  request.headers.authorization?.match(/^Bearer (.+)$/)?.[1];

const send = (
  request: IncomingMessage,
  response: ServerResponse,
  status: number,
  body: unknown,
): void => {
  const json = Buffer.from(JSON.stringify(body));
  const usesGzip =
    json.length > GZIP_MINIMUM_BYTES &&
    String(request.headers['accept-encoding'] ?? '').includes('gzip');
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(usesGzip ? { 'Content-Encoding': 'gzip' } : {}),
  });
  response.end(usesGzip ? gzipSync(json) : json);
};

const toErrorResponse = (
  error: unknown,
): { status: number; body: Record<string, unknown> } => {
  if (error instanceof ApiError) {
    return {
      status: error.status,
      body: { error: error.code, message: error.message, ...error.details },
    };
  }
  if (error instanceof z.ZodError) {
    const [issue] = error.issues;
    return {
      status: 400,
      body: {
        error: 'invalid_request',
        message: `${issue.path.join('.')}: ${issue.message}`,
      },
    };
  }
  console.error(error);
  return {
    status: 500,
    body: { error: 'internal', message: 'The sync server had a problem' },
  };
};

const lanAddresses = (): string[] =>
  Object.entries(networkInterfaces())
    .filter(([name]) => !/^(docker|br-|veth|virbr|lo)/.test(name))
    .flatMap(([, addresses]) => addresses ?? [])
    .filter((address) => address.family === 'IPv4' && !address.internal)
    .map((address) => address.address);

export type SyncServerOptions = {
  database: DatabaseSync;
  port: number;
  catalog?: MusicCatalog;
  random?: () => number;
  trustProxy?: boolean;
};

const clientAddress = (request: IncomingMessage, trustProxy: boolean) => {
  const forwarded = request.headers['x-forwarded-for'];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)
    ?.split(',')[0]
    ?.trim();
  return trustProxy && first ? first : (request.socket.remoteAddress ?? '');
};

export const createSyncServer = ({
  database,
  port,
  catalog,
  random,
  trustProxy = false,
}: SyncServerOptions): Server => {
  const accounts = new Accounts(database);
  const store = new SyncStore(database);
  const cache = new Cache(database);
  cache.prune(CATALOG_MAX_AGE_MS);
  const suggestions = new SuggestionEngine(
    store,
    catalog ?? new DeezerCatalog(cache),
    cache,
    random,
  );

  const open = (
    method: string,
    pattern: RegExp,
    handle: (context: RequestContext) => unknown,
  ): Route => ({ method, pattern, handle });

  const signedIn = (
    method: string,
    pattern: RegExp,
    handle: (context: SessionContext) => unknown,
  ): Route => ({
    method,
    pattern,
    handle: (context, token) =>
      handle({ ...context, session: accounts.authenticate(token) }),
  });

  const routes: Route[] = [
    open('GET', /^\/v1\/health$/, () => ({
      service: 'nuclear-sync',
      version: 1,
    })),
    open('POST', /^\/v1\/auth\/register$/, async ({ body, address }) =>
      accounts.register(registerSchema.parse(await body()), address),
    ),
    open('POST', /^\/v1\/auth\/login$/, async ({ body, address }) =>
      accounts.login(loginSchema.parse(await body()), address),
    ),
    signedIn('POST', /^\/v1\/auth\/logout$/, ({ session }) => {
      accounts.removeDevice(session, session.deviceId);
      return { ok: true };
    }),
    signedIn('GET', /^\/v1\/account$/, ({ session }) => ({
      username: session.username,
      isAdmin: session.isAdmin,
      devices: accounts.devices(session),
      counts: store.counts(session.userId),
      addresses: lanAddresses().map((address) => `http://${address}:${port}`),
    })),
    signedIn('POST', /^\/v1\/account\/password$/, async ({ session, body }) => {
      const request = changePasswordSchema.parse(await body());
      await accounts.changePassword(
        session,
        request.currentPassword,
        request.newPassword,
      );
      return { ok: true };
    }),
    signedIn('POST', /^\/v1\/account\/delete$/, async ({ session, body }) => {
      const request = deleteAccountSchema.parse(await body());
      await accounts.deleteAccount(session, request.password);
      return { ok: true };
    }),
    signedIn('DELETE', /^\/v1\/devices\/([^/]+)$/, ({ session, params }) => {
      accounts.removeDevice(session, params[0]);
      return { ok: true };
    }),
    signedIn('POST', /^\/v1\/invites$/, ({ session }) => {
      if (!session.isAdmin) {
        throw new ApiError(
          403,
          'admin_only',
          'Only the first account can invite people',
        );
      }
      return accounts.createInvite();
    }),
    signedIn('POST', /^\/v1\/push$/, async ({ session, body }) => ({
      results: store.push(session, pushSchema.parse(await body())),
    })),
    signedIn('GET', /^\/v1\/changes$/, ({ session, url }) =>
      store.changes(
        session,
        z.coerce
          .number()
          .int()
          .min(0)
          .parse(url.searchParams.get('since') ?? 0),
        url.searchParams.get('full') === '1',
      ),
    ),
    signedIn('GET', /^\/v1\/taste$/, ({ session }) => {
      const taste = buildTaste(store, session.userId);
      return {
        artists: taste.artists.filter(
          (artist, index) => index < TASTE_LIMIT || artist.preference,
        ),
        tracks: taste.tracks.slice(0, TASTE_TRACK_LIMIT),
      };
    }),
    signedIn('GET', /^\/v1\/suggestions$/, ({ session, url }) =>
      suggestions.forUser(
        session.userId,
        url.searchParams.get('refresh') === '1',
      ),
    ),
  ];

  return createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const route = routes.find(
      (candidate) =>
        candidate.method === request.method &&
        candidate.pattern.test(url.pathname),
    );
    const answer = async () => {
      if (!route) {
        throw new ApiError(404, 'not_found', 'There is nothing here');
      }
      const isSync = url.pathname === '/v1/push';
      if (isSync) {
        accounts.authenticate(bearerToken(request));
      }
      return route.handle(
        {
          url,
          address: clientAddress(request, trustProxy),
          params: (url.pathname.match(route.pattern) ?? [])
            .slice(1)
            .map(decodeURIComponent),
          body: () =>
            readBody(request, isSync ? SYNC_BODY_BYTES : SMALL_BODY_BYTES),
        },
        bearerToken(request),
      );
    };
    answer().then(
      (body) => send(request, response, 200, body),
      (error: unknown) => {
        const { status, body } = toErrorResponse(error);
        send(request, response, status, body);
      },
    );
  });
};
