import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { registerBuiltInCoreSettings } from '../services/coreSettings';
import { providersHost } from '../services/providersHost';
import { useHistoryStore } from '../stores/historyStore';
import { setSetting } from '../stores/settingsStore';
import { useSoundStore } from '../stores/soundStore';
import type { TauriCommandMocks } from '../test/utils/commandMocks';
import { ok } from '../test/utils/commandMocks';
import { QueueWrapper } from './Queue.test-wrapper';
import { SoundWrapper } from './Sound.test-wrapper';

export const createListeningHistoryWrapper = (
  commandMocks: TauriCommandMocks,
) => ({
  async init() {
    commandMocks.reset();
    commandMocks.command('historyRecordEvent').mockResolvedValue(ok(null));
    useHistoryStore.setState({ currentPlayId: null });
    QueueWrapper.initQueue([]);
    providersHost.clear();
    registerBuiltInCoreSettings();
    await setSetting('core.history.enabled', true);
    await setSetting('core.playback.repeat', 'off');

    let uuidSequence = 0;
    vi.spyOn(globalThis.crypto, 'randomUUID').mockImplementation(
      () => String(++uuidSequence) as ReturnType<Crypto['randomUUID']>,
    );
  },

  get events() {
    return commandMocks
      .command('historyRecordEvent')
      .mock.calls.map(([event]) => event);
  },

  get timeline() {
    const events = this.events;
    const startedTitles = new Map(
      events
        .filter((event) => event.kind === 'started')
        .map((event) => [event.playId, event.snapshot?.title]),
    );
    return events.map((event) => ({
      playId: event.playId,
      kind: event.kind,
      track: startedTitles.get(event.playId),
    }));
  },

  listenFor(seconds: number, durationSeconds = 180) {
    const startedAt = Date.now();
    act(() => {
      for (let elapsed = 1; elapsed <= seconds; elapsed++) {
        vi.setSystemTime(startedAt + elapsed * 1000);
        useSoundStore.getState().updatePlayback(elapsed, durationSeconds);
      }
    });
  },

  async startPlayback(durationSeconds?: number) {
    await this.startPlaybackWithoutListening(durationSeconds);
    const startedAt = Date.now();
    this.listenFor(30, durationSeconds);
    vi.setSystemTime(startedAt);
    act(() => useSoundStore.getState().updatePlayback(0, durationSeconds ?? 0));

    await waitFor(() => {
      expect(this.events).toHaveLength(1);
    });
  },

  async startPlaybackWithoutListening(durationSeconds?: number) {
    await QueueWrapper.mount();
    await SoundWrapper.initAndPlay();
    SoundWrapper.fireCanPlay(durationSeconds);
  },

  async mountWithoutWaitingForEvents() {
    await QueueWrapper.mount();
    SoundWrapper.initQueue();
  },

  historyToggle: {
    async toggle() {
      await userEvent.click(
        await screen.findByRole('button', { name: 'Preferences' }),
      );
      await userEvent.click(
        await screen.findByRole('button', { name: 'General' }),
      );
      await userEvent.click(
        await screen.findByRole('switch', {
          name: 'Record listening history',
        }),
      );
    },
  },
});
