import type { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import { gunzipSync, gzipSync } from 'node:zlib';

import type { Session } from './accounts.ts';
import { inTransaction } from './database.ts';
import { fromMobileView, toMobileView } from './deviceView.ts';
import { ApiError } from './errors.ts';
import {
  isPlaylistRewrite,
  keepArtwork,
  mergePlaylists,
} from './playlistMerge.ts';
import type {
  Collection,
  Platform,
  Play,
  Playlist,
  PushRecord,
  PushRequest,
} from './schemas.ts';
import { RECORD_SCHEMAS } from './schemas.ts';
import { normalizeName, splitArtists } from './text.ts';

const KEPT_VERSIONS = 10;
const MASS_DELETE_MINIMUM = 10;
const PAGE_ROWS = 500;
const PAGE_BYTES = 4 * 1024 * 1024;

type RecordRow = {
  collection: Collection;
  id: string;
  rev: number;
  data: Uint8Array | null;
  origin_device: string;
  origin_platform: Platform;
};

type PlayRow = {
  id: string;
  rev: number;
  is_deleted: number;
  data: string | null;
};

type PushStatus = 'applied' | 'unchanged' | 'merged' | 'kept';

export type PushResult = {
  collection: Collection;
  id: string;
  rev: number;
  status: PushStatus;
  data?: unknown;
};

export type ChangedRecord = {
  collection: Collection;
  id: string;
  rev: number;
  originPlatform: Platform;
  data: unknown;
};

export type ChangedPlay = { id: string; play: Play | null };

const pack = (value: unknown): Uint8Array => gzipSync(JSON.stringify(value));

const unpack = (data: Uint8Array | null): unknown =>
  data ? JSON.parse(gunzipSync(data).toString('utf8')) : null;

export class SyncStore {
  readonly #database: DatabaseSync;
  readonly #knownArtists = new Map<
    string,
    { rev: number; artists: Set<string> }
  >();

  constructor(database: DatabaseSync) {
    this.#database = database;
  }

  currentRev(userId: string): number {
    const { rev } = this.#database
      .prepare('SELECT rev FROM users WHERE id = ?')
      .get(userId) as { rev: number };
    return rev;
  }

  push(session: Session, request: PushRequest): PushResult[] {
    const knownArtists =
      session.platform === 'mobile'
        ? this.#loadKnownArtists(session.userId)
        : new Set<string>();
    return inTransaction(this.#database, () => {
      this.#guardAgainstMassDelete(session.userId, request);
      const results = request.records.map((record) =>
        this.#pushRecord(session, record, knownArtists),
      );
      this.#pushPlays(session, request.plays, knownArtists);
      this.#deletePlays(session, request.deletedPlayIds);
      return results;
    });
  }

  changes(
    session: Session,
    since: number,
    includeOwn: boolean,
  ): {
    cursor: number;
    hasMore: boolean;
    records: ChangedRecord[];
    plays: ChangedPlay[];
  } {
    const serverRev = this.currentRev(session.userId);
    const records: ChangedRecord[] = [];
    const plays: ChangedPlay[] = [];
    let cursor = since;
    let rows = 0;
    let bytes = 0;

    const recordRows = this.#database
      .prepare(
        `SELECT collection, id, rev, data, origin_device, origin_platform FROM records
         WHERE user_id = ? AND rev > ? AND (? OR origin_device <> ?)
         ORDER BY rev`,
      )
      .iterate(
        session.userId,
        since,
        includeOwn ? 1 : 0,
        session.deviceId,
      ) as IterableIterator<RecordRow>;
    const playRows = this.#database
      .prepare(
        `SELECT id, rev, is_deleted, data FROM plays
         WHERE user_id = ? AND rev > ? AND (? OR is_deleted OR device_id <> ?)
         ORDER BY rev`,
      )
      .iterate(
        session.userId,
        since,
        includeOwn ? 1 : 0,
        session.deviceId,
      ) as IterableIterator<PlayRow>;

    let nextRecord = recordRows.next();
    let nextPlay = playRows.next();
    while (
      (!nextRecord.done || !nextPlay.done) &&
      rows < PAGE_ROWS &&
      bytes < PAGE_BYTES
    ) {
      const takesRecord =
        !nextRecord.done &&
        (nextPlay.done || nextRecord.value.rev < nextPlay.value.rev);
      if (takesRecord) {
        const row = nextRecord.value as RecordRow;
        const data = unpack(row.data);
        const view =
          data && session.platform === 'mobile'
            ? toMobileView(row.collection, data)
            : data;
        records.push({
          collection: row.collection,
          id: row.id,
          rev: row.rev,
          originPlatform: row.origin_platform,
          data: view,
        });
        cursor = row.rev;
        bytes += JSON.stringify(view).length;
        nextRecord = recordRows.next();
      } else {
        const row = nextPlay.value as PlayRow;
        plays.push({
          id: row.id,
          play:
            row.is_deleted || !row.data ? null : (JSON.parse(row.data) as Play),
        });
        cursor = row.rev;
        bytes += row.data?.length ?? 0;
        nextPlay = playRows.next();
      }
      rows += 1;
    }

    const hasMore = !nextRecord.done || !nextPlay.done;
    recordRows.return?.();
    playRows.return?.();
    return {
      cursor: hasMore ? cursor : Math.max(since, serverRev),
      hasMore,
      records,
      plays,
    };
  }

  counts(userId: string): Record<string, number> {
    const collections = this.#database
      .prepare(
        'SELECT collection, COUNT(*) AS total FROM records WHERE user_id = ? AND data IS NOT NULL GROUP BY collection',
      )
      .all(userId) as { collection: string; total: number }[];
    const { total } = this.#database
      .prepare(
        'SELECT COUNT(*) AS total FROM plays WHERE user_id = ? AND is_deleted = 0',
      )
      .get(userId) as { total: number };
    return {
      ...Object.fromEntries(
        collections.map((entry) => [entry.collection, entry.total]),
      ),
      play: total,
    };
  }

  plays(userId: string): Play[] {
    return (
      this.#database
        .prepare(
          'SELECT data FROM plays WHERE user_id = ? AND is_deleted = 0 ORDER BY started_at',
        )
        .all(userId) as { data: string }[]
    ).map((row) => JSON.parse(row.data) as Play);
  }

  collection<Data>(
    userId: string,
    collection: Collection,
  ): { id: string; data: Data }[] {
    return (
      this.#database
        .prepare(
          'SELECT id, data FROM records WHERE user_id = ? AND collection = ? AND data IS NOT NULL',
        )
        .all(userId, collection) as { id: string; data: Uint8Array }[]
    ).map((row) => ({ id: row.id, data: unpack(row.data) as Data }));
  }

  #nextRev(userId: string): number {
    const { rev } = this.#database
      .prepare('UPDATE users SET rev = rev + 1 WHERE id = ? RETURNING rev')
      .get(userId) as { rev: number };
    return rev;
  }

  #guardAgainstMassDelete(userId: string, request: PushRequest): void {
    if (request.confirmMassDelete) {
      return;
    }
    const deletions = new Map<Collection, number>();
    request.records
      .filter((record) => record.data === null)
      .forEach((record) =>
        deletions.set(
          record.collection,
          (deletions.get(record.collection) ?? 0) + 1,
        ),
      );
    const live = this.counts(userId);
    deletions.forEach((count, collection) => {
      if (
        count >= MASS_DELETE_MINIMUM &&
        count * 2 >= (live[collection] ?? 0)
      ) {
        throw new ApiError(
          409,
          'mass_delete',
          'This sync would delete a large part of your library',
          { collection, count },
        );
      }
    });
  }

  #pushRecord(
    session: Session,
    record: PushRecord,
    knownArtists: Set<string>,
  ): PushResult {
    const { collection, id, baseRev } = record;
    const row = this.#database
      .prepare(
        'SELECT collection, id, rev, data, origin_device, origin_platform FROM records WHERE user_id = ? AND collection = ? AND id = ?',
      )
      .get(session.userId, collection, id) as RecordRow | undefined;
    const current = unpack(row?.data ?? null);
    const isStale = Boolean(row && row.rev !== baseRev);
    const view = (data: unknown) =>
      data && session.platform === 'mobile'
        ? toMobileView(collection, data)
        : data;

    if (record.data === null || record.data === undefined) {
      if (!row || !current) {
        return { collection, id, rev: row?.rev ?? 0, status: 'unchanged' };
      }
      if (isStale) {
        return {
          collection,
          id,
          rev: row.rev,
          status: 'kept',
          data: view(current),
        };
      }
      const rev = this.#write(session, collection, id, null, current, row.rev);
      return { collection, id, rev, status: 'applied' };
    }

    const base = isStale
      ? this.#version(session.userId, collection, id, baseRev)
      : current;
    const incoming =
      session.platform === 'mobile'
        ? fromMobileView(
            collection,
            record.data,
            [current, base].filter(Boolean),
            knownArtists,
          )
        : RECORD_SCHEMAS[collection].parse(record.data);

    const mustMerge =
      collection === 'playlist' &&
      current !== null &&
      (isStale ||
        isPlaylistRewrite(
          (current as Playlist).items,
          (incoming as Playlist).items,
        ));
    const merged = mustMerge
      ? mergePlaylists(
          (base ?? undefined) as Playlist | undefined,
          current as Playlist,
          incoming as Playlist,
        )
      : incoming;
    const isPlaylistUpdate = collection === 'playlist' && current !== null;
    const next = isPlaylistUpdate
      ? keepArtwork(current as Playlist, merged as Playlist)
      : merged;
    const normalized = JSON.parse(JSON.stringify(next)) as unknown;
    const isSameAsCurrent = isDeepStrictEqual(normalized, current);
    const rev =
      row && isSameAsCurrent
        ? row.rev
        : this.#write(
            session,
            collection,
            id,
            normalized,
            current,
            row?.rev ?? 0,
          );
    if (isPlaylistUpdate && !isDeepStrictEqual(normalized, incoming)) {
      return { collection, id, rev, status: 'merged', data: view(normalized) };
    }
    return {
      collection,
      id,
      rev,
      status: isSameAsCurrent ? 'unchanged' : 'applied',
    };
  }

  #write(
    session: Session,
    collection: Collection,
    id: string,
    data: unknown,
    previous: unknown,
    previousRev: number,
  ): number {
    const rev = this.#nextRev(session.userId);
    if (previous && collection === 'playlist') {
      this.#database
        .prepare(
          'INSERT OR REPLACE INTO record_versions (user_id, collection, id, rev, data) VALUES (?, ?, ?, ?, ?)',
        )
        .run(session.userId, collection, id, previousRev, pack(previous));
      this.#database
        .prepare(
          `DELETE FROM record_versions WHERE user_id = ? AND collection = ? AND id = ? AND rev NOT IN (
             SELECT rev FROM record_versions WHERE user_id = ? AND collection = ? AND id = ?
             ORDER BY rev DESC LIMIT ${KEPT_VERSIONS})`,
        )
        .run(session.userId, collection, id, session.userId, collection, id);
    }
    this.#database
      .prepare(
        `INSERT INTO records (user_id, collection, id, rev, data, origin_device, origin_platform, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, collection, id) DO UPDATE SET
           rev = excluded.rev, data = excluded.data, origin_device = excluded.origin_device,
           origin_platform = excluded.origin_platform, updated_at = excluded.updated_at`,
      )
      .run(
        session.userId,
        collection,
        id,
        rev,
        data === null ? null : pack(data),
        session.deviceId,
        session.platform,
        Date.now(),
      );
    return rev;
  }

  #version(
    userId: string,
    collection: Collection,
    id: string,
    rev: number,
  ): unknown {
    const row = this.#database
      .prepare(
        'SELECT data FROM record_versions WHERE user_id = ? AND collection = ? AND id = ? AND rev = ?',
      )
      .get(userId, collection, id, rev) as { data: Uint8Array } | undefined;
    return unpack(row?.data ?? null);
  }

  #pushPlays(session: Session, plays: Play[], knownArtists: Set<string>): void {
    const find = this.#database.prepare(
      'SELECT is_deleted, data FROM plays WHERE user_id = ? AND id = ?',
    );
    const save = this.#database.prepare(
      `INSERT INTO plays (user_id, id, rev, device_id, started_at, data) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, id) DO UPDATE SET
         rev = excluded.rev, device_id = excluded.device_id,
         started_at = excluded.started_at, data = excluded.data`,
    );
    plays.forEach((play) => {
      const artists =
        session.platform === 'mobile'
          ? splitArtists(play.artists, knownArtists)
          : play.artists;
      const data = JSON.stringify({ ...play, artists });
      const existing = find.get(session.userId, play.id) as
        { is_deleted: number; data: string } | undefined;
      if (existing?.is_deleted || existing?.data === data) {
        return;
      }
      save.run(
        session.userId,
        play.id,
        this.#nextRev(session.userId),
        session.deviceId,
        play.startedAt,
        data,
      );
    });
  }

  #deletePlays(session: Session, playIds: string[]): void {
    const remove = this.#database.prepare(
      `INSERT INTO plays (user_id, id, rev, device_id, is_deleted, started_at, data) VALUES (?, ?, ?, ?, 1, 0, NULL)
       ON CONFLICT(user_id, id) DO UPDATE SET rev = excluded.rev, is_deleted = 1, data = NULL`,
    );
    playIds.forEach((playId) =>
      remove.run(
        session.userId,
        playId,
        this.#nextRev(session.userId),
        session.deviceId,
      ),
    );
  }

  #loadKnownArtists(userId: string): Set<string> {
    const rev = this.currentRev(userId);
    const cached = this.#knownArtists.get(userId);
    if (cached && rev - cached.rev < 200) {
      return cached.artists;
    }
    const credits = [
      ...this.plays(userId).flatMap((play) => play.artists),
      ...this.collection<Playlist>(userId, 'playlist').flatMap(({ data }) =>
        data.items.flatMap((item) =>
          item.track.artists.map((artist) => artist.name),
        ),
      ),
    ];
    const artists = new Set(credits.map(normalizeName));
    this.#knownArtists.set(userId, { rev, artists });
    return artists;
  }
}
