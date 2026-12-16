import type { Track } from '@nuclearplayer/model';
import { pickArtwork } from '@nuclearplayer/model';

import { useHistoryStore } from '../../stores/historyStore';
import { getSetting } from '../../stores/settingsStore';
import { useSoundStore } from '../../stores/soundStore';
import { secondsToMs } from '../../utils/time';
import { eventBus } from '../eventBus';
import { Logger } from '../logger';
import type { PlayEventKind, TrackSnapshot } from '../tauri/bindings';
import { commands } from '../tauri/bindings';

const HISTORY_ENABLED_SETTING = 'core.history.enabled';
const ARTWORK_TARGET_PX = 256;

export const PLAY_THRESHOLD_MS = 30_000;
const MAX_TICK_GAP_MS = 5_000;

type PlayEventFields = {
  kind: PlayEventKind;
  positionMs: number;
  seekToMs?: number;
  snapshot?: TrackSnapshot;
  at?: number;
};

type PendingPlay = {
  track: Track;
  startedAt: number;
  listenedMs: number;
  lastTickAt: number | null;
  buffered: PlayEventFields[];
};

let pendingPlay: PendingPlay | null = null;

const isEnabled = () => getSetting(HISTORY_ENABLED_SETTING) !== false;

const currentPositionMs = () => secondsToMs(useSoundStore.getState().seek);

const buildSnapshot = (track: Track): TrackSnapshot => ({
  title: track.title,
  artists: track.artists.map((artist) => artist.name),
  albumTitle: track.album?.title ?? null,
  durationMs: track.durationMs ?? null,
  artworkUrl:
    pickArtwork(track.artwork, 'thumbnail', ARTWORK_TARGET_PX)?.url ?? null,
  provider: track.source.provider,
  providerId: track.source.id,
});

const record = async (playId: string, fields: PlayEventFields) => {
  const result = await commands.historyRecordEvent({
    playId,
    kind: fields.kind,
    at: fields.at ?? Date.now(),
    positionMs: fields.positionMs,
    seekToMs: fields.seekToMs ?? null,
    snapshot: fields.snapshot ?? null,
  });

  if (result.status === 'error') {
    Logger.history.error(
      `Failed to record ${fields.kind} event: ${result.error}`,
    );
  }
};

const accrueListening = (pending: PendingPlay, now: number) => {
  if (pending.lastTickAt === null) {
    return;
  }
  pending.listenedMs += Math.min(
    Math.max(now - pending.lastTickAt, 0),
    MAX_TICK_GAP_MS,
  );
  pending.lastTickAt = now;
};

const commitPendingPlay = async (terminal?: PlayEventFields) => {
  const pending = pendingPlay;
  pendingPlay = null;
  if (!pending || !isEnabled()) {
    return;
  }

  const playId = useHistoryStore.getState().beginPlay();
  if (terminal) {
    useHistoryStore.getState().clearPlay();
  }
  await record(playId, {
    kind: 'started',
    positionMs: 0,
    snapshot: buildSnapshot(pending.track),
    at: pending.startedAt,
  });
  for (const fields of pending.buffered) {
    await record(playId, fields);
  }
  if (terminal) {
    await record(playId, terminal);
  }
};

const beginPendingPlay = async (track: Track) => {
  useHistoryStore.getState().clearPlay();
  pendingPlay = isEnabled()
    ? {
        track,
        startedAt: Date.now(),
        listenedMs: 0,
        lastTickAt: Date.now(),
        buffered: [],
      }
    : null;
};

const trackDurationMs = (track: Track) =>
  track.durationMs ?? secondsToMs(useSoundStore.getState().duration);

const handlePlaybackTick = () => {
  if (!pendingPlay) {
    return;
  }
  accrueListening(pendingPlay, Date.now());
  if (pendingPlay.listenedMs >= PLAY_THRESHOLD_MS) {
    void commitPendingPlay();
  }
};

const recordDuringPlay = async (fields: PlayEventFields) => {
  if (pendingPlay) {
    const now = Date.now();
    accrueListening(pendingPlay, now);
    if (fields.kind === 'paused') {
      pendingPlay.lastTickAt = null;
    }
    if (fields.kind === 'resumed') {
      pendingPlay.lastTickAt = now;
    }
    pendingPlay.buffered.push({ ...fields, at: now });
    return;
  }

  const { currentPlayId } = useHistoryStore.getState();
  if (!isEnabled() || currentPlayId === null) {
    return;
  }

  await record(currentPlayId, fields);
};

const recordTerminal = async (fields: PlayEventFields) => {
  if (pendingPlay) {
    const pending = pendingPlay;
    const completedShortTrack =
      fields.kind === 'finished' &&
      trackDurationMs(pending.track) > 0 &&
      trackDurationMs(pending.track) < PLAY_THRESHOLD_MS;
    accrueListening(pending, Date.now());
    if (!completedShortTrack && pending.listenedMs < PLAY_THRESHOLD_MS) {
      pendingPlay = null;
      return;
    }
    await commitPendingPlay(fields);
    return;
  }

  const { currentPlayId, clearPlay } = useHistoryStore.getState();
  if (!isEnabled() || currentPlayId === null) {
    return;
  }

  clearPlay();
  await record(currentPlayId, fields);
};

export const initHistoryService = () => {
  const unsubscribes = [
    eventBus.on('trackStarted', beginPendingPlay),
    eventBus.on('trackFinished', () =>
      recordTerminal({ kind: 'finished', positionMs: currentPositionMs() }),
    ),
    eventBus.on('playbackSkipped', ({ positionMs }) =>
      recordTerminal({ kind: 'skipped', positionMs }),
    ),
    eventBus.on('playbackStopped', ({ positionMs }) =>
      recordTerminal({ kind: 'stopped', positionMs }),
    ),
    eventBus.on('playbackPaused', ({ positionMs }) =>
      recordDuringPlay({ kind: 'paused', positionMs }),
    ),
    eventBus.on('playbackResumed', ({ positionMs }) =>
      recordDuringPlay({ kind: 'resumed', positionMs }),
    ),
    eventBus.on('playbackSeeked', ({ fromMs, toMs }) =>
      recordDuringPlay({ kind: 'seeked', positionMs: fromMs, seekToMs: toMs }),
    ),
  ];

  unsubscribes.push(
    useSoundStore.subscribe((state, previous) => {
      if (state.seek !== previous.seek) {
        handlePlaybackTick();
      }
    }),
  );

  return () => {
    pendingPlay = null;
    unsubscribes.forEach((unsubscribe) => unsubscribe());
  };
};
