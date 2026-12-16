import { LazyStore } from '@tauri-apps/plugin-store';

import type { Track } from '@nuclearplayer/model';

import { withEquivalentSources } from '../../utils/equivalentSources';
import { trackFileExists } from '../tauri/trackDownloads';

const DOWNLOADS_FILE = 'downloads.json';
const store = new LazyStore(DOWNLOADS_FILE);

type Recording = {
  title: string;
  artists: string[];
  durationMs?: number;
};

type DownloadRecord = {
  recording?: Recording;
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

const normalize = (text: string) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

const recordingOf = (track: Track): Recording => ({
  title: normalize(
    track.title
      .replace(/\s*[([]?(?:feat\.?|ft\.?|featuring)\s+.*$/i, '')
      .replace(
        /\s*[-([]?\s*(?:\d{4}\s+)?remaster(?:ed)?(?:\s+version)?(?:\s+\d{4})?[)\]]?$/i,
        '',
      ),
  ),
  artists: track.artists.map(({ name }) => normalize(name)).filter(Boolean),
  durationMs: track.durationMs,
});

const sameRecording = (
  first: Recording,
  second: Recording,
  allowSimilar: boolean,
) => {
  if (!first.title || first.title !== second.title) {
    return false;
  }
  const sameArtist = first.artists.some((artist) =>
    second.artists.some(
      (other) =>
        artist === other ||
        (artist.length >= 5 &&
          artist.replaceAll('ou', 'u') === other.replaceAll('ou', 'u')),
    ),
  );
  if (!first.durationMs || !second.durationMs) {
    return sameArtist;
  }
  const difference = Math.abs(first.durationMs - second.durationMs);
  return sameArtist
    ? difference <= 5000
    : allowSimilar && first.title.length >= 6 && difference <= 1000;
};

const byStream = new Map<string, Set<string>>();
const byTitle = new Map<string, Set<string>>();
const indexKey = (
  index: Map<string, Set<string>>,
  value: string,
  key: string,
) => {
  const keys = index.get(value) ?? new Set<string>();
  keys.add(key);
  index.set(value, keys);
};

const indexRecord = (key: string, record: DownloadRecord) => {
  if (record.streamId) {
    indexKey(byStream, record.streamId, key);
  }
  if (record.recording?.title) {
    indexKey(byTitle, record.recording.title, key);
  }
};

const sourceKeys = (track: Track) =>
  withEquivalentSources(track.source).map(
    (source) => `${source.provider}/${source.id}`,
  );

const loadRecords = (): Promise<void> => {
  if (!recordsLoad) {
    recordsLoad = store
      .get<DownloadRecords>('tracks')
      .then((loaded) => {
        records = loaded ?? {};
        Object.entries(records).forEach(([key, record]) =>
          indexRecord(key, record),
        );
      })
      .catch((error) => {
        recordsLoad = undefined;
        throw error;
      });
  }
  return recordsLoad;
};

export const indexDownloadedTracks = async (tracks: Track[]) => {
  await loadRecords();
  let changed = false;
  for (const track of tracks) {
    for (const key of sourceKeys(track)) {
      const record = records[key];
      if (!record || record.recording || !track.title) {
        continue;
      }
      record.recording = recordingOf(track);
      indexRecord(key, record);
      changed = true;
    }
  }
  if (changed) {
    await persistCatalog();
  }
};

export const hasDirectDownload = (track: Track) =>
  sourceKeys(track).some((key) => records[key]);

export const findDownloadedTrack = async (
  track: Track,
  requiredStreamId?: string,
  allowSimilar = false,
): Promise<string | undefined> => {
  await loadRecords();
  const recording = recordingOf(track);
  const direct = sourceKeys(track);
  const streamId =
    requiredStreamId ??
    (track.source.provider === 'youtube' ? track.source.id : undefined);
  const keys = new Set([
    ...direct,
    ...(streamId ? (byStream.get(streamId) ?? []) : []),
    ...(byTitle.get(recording.title) ?? []),
  ]);
  for (const key of keys) {
    const record = records[key];
    if (!record) {
      continue;
    }
    const exactStream = streamId && record.streamId === streamId;
    if (requiredStreamId && !exactStream) {
      continue;
    }
    if (
      !direct.includes(key) &&
      !exactStream &&
      !(
        record.recording &&
        sameRecording(recording, record.recording, allowSimilar)
      )
    ) {
      continue;
    }
    if (await trackFileExists(record.fileName)) {
      return record.fileName;
    }
    if (records[key] === record) {
      delete records[key];
      await persistCatalog();
    }
  }
  return undefined;
};

export const saveDownloadedTrack = async (
  track: Track,
  fileName: string,
  streamId?: string,
): Promise<void> => {
  await loadRecords();
  const key = trackDownloadKey(track);
  records[key] = {
    recording: recordingOf(track),
    fileName,
    downloadedAtIso: new Date().toISOString(),
    ...(streamId ? { streamId } : {}),
  };
  indexRecord(key, records[key]);
  await persistCatalog();
};

export const initializeTrackDownloadCatalog = loadRecords;
