import { act, waitFor } from '@testing-library/react';

import { providersHost } from '../services/providersHost';
import { useQueueStore } from '../stores/queueStore';
import { setSetting, useSettingsStore } from '../stores/settingsStore';
import { useSoundStore } from '../stores/soundStore';
import { useStartupStore } from '../stores/startupStore';
import {
  createMockCandidate,
  createMockStream,
  StreamingProviderBuilder,
} from '../test/builders/StreamingProviderBuilder';
import { createQueueItem } from '../test/fixtures/queue';
import { PlayerBarWrapper } from './PlayerBar.test-wrapper';
import { QueueWrapper } from './Queue.test-wrapper';
import { SoundWrapper } from './Sound.test-wrapper';

const TIMEOUT_MESSAGE = 'yt-dlp took longer than 40 seconds and was stopped';

class FakeStreamingService {
  readonly searches: string[] = [];
  readonly streamRequests: string[] = [];
  private readonly heldSearches = new Map<string, PromiseWithResolvers<void>>();
  private readonly timeoutsLeft = new Map<string, number>();

  holdSearch(title: string) {
    this.heldSearches.set(title, Promise.withResolvers<void>());
  }

  releaseSearch(title: string) {
    this.heldSearches.get(title)?.resolve();
  }

  timeOutStreamOnce(title: string) {
    this.timeoutsLeft.set(`${title} stream`, 1);
  }

  async search(title: string) {
    this.searches.push(title);
    await this.heldSearches.get(title)?.promise;
    return [createMockCandidate(`${title} stream`, title)];
  }

  async stream(candidateId: string) {
    this.streamRequests.push(candidateId);
    const timeouts = this.timeoutsLeft.get(candidateId) ?? 0;
    if (timeouts > 0) {
      this.timeoutsLeft.set(candidateId, timeouts - 1);
      throw new Error(TIMEOUT_MESSAGE);
    }
    return createMockStream(candidateId, { mimeType: 'audio/mpeg' });
  }

  searchCount(title: string) {
    return this.searches.filter((searched) => searched === title).length;
  }
}

export const StreamPreloadingWrapper = {
  service: new FakeStreamingService(),

  async setup({
    preloadCount = 2,
    shuffle = false,
  }: { preloadCount?: number; shuffle?: boolean } = {}) {
    providersHost.clear();
    useSoundStore.setState({ src: null, status: 'stopped', seek: 0 });
    useStartupStore.setState({ isStartingUp: false });
    useSettingsStore
      .getState()
      .setValue('core.playback.streamExpiryMs', 3600000);
    useSettingsStore
      .getState()
      .setValue('core.playback.streamResolutionRetries', 1);
    useSettingsStore
      .getState()
      .setValue('core.playback.preloadCount', preloadCount);
    await setSetting('core.playback.streamVerification', false);
    await setSetting('core.playback.shuffle', shuffle);
    await setSetting('core.playback.repeat', 'off');

    const service = new FakeStreamingService();
    this.service = service;
    providersHost.register(
      new StreamingProviderBuilder()
        .withSearchForTrack((_artist, title) => service.search(title))
        .withGetStreamUrl((candidateId) => service.stream(candidateId))
        .build(),
    );
  },

  async playQueue(titles: string[]) {
    QueueWrapper.initQueue(titles.map((title) => createQueueItem(title)));
    await QueueWrapper.mount();
    await waitFor(() => {
      expect(useSoundStore.getState().src).not.toBeNull();
    });
    await PlayerBarWrapper.playButton.click();
    SoundWrapper.fireCanPlay();
  },

  async waitForPreloadOf(title: string) {
    await waitFor(() => {
      expect(this.service.streamRequests).toContain(`${title} stream`);
    });
    await waitFor(() => {
      expect(
        this.itemNamed(title)?.track.streamCandidates?.[0]?.stream,
      ).toBeDefined();
    });
  },

  async skipToNext() {
    await act(async () => {
      useSoundStore.setState({ seek: 0, duration: 0 });
    });
    await PlayerBarWrapper.nextButton.click();
  },

  async select(title: string) {
    await QueueWrapper.selectItem(title);
  },

  async removeFromQueue(title: string) {
    await QueueWrapper.removeItemByTitle(title);
  },

  async waitUntilPlaying(title: string) {
    await waitFor(() => {
      expect(this.playingStreamUrl).toBe(
        `https://example.com/${title} stream.mp3`,
      );
    });
  },

  async waitForQueueError(title: string, message: string) {
    await waitFor(() => {
      expect(
        QueueWrapper.getItems().find((item) => item.title === title)?.error,
      ).toBe(message);
    });
  },

  async waitForAnyPreload(): Promise<string> {
    let preloaded: string | undefined;
    await waitFor(() => {
      preloaded = useQueueStore
        .getState()
        .items.find(
          (item, index) =>
            index !== useQueueStore.getState().currentIndex &&
            item.track.streamCandidates?.[0]?.stream,
        )?.track.title;
      expect(preloaded).toBeDefined();
    });
    return preloaded!;
  },

  itemNamed(title: string) {
    return useQueueStore
      .getState()
      .items.find((item) => item.track.title === title);
  },

  get playingStreamUrl() {
    const proxiedUrl = useSoundStore.getState().src?.url ?? '';
    const encoded = proxiedUrl.slice(proxiedUrl.lastIndexOf('/') + 1);
    return atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
  },
};
