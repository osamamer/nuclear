import chunk from 'lodash-es/chunk';
import groupBy from 'lodash-es/groupBy';

import type {
  ChangedRecord,
  Changes,
  PushResult,
  SyncCollection,
  SyncPlay,
  SyncServerApi,
} from '../../apis/syncServerApi';
import { useAccountStore } from '../../stores/accountStore';
import { metadataCleanup } from '../metadataCleanup/metadataCleanup';
import type { HistoryEntry } from '../tauri/bindings';
import { commands } from '../tauri/bindings';
import { unwrapResult } from '../tauri/results';
import { fingerprint } from './fingerprint';
import type { LocalRecord, LocalRecords } from './localRecords';
import {
  applyRemoteRecords,
  collectLocalRecords,
  recordKey,
} from './localRecords';
import type { SyncState } from './syncState';
import { loadSyncState, saveBackup, saveSyncState } from './syncState';

const PLAYS_PER_PUSH = 500;
const RECORDS_PER_PUSH = 500;
const CHARACTERS_PER_PUSH = 4_000_000;

type SyncOptions = { confirmMassDelete?: boolean };

const splitByKey = (key: string): [SyncCollection, string] => {
  const separator = key.indexOf('/');
  return [key.slice(0, separator) as SyncCollection, key.slice(separator + 1)];
};

const batchRecords = (records: LocalRecord[]): LocalRecord[][] => {
  const batches: LocalRecord[][] = [[]];
  let characters = 0;
  records.forEach((record) => {
    const size = Number(record.hash.split('-')[0]);
    const current = batches[batches.length - 1];
    const isFull =
      current.length >= RECORDS_PER_PUSH ||
      (current.length > 0 && characters + size > CHARACTERS_PER_PUSH);
    if (isFull) {
      batches.push([record]);
      characters = size;
      return;
    }
    current.push(record);
    characters += size;
  });
  return batches.filter((batch) => batch.length > 0);
};

const nameOf = (data: unknown): string =>
  (data as { name: string }).name.trim().toLocaleLowerCase();

class SyncRun {
  readonly #api: SyncServerApi;
  readonly #state: SyncState;

  constructor(api: SyncServerApi, state: SyncState) {
    this.#api = api;
    this.#state = state;
  }

  async run(options: SyncOptions): Promise<void> {
    if (!this.#state.isLinked) {
      await this.#link();
    }
    await this.#pushRecords(options);
    await this.#pushPlays();
    await this.#pull();
  }

  async restoreMissing(): Promise<void> {
    const local = await this.#collect();
    Object.keys(this.#state.records)
      .filter((key) => !local.records.has(key) && !local.unreadable.has(key))
      .forEach((key) => delete this.#state.records[key]);
    this.#state.cursor = 0;
    this.#state.includeOwn = true;
    await this.#pull();
  }

  #collect(): Promise<LocalRecords> {
    return collectLocalRecords(this.#state.playlistIds);
  }

  async #link(): Promise<void> {
    const local = await this.#collect();
    await saveBackup([...local.records.values()]);

    const remotePlaylists: ChangedRecord[] = [];
    let page: Changes;
    let cursor = 0;
    do {
      page = await this.#api.changes(cursor, true);
      cursor = page.cursor;
      remotePlaylists.push(
        ...page.records.filter(
          (record) => record.collection === 'playlist' && record.data,
        ),
      );
    } while (page.hasMore);

    const localPlaylists = [...local.records.values()].filter(
      (record) => record.collection === 'playlist',
    );
    const localIds = new Set(localPlaylists.map((record) => record.id));
    const remoteIds = new Set(remotePlaylists.map((record) => record.id));
    const unmatchedRemote = groupBy(
      remotePlaylists.filter((record) => !localIds.has(record.id)),
      (record) => nameOf(record.data),
    );
    const remoteById = new Map(
      remotePlaylists.map((record) => [record.id, record]),
    );

    localPlaylists.forEach((playlist) => {
      const match = remoteIds.has(playlist.id)
        ? remoteById.get(playlist.id)
        : unmatchedRemote[nameOf(playlist.data)]?.shift();
      if (!match) {
        return;
      }
      const isPhoneCopy =
        match.id !== playlist.id && match.originPlatform === 'mobile';
      if (match.id !== playlist.id) {
        this.#state.playlistIds[playlist.id] = match.id;
      }
      this.#state.records[recordKey('playlist', match.id)] = {
        rev: isPhoneCopy ? match.rev : 0,
        hash: '',
      };
    });

    this.#state.isLinked = true;
    await saveSyncState(this.#state);
  }

  async #pushRecords({ confirmMassDelete }: SyncOptions): Promise<void> {
    const local = await this.#collect();
    const deletedKeys = Object.keys(this.#state.records).filter(
      (key) => !local.records.has(key) && !local.unreadable.has(key),
    );
    if (deletedKeys.length > 0) {
      const results = await this.#api.push({
        records: deletedKeys.map((key) => {
          const [collection, id] = splitByKey(key);
          return {
            collection,
            id,
            baseRev: this.#state.records[key].rev,
            data: null,
          };
        }),
        confirmMassDelete,
      });
      await this.#settle(results, new Map());
    }

    const changed = [...local.records].filter(
      ([key, record]) => this.#state.records[key]?.hash !== record.hash,
    );
    const batches = batchRecords(changed.map(([, record]) => record));
    for (const batch of batches) {
      const results = await this.#api.push({
        records: batch.map(({ collection, id, data }) => ({
          collection,
          id,
          data,
          baseRev: this.#state.records[recordKey(collection, id)]?.rev ?? 0,
        })),
      });
      await this.#settle(
        results,
        new Map(
          batch.map((record) => [
            recordKey(record.collection, record.id),
            record.hash,
          ]),
        ),
      );
    }
  }

  async #settle(
    results: PushResult[],
    pushedHashes: Map<string, string>,
  ): Promise<void> {
    const replaced = results.filter((result) => result.data);
    const local = replaced.length > 0 ? await this.#collect() : undefined;

    results.forEach((result) => {
      const key = recordKey(result.collection, result.id);
      const hash = pushedHashes.get(key);
      if (result.data) {
        return;
      }
      if (hash === undefined) {
        delete this.#state.records[key];
        return;
      }
      this.#state.records[key] = { rev: result.rev, hash };
    });

    await this.#apply(
      replaced
        .filter((result) => {
          const key = recordKey(result.collection, result.id);
          return local?.records.get(key)?.hash === pushedHashes.get(key);
        })
        .map(({ collection, id, rev, data }) => ({
          collection,
          id,
          rev,
          data,
        })),
    );
    await saveSyncState(this.#state);
  }

  async #apply(
    changes: Pick<ChangedRecord, 'collection' | 'id' | 'rev' | 'data'>[],
  ): Promise<void> {
    const byCollection = groupBy(changes, (change) => change.collection);
    for (const [collection, entries] of Object.entries(byCollection)) {
      await applyRemoteRecords(
        collection as SyncCollection,
        entries,
        this.#state.playlistIds,
      );
    }
    changes.forEach(({ collection, id, rev, data }) => {
      const key = recordKey(collection, id);
      if (data) {
        this.#state.records[key] = { rev, hash: fingerprint(data) };
      } else {
        delete this.#state.records[key];
      }
    });
    if (
      changes.some(
        (change) =>
          change.data &&
          (change.collection === 'playlist' ||
            change.collection === 'favoriteTrack'),
      )
    ) {
      void metadataCleanup.run();
    }
  }

  async #pushPlays(): Promise<void> {
    let pending = unwrapResult(
      await commands.historyPendingPlays(PLAYS_PER_PUSH),
    );
    while (pending.plays.length > 0 || pending.deletedPlayIds.length > 0) {
      await this.#api.push({
        plays: pending.plays.map(toSyncPlay),
        deletedPlayIds: pending.deletedPlayIds,
      });
      unwrapResult(
        await commands.historyMarkPlaysSynced(
          pending.plays.map(({ playId, msPlayed, endReason }) => ({
            playId,
            msPlayed,
            endReason,
          })),
          pending.deletedPlayIds,
        ),
      );
      pending = unwrapResult(
        await commands.historyPendingPlays(PLAYS_PER_PUSH),
      );
    }
  }

  async #pull(): Promise<void> {
    let hasMore = true;
    let hasChanged = false;
    while (hasMore) {
      const page = await this.#api.changes(
        this.#state.cursor,
        this.#state.includeOwn,
      );
      hasChanged = (await this.#applyPage(page)) || hasChanged;
      hasMore = page.hasMore;
      this.#state.cursor = page.cursor;
      this.#state.includeOwn = this.#state.includeOwn && hasMore;
      await saveSyncState(this.#state);
    }
    if (hasChanged) {
      await useAccountStore.getState().markLibraryChanged();
    }
  }

  async #applyPage(page: Changes): Promise<boolean> {
    const news = page.records.filter(
      (record) =>
        this.#state.records[recordKey(record.collection, record.id)]?.rev !==
        record.rev,
    );
    const applicable =
      news.length > 0 ? await this.#applicableRecords(news) : [];
    if (applicable.length > 0) {
      await this.#apply(applicable);
    }

    const plays = page.plays.flatMap(({ play }) => (play ? [play] : []));
    const deletedPlayIds = page.plays
      .filter(({ play }) => play === null)
      .map(({ id }) => id);
    if (plays.length > 0 || deletedPlayIds.length > 0) {
      const [firstIds = [], ...otherIds] = chunk(
        deletedPlayIds,
        PLAYS_PER_PUSH,
      );
      unwrapResult(await commands.historyApplyRemotePlays(plays, firstIds));
      for (const ids of otherIds) {
        unwrapResult(await commands.historyApplyRemotePlays([], ids));
      }
    }
    return (
      applicable.length > 0 || plays.length > 0 || deletedPlayIds.length > 0
    );
  }

  async #applicableRecords(news: ChangedRecord[]): Promise<ChangedRecord[]> {
    const local = await this.#collect();
    return news.filter((record) => {
      const key = recordKey(record.collection, record.id);
      const localHash = local.records.get(key)?.hash;
      return (
        !local.unreadable.has(key) &&
        localHash === this.#state.records[key]?.hash &&
        (record.data || localHash !== undefined)
      );
    });
  }
}

const toSyncPlay = ({ playId, ...entry }: HistoryEntry): SyncPlay => ({
  id: playId,
  ...entry,
});

export const runSync = async (
  api: SyncServerApi,
  userId: string,
  options: SyncOptions = {},
): Promise<void> => new SyncRun(api, await loadSyncState(userId)).run(options);

export const restoreFromAccount = async (
  api: SyncServerApi,
  userId: string,
): Promise<void> =>
  new SyncRun(api, await loadSyncState(userId)).restoreMissing();
