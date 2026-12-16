import { z } from 'zod';

import { httpHost } from '../services/httpHost';

const REQUEST_TIMEOUT_MS = 90_000;

export const SYNC_COLLECTIONS = [
  'playlist',
  'favoriteTrack',
  'favoriteAlbum',
  'favoriteArtist',
  'block',
  'version',
  'taste',
] as const;

export type SyncCollection = (typeof SYNC_COLLECTIONS)[number];

export type TasteChoice = 'more' | 'less' | 'never';

export type TastePreference = {
  kind: 'artist' | 'track';
  artist: string;
  title?: string;
  preference: TasteChoice;
};

const sessionSchema = z.object({
  token: z.string(),
  deviceId: z.string(),
  userId: z.string(),
  username: z.string(),
  isAdmin: z.boolean(),
});

const platformSchema = z.enum(['desktop', 'mobile']);

const accountSchema = z.object({
  username: z.string(),
  isAdmin: z.boolean(),
  devices: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      platform: platformSchema,
      lastSeenAt: z.number(),
      isCurrent: z.boolean(),
    }),
  ),
  counts: z.record(z.string(), z.number()),
  addresses: z.array(z.string()),
});

export type AccountDetails = z.infer<typeof accountSchema>;

const pushResultSchema = z.object({
  collection: z.enum(SYNC_COLLECTIONS),
  id: z.string(),
  rev: z.number(),
  status: z.enum(['applied', 'unchanged', 'merged', 'kept']),
  data: z.unknown().optional(),
});

export type PushResult = z.infer<typeof pushResultSchema>;

const playSchema = z.object({
  id: z.string(),
  title: z.string(),
  artists: z.array(z.string()),
  albumTitle: z.string().nullable().default(null),
  durationMs: z.number().nullable().default(null),
  artworkUrl: z.string().nullable().default(null),
  provider: z.string().nullable().default(null),
  providerId: z.string().nullable().default(null),
  startedAt: z.number(),
  msPlayed: z.number(),
  endReason: z
    .enum(['finished', 'skipped', 'stopped'])
    .nullable()
    .default(null),
  endPositionMs: z.number().nullable().default(null),
});

export type SyncPlay = z.infer<typeof playSchema>;

const changesSchema = z.object({
  cursor: z.number(),
  hasMore: z.boolean(),
  records: z.array(
    z.object({
      collection: z.enum(SYNC_COLLECTIONS),
      id: z.string(),
      rev: z.number(),
      originPlatform: platformSchema,
      data: z.unknown(),
    }),
  ),
  plays: z.array(z.object({ id: z.string(), play: playSchema.nullable() })),
});

export type Changes = z.infer<typeof changesSchema>;
export type ChangedRecord = Changes['records'][number];

const tasteSchema = z.object({
  artists: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      weight: z.number(),
      plays: z.number(),
      sources: z.array(z.enum(['history', 'playlists', 'favorites'])),
      preference: z.enum(['more', 'less', 'never']).nullable(),
    }),
  ),
  tracks: z
    .array(
      z.object({
        title: z.string(),
        artists: z.array(z.string()),
        artworkUrl: z.string().nullable(),
        plays: z.number(),
      }),
    )
    .default([]),
});

export type AccountTaste = z.infer<typeof tasteSchema>;

const suggestedTrackSchema = z.object({
  title: z.string(),
  artists: z.array(z.string()),
  albumTitle: z.string().nullable(),
  durationMs: z.number().nullable(),
  artworkUrl: z.string().nullable(),
  provider: z.string().nullable(),
  providerId: z.string().nullable(),
  because: z.array(z.string()),
});

export type SuggestedTrack = z.infer<typeof suggestedTrackSchema>;

const suggestionsSchema = z.object({
  generatedAt: z.number(),
  isCatalogAvailable: z.boolean(),
  madeForYou: z.array(suggestedTrackSchema),
  becauseYouListen: z.array(
    z.object({ artist: z.string(), tracks: z.array(suggestedTrackSchema) }),
  ),
  newArtists: z.array(
    z.object({
      name: z.string(),
      imageUrl: z.string().nullable(),
      because: z.array(z.string()),
    }),
  ),
  forgotten: z.array(suggestedTrackSchema),
});

export type AccountSuggestions = z.infer<typeof suggestionsSchema>;

const errorSchema = z.object({
  error: z.string(),
  message: z.string(),
  collection: z.enum(SYNC_COLLECTIONS).optional(),
  count: z.number().optional(),
});

const doneSchema = z.object({ ok: z.literal(true) });

export class SyncServerError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly collection?: SyncCollection,
    readonly count?: number,
  ) {
    super(message);
  }
}

export type PushRequest = {
  records?: {
    collection: SyncCollection;
    id: string;
    baseRev: number;
    data: unknown;
  }[];
  plays?: SyncPlay[];
  deletedPlayIds?: string[];
  confirmMassDelete?: boolean;
};

export type Credentials = {
  username: string;
  password: string;
  deviceName: string;
};

const withTimeout = <Result>(work: Promise<Result>): Promise<Result> => {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new SyncServerError('unreachable', 'Timed out')),
      REQUEST_TIMEOUT_MS,
    );
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
};

export const normalizeServerUrl = (value: string): string => {
  const trimmed = value.trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
};

export class SyncServerApi {
  readonly #baseUrl: string;
  readonly #token: string | undefined;

  constructor(baseUrl: string, token?: string) {
    this.#baseUrl = baseUrl;
    this.#token = token;
  }

  login(credentials: Credentials) {
    return this.#request('POST', '/auth/login', sessionSchema, {
      ...credentials,
      platform: 'desktop',
    });
  }

  register(credentials: Credentials & { inviteCode: string }) {
    return this.#request('POST', '/auth/register', sessionSchema, {
      ...credentials,
      platform: 'desktop',
    });
  }

  logout() {
    return this.#request('POST', '/auth/logout', doneSchema, {});
  }

  account() {
    return this.#request('GET', '/account', accountSchema);
  }

  changePassword(currentPassword: string, newPassword: string) {
    return this.#request('POST', '/account/password', doneSchema, {
      currentPassword,
      newPassword,
    });
  }

  deleteAccount(password: string) {
    return this.#request('POST', '/account/delete', doneSchema, { password });
  }

  removeDevice(deviceId: string) {
    return this.#request('DELETE', `/devices/${deviceId}`, doneSchema);
  }

  createInvite() {
    return this.#request(
      'POST',
      '/invites',
      z.object({ code: z.string(), expiresAt: z.number() }),
      {},
    );
  }

  async push(request: PushRequest): Promise<PushResult[]> {
    const { results } = await this.#request(
      'POST',
      '/push',
      z.object({ results: z.array(pushResultSchema) }),
      request,
    );
    return results;
  }

  changes(since: number, includeOwn: boolean) {
    return this.#request(
      'GET',
      `/changes?since=${since}${includeOwn ? '&full=1' : ''}`,
      changesSchema,
    );
  }

  taste() {
    return this.#request('GET', '/taste', tasteSchema);
  }

  suggestions(refresh: boolean) {
    return this.#request(
      'GET',
      `/suggestions${refresh ? '?refresh=1' : ''}`,
      suggestionsSchema,
    );
  }

  async #request<Schema extends z.ZodType>(
    method: string,
    path: string,
    schema: Schema,
    body?: unknown,
  ): Promise<z.output<Schema>> {
    const response = await withTimeout(
      httpHost.fetch(`${this.#baseUrl}/v1${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(this.#token ? { Authorization: `Bearer ${this.#token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    ).catch((error: unknown) => {
      throw new SyncServerError('unreachable', String(error));
    });

    const json = parseJson(response.body);
    if (response.status >= 400) {
      const parsed = errorSchema.safeParse(json);
      throw parsed.success
        ? new SyncServerError(
            parsed.data.error,
            parsed.data.message,
            parsed.data.collection,
            parsed.data.count,
          )
        : new SyncServerError('not_sync_server', `HTTP ${response.status}`);
    }
    const result = schema.safeParse(json);
    if (!result.success) {
      throw new SyncServerError('not_sync_server', result.error.message);
    }
    return result.data;
  }
}

const parseJson = (body: string): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
};
