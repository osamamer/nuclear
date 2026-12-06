import { LazyStore } from '@tauri-apps/plugin-store';

import type { Track } from '@nuclearplayer/model';

import { trackFileExists } from '../tauri/trackDownloads';

const DOWNLOADS_FILE = 'downloads.json';
const store = new LazyStore(DOWNLOADS_FILE);

type DownloadRecord = {
  fileName: string;
  downloadedAtIso: string;
  streamId?: string;
};

type DownloadRecords = Record<string, DownloadRecord>;

let records: DownloadRecords = {};
let recordsLoad: Promise<void> | undefined;
let persistRecords = Promise.resolve();

const persistCatalog = (): Promise<void> => {
  persistRecords = persistRecords
    .catch(() => undefined)
    .then(async () => {
      await store.set('tracks', records);
      await store.save();
    });
  return persistRecords;
};

export const trackDownloadKey = (track: Track): string =>
  `${track.source.provider}/${track.source.id}`;

const SPOTIFY_TRACK_PREFIX = 'spotify:track:';
const SPOTIFY_ID = /^[0-9A-Za-z]{22}$/;

const equivalentKeys = (track: Track): string[] => {
  const { provider, id } = track.source;
  if (provider === 'nuclear-legacy' && SPOTIFY_ID.test(id)) {
    return [`spotify/${SPOTIFY_TRACK_PREFIX}${id}`];
  }
  if (provider === 'spotify' && id.startsWith(SPOTIFY_TRACK_PREFIX)) {
    return [`nuclear-legacy/${id.slice(SPOTIFY_TRACK_PREFIX.length)}`];
  }
  return [];
};

const loadRecords = (): Promise<void> => {
  if (!recordsLoad) {
    recordsLoad = store
      .get<DownloadRecords>('tracks')
      .then((loaded) => {
        records = loaded ?? {};
      })
      .catch((error) => {
        recordsLoad = undefined;
        throw error;
      });
  }
  return recordsLoad;
};

export const findDownloadedTrack = async (
  track: Track,
  requiredStreamId?: string,
): Promise<string | undefined> => {
  await loadRecords();
  const key = [trackDownloadKey(track), ...equivalentKeys(track)].find(
    (candidate) => records[candidate],
  );
  if (!key) {
    return undefined;
  }
  const record = records[key];

  if (requiredStreamId && record.streamId !== requiredStreamId) {
    return undefined;
  }

  if (await trackFileExists(record.fileName)) {
    return record.fileName;
  }

  const nextRecords = { ...records };
  delete nextRecords[key];
  records = nextRecords;
  await persistCatalog();
  return undefined;
};

export const saveDownloadedTrack = async (
  track: Track,
  fileName: string,
  streamId?: string,
): Promise<void> => {
  await loadRecords();
  records = {
    ...records,
    [trackDownloadKey(track)]: {
      fileName,
      downloadedAtIso: new Date().toISOString(),
      ...(streamId ? { streamId } : {}),
    },
  };
  await persistCatalog();
};

export const initializeTrackDownloadCatalog = loadRecords;
