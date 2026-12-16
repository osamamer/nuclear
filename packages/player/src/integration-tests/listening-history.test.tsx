import { act, waitFor } from '@testing-library/react';

import { initHistoryService } from '../services/history';
import { initPlaybackEventBridge } from '../services/playbackEventBridge';
import { providersHost } from '../services/providersHost';
import { useSoundStore } from '../stores/soundStore';
import { MetadataProviderBuilder } from '../test/builders/MetadataProviderBuilder';
import { AlbumWrapper } from '../views/Album/Album.test-wrapper';
import { createListeningHistoryWrapper } from './ListeningHistory.test-wrapper';
import { PlayerBarWrapper } from './PlayerBar.test-wrapper';
import { QueueWrapper } from './Queue.test-wrapper';
import { SoundWrapper } from './Sound.test-wrapper';
import { StreamResolutionWrapper } from './StreamResolution.test-wrapper';

const commandMocks = await vi.hoisted(async () => {
  const { TauriCommandMocks } = await import('../test/utils/commandMocks');
  return new TauriCommandMocks();
});

vi.mock('../services/tauri/bindings', () => commandMocks.moduleFactory());

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn().mockResolvedValue(9100),
}));

const Wrapper = createListeningHistoryWrapper(commandMocks);

describe('Listening history', () => {
  let stopHistoryService: () => void;
  let stopPlaybackEventBridge: () => void;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.parse('2026-07-11T12:00:00Z'));
    await Wrapper.init();
    stopPlaybackEventBridge = initPlaybackEventBridge();
    stopHistoryService = initHistoryService();
  });

  afterEach(() => {
    stopHistoryService();
    stopPlaybackEventBridge();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('does not record a play until the track has been listened to for 30 seconds', async () => {
    await Wrapper.startPlaybackWithoutListening(180);

    Wrapper.listenFor(29);
    await act(() => Promise.resolve());

    expect(Wrapper.events).toHaveLength(0);

    Wrapper.listenFor(1);

    await waitFor(() => {
      expect(Wrapper.events).toHaveLength(1);
    });
    expect(Wrapper.events[0].kind).toBe('started');
  });

  it('records a play only once however long the track keeps playing', async () => {
    await Wrapper.startPlayback(180);

    Wrapper.listenFor(60);
    await act(() => Promise.resolve());

    expect(Wrapper.events).toHaveLength(1);
  });

  it('records nothing when the user skips before 30 seconds', async () => {
    await Wrapper.startPlaybackWithoutListening(180);

    Wrapper.listenFor(20);
    await PlayerBarWrapper.nextButton.click();
    await act(() => Promise.resolve());

    expect(Wrapper.events).toHaveLength(0);
  });

  it('does not count time spent paused', async () => {
    await Wrapper.startPlaybackWithoutListening(180);

    Wrapper.listenFor(20);
    await PlayerBarWrapper.pauseButton.click();
    vi.setSystemTime(Date.now() + 120_000);
    await PlayerBarWrapper.playButton.click();
    await act(() => Promise.resolve());

    expect(Wrapper.events).toHaveLength(0);

    Wrapper.listenFor(10);

    await waitFor(() => {
      expect(Wrapper.events.map((event) => event.kind)).toEqual([
        'started',
        'paused',
        'resumed',
      ]);
    });
  });

  it('does not count seeking ahead as listening', async () => {
    await Wrapper.startPlaybackWithoutListening(180);

    act(() => useSoundStore.getState().updatePlayback(100, 180));
    await PlayerBarWrapper.seekBar.clickAtPercent(90);
    await act(() => Promise.resolve());

    expect(Wrapper.events).toHaveLength(0);
  });

  it('records a track shorter than 30 seconds when it finishes', async () => {
    await Wrapper.startPlaybackWithoutListening(20);

    Wrapper.listenFor(20, 20);
    SoundWrapper.fireEnded();

    await waitFor(() => {
      expect(Wrapper.events.map((event) => event.kind)).toEqual([
        'started',
        'finished',
      ]);
    });
  });

  it('records nothing for a short track that is skipped', async () => {
    await Wrapper.startPlaybackWithoutListening(20);

    Wrapper.listenFor(10, 20);
    await PlayerBarWrapper.nextButton.click();
    await act(() => Promise.resolve());

    expect(Wrapper.events).toHaveLength(0);
  });

  it('records a completed play when a track plays to the end', async () => {
    await Wrapper.startPlayback();

    expect(Wrapper.events).toEqual([
      {
        playId: '1',
        kind: 'started',
        at: 1_783_771_200_000,
        positionMs: 0,
        seekToMs: null,
        snapshot: {
          title: 'Track 1',
          artists: ['Test Artist'],
          albumTitle: null,
          durationMs: null,
          artworkUrl: null,
          provider: 'test',
          providerId: 'track 1',
        },
      },
    ]);

    vi.setSystemTime(Date.parse('2026-07-11T12:03:00Z'));
    SoundWrapper.fireEnded();

    await waitFor(() => {
      expect(Wrapper.events).toHaveLength(2);
    });
    expect(Wrapper.events[1]).toEqual({
      playId: '1',
      kind: 'finished',
      at: 1_783_771_200_000 + 180_000,
      positionMs: 0,
      seekToMs: null,
      snapshot: null,
    });
  });

  it('records a skipped event with the playback position when the user skips mid-track', async () => {
    await Wrapper.startPlayback(180);

    act(() => useSoundStore.getState().updatePlayback(150, 180));
    await PlayerBarWrapper.nextButton.click();

    await waitFor(() => {
      expect(Wrapper.events).toHaveLength(2);
    });
    expect(Wrapper.events[1]).toEqual({
      playId: '1',
      kind: 'skipped',
      at: 1_783_771_200_000,
      positionMs: 150_000,
      seekToMs: null,
      snapshot: null,
    });
  });

  it('records a stopped event when the user stops playback', async () => {
    await Wrapper.startPlayback();

    vi.setSystemTime(Date.parse('2026-07-11T12:00:30Z'));
    act(() => useSoundStore.getState().updatePlayback(150, 180));
    await QueueWrapper.clearButton.click();

    await waitFor(() => {
      expect(Wrapper.events).toHaveLength(2);
    });
    expect(Wrapper.events[1]).toEqual({
      playId: '1',
      kind: 'stopped',
      at: 1_783_771_200_000 + 30_000,
      positionMs: 150_000,
      seekToMs: null,
      snapshot: null,
    });
  });

  it('records pause and resume events with their timestamps', async () => {
    await Wrapper.startPlayback();

    vi.setSystemTime(Date.parse('2026-07-11T12:00:10Z'));
    await PlayerBarWrapper.pauseButton.click();

    vi.setSystemTime(Date.parse('2026-07-11T12:00:30Z'));
    await PlayerBarWrapper.playButton.click();

    await waitFor(() => {
      expect(Wrapper.events).toHaveLength(3);
    });
    expect(Wrapper.events[1]).toEqual({
      playId: '1',
      kind: 'paused',
      at: 1_783_771_200_000 + 10_000,
      positionMs: 0,
      seekToMs: null,
      snapshot: null,
    });
    expect(Wrapper.events[2]).toEqual({
      playId: '1',
      kind: 'resumed',
      at: 1_783_771_200_000 + 30_000,
      positionMs: 0,
      seekToMs: null,
      snapshot: null,
    });

    vi.setSystemTime(Date.parse('2026-07-11T12:00:35Z'));
    SoundWrapper.fireEnded();

    await waitFor(() => {
      expect(Wrapper.events).toHaveLength(4);
    });
    expect(Wrapper.events[3]).toEqual({
      playId: '1',
      kind: 'finished',
      at: 1_783_771_200_000 + 35_000,
      positionMs: 0,
      seekToMs: null,
      snapshot: null,
    });
  });

  it('records seeks with from and to positions', async () => {
    await Wrapper.startPlayback(180);

    await PlayerBarWrapper.seekBar.clickAtPercent(25);
    await PlayerBarWrapper.seekBar.clickAtPercent(25);
    vi.setSystemTime(Date.parse('2026-07-11T12:00:10Z'));
    await PlayerBarWrapper.seekBar.clickAtPercent(25);
    await PlayerBarWrapper.seekBar.clickAtPercent(10);

    await waitFor(() => {
      expect(Wrapper.events).toHaveLength(3);
    });
    expect(Wrapper.events[1]).toEqual({
      playId: '1',
      kind: 'seeked',
      at: 1_783_771_200_000 + 10_000,
      positionMs: 0,
      seekToMs: 45_000,
      snapshot: null,
    });
    expect(Wrapper.events[2]).toEqual({
      playId: '1',
      kind: 'seeked',
      at: 1_783_771_200_000 + 10_000,
      positionMs: 45_000,
      seekToMs: 18_000,
      snapshot: null,
    });
  });

  it('starts a new play for each repetition on repeat-one', async () => {
    await Wrapper.startPlayback();

    await PlayerBarWrapper.repeatButton.click();
    await PlayerBarWrapper.repeatButton.click();

    vi.setSystemTime(Date.parse('2026-07-11T12:03:00Z'));
    SoundWrapper.fireEnded();

    await waitFor(() => {
      expect(Wrapper.events).toHaveLength(2);
    });
    Wrapper.listenFor(30);

    await waitFor(() => {
      expect(Wrapper.events).toHaveLength(3);
    });
    expect(Wrapper.events[1]).toEqual({
      playId: '1',
      kind: 'finished',
      at: 1_783_771_200_000 + 180_000,
      positionMs: 0,
      seekToMs: null,
      snapshot: null,
    });
    expect(Wrapper.events[2]).toEqual({
      playId: '2',
      kind: 'started',
      at: 1_783_771_200_000 + 180_000,
      positionMs: 0,
      seekToMs: null,
      snapshot: {
        title: 'Track 1',
        artists: ['Test Artist'],
        albumTitle: null,
        durationMs: null,
        artworkUrl: null,
        provider: 'test',
        providerId: 'track 1',
      },
    });
  });

  it('does not start a new play when the same track rebuffers', async () => {
    await Wrapper.startPlayback();

    SoundWrapper.fireCanPlay();
    await act(() => Promise.resolve());

    expect(Wrapper.events).toHaveLength(1);
  });

  it('does not start a play for the next track before its source is loaded', async () => {
    await Wrapper.startPlayback();

    vi.setSystemTime(Date.parse('2026-07-11T12:03:00Z'));
    SoundWrapper.fireEnded();
    await waitFor(() => {
      expect(Wrapper.events).toHaveLength(2);
    });

    SoundWrapper.fireCanPlay();
    await act(() => Promise.resolve());

    expect(Wrapper.events.map((event) => event.kind)).toEqual([
      'started',
      'finished',
    ]);
  });

  it('records one play of the next track when the previous audio fires canplay while the next track is resolving', async () => {
    await StreamResolutionWrapper.streaming.register();
    await StreamResolutionWrapper.startQueuePlayback(['Track 1', 'Track 2']);

    Wrapper.listenFor(30);
    SoundWrapper.fireEnded();
    await StreamResolutionWrapper.streaming.waitForSearch('Track 2');

    SoundWrapper.fireCanPlay();
    await StreamResolutionWrapper.streaming.releaseSearch('Track 2');
    Wrapper.listenFor(30);
    await act(() => Promise.resolve());

    expect(Wrapper.timeline).toEqual([
      { playId: '1', kind: 'started', track: 'Track 1' },
      { playId: '1', kind: 'finished', track: 'Track 1' },
      { playId: '2', kind: 'started', track: 'Track 2' },
    ]);
  });

  it('records the album of a track played from the album view', async () => {
    providersHost.register(
      MetadataProviderBuilder.albumDetailsProvider().build(),
    );

    await AlbumWrapper.mountDirectly();
    await AlbumWrapper.addTrackToQueueViaContextMenu('Countdown');
    await SoundWrapper.playCurrentItem();
    SoundWrapper.fireCanPlay();
    Wrapper.listenFor(30);

    await waitFor(() => {
      expect(Wrapper.events).toHaveLength(1);
    });
    expect(Wrapper.events[0].snapshot).toEqual({
      title: 'Countdown',
      artists: ['John Coltrane'],
      albumTitle: 'Giant Steps',
      durationMs: null,
      artworkUrl: 'https://img/giant-steps-cover.jpg',
      provider: 'test-metadata-provider',
      providerId: 'track-1',
    });
  });

  it('records nothing when the user has turned listening history off', async () => {
    await Wrapper.mountWithoutWaitingForEvents();
    await Wrapper.historyToggle.toggle();

    await SoundWrapper.playCurrentItem();
    SoundWrapper.fireEnded();
    await act(() => Promise.resolve());

    expect(Wrapper.events).toHaveLength(0);
  });

  it('stops recording mid-play when the user turns listening history off', async () => {
    await Wrapper.startPlayback();

    await Wrapper.historyToggle.toggle();
    SoundWrapper.fireEnded();
    await act(() => Promise.resolve());

    expect(Wrapper.events).toHaveLength(1);
    expect(Wrapper.events[0].kind).toBe('started');
  });
});
