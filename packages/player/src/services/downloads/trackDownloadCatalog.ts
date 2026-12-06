import { LazyStore } from '@tauri-apps/plugin-store';

import type { Track } from '@nuclearplayer/model';

import { withEquivalentSources } from '../../utils/equivalentSources';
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
  const key = withEquivalentSources(track.source)
    .map((source) => `${source.provider}/${source.id}`)
    .find((candidate) => records[candidate]);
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
