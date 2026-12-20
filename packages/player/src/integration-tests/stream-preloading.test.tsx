import { vi } from 'vitest';

import { StreamPreloadingWrapper as Wrapper } from './StreamPreloading.test-wrapper';

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn().mockResolvedValue(9100),
}));

describe('Preloading upcoming tracks', () => {
  it('resolves the next track while the current one plays and skips to it without searching again', async () => {
    await Wrapper.setup();
    await Wrapper.playQueue(['First', 'Second', 'Third']);

    await Wrapper.waitForPreloadOf('Second');
    await Wrapper.skipToNext();

    await Wrapper.waitUntilPlaying('Second');
    expect(Wrapper.service.searchCount('Second')).toBe(1);
  });

  it('preloads the track shuffle will play next and plays it without searching again', async () => {
    await Wrapper.setup({ preloadCount: 1, shuffle: true });
    await Wrapper.playQueue(['First', 'Second', 'Third', 'Fourth', 'Fifth']);

    const preloaded = await Wrapper.waitForAnyPreload();
    await Wrapper.skipToNext();

    await Wrapper.waitUntilPlaying(preloaded);
    expect(Wrapper.service.searchCount(preloaded)).toBe(1);
  });

  it('preloads a small window of upcoming tracks', async () => {
    await Wrapper.setup({ preloadCount: 2 });
    await Wrapper.playQueue(['First', 'Second', 'Third', 'Fourth']);

    await Wrapper.waitForPreloadOf('Third');

    expect(Wrapper.service.searches).toEqual(['First', 'Second', 'Third']);
  });

  it('does not preload anything when preloading is turned off', async () => {
    await Wrapper.setup({ preloadCount: 0 });
    await Wrapper.playQueue(['First', 'Second']);

    await Wrapper.waitUntilPlaying('First');

    expect(Wrapper.service.searches).toEqual(['First']);
  });

  it('drops a pending preload when its track is removed from the queue', async () => {
    await Wrapper.setup({ preloadCount: 3 });
    Wrapper.service.holdSearch('Second');
    Wrapper.service.holdSearch('Third');
    await Wrapper.playQueue(['First', 'Second', 'Third', 'Fourth']);

    await Wrapper.removeFromQueue('Fourth');
    Wrapper.service.releaseSearch('Second');
    Wrapper.service.releaseSearch('Third');
    await Wrapper.waitForPreloadOf('Second');
    await Wrapper.waitForPreloadOf('Third');

    expect(Wrapper.service.searches).not.toContain('Fourth');
  });

  it('keeps resolving a track whose stream timed out and plays it once it is ready', async () => {
    await Wrapper.setup({ preloadCount: 0 });
    Wrapper.service.timeOutStreamOnce('First');

    await Wrapper.playQueue(['First']);

    await Wrapper.waitUntilPlaying('First');
    expect(Wrapper.service.streamRequests).toEqual([
      'First stream',
      'First stream',
    ]);
  });
});
