import type { Track } from '@nuclearplayer/model';

import {
  findDownloadedTrack,
  saveDownloadedTrack,
} from './trackDownloadCatalog';

vi.mock('../tauri/trackDownloads', () => ({
  trackFileExists: () => Promise.resolve(true),
}));

const track = (provider: string, id: string): Track => ({
  title: 'Twilight',
  artists: [{ name: 'bôa', roles: [] }],
  source: { provider, id },
});

describe('trackDownloadCatalog', () => {
  it('finds a Spotify download for the same song imported from legacy Nuclear', async () => {
    await saveDownloadedTrack(
      track('spotify', 'spotify:track:6d67Xv8ms2noA8wWFLiPDN'),
      'twilight.m4a',
    );

    expect(
      await findDownloadedTrack(
        track('nuclear-legacy', '6d67Xv8ms2noA8wWFLiPDN'),
      ),
    ).toBe('twilight.m4a');
  });

  it('finds a legacy Nuclear download for the same song from Spotify', async () => {
    await saveDownloadedTrack(
      track('nuclear-legacy', '3QFInJAm9eyaho5vBzxInN'),
      'family-ties.m4a',
    );

    expect(
      await findDownloadedTrack(
        track('spotify', 'spotify:track:3QFInJAm9eyaho5vBzxInN'),
      ),
    ).toBe('family-ties.m4a');
  });

  it('does not match a different song', async () => {
    expect(
      await findDownloadedTrack({
        ...track('nuclear-legacy', '0000000000000000000000'),
        title: 'Another song',
      }),
    ).toBeUndefined();
  });

  it('reuses the exact video saved under a different provider and respects a new pick', async () => {
    const original = {
      ...track('spotify', 'track1'),
      title: 'Studio recording',
    };
    const imported = { ...track('youtube', 'video1'), title: 'Another title' };
    await saveDownloadedTrack(original, 'studio.m4a', 'video1');
    expect(await findDownloadedTrack(imported)).toBe('studio.m4a');
    expect(await findDownloadedTrack(imported, 'video2')).toBeUndefined();
  });

  it('recognizes older downloads across different artist spellings and rounded durations', async () => {
    const original = {
      ...track('spotify', 'track2'),
      title: 'Konna Netlaka',
      artists: [{ name: 'Fairuz', roles: [] }],
      durationMs: 202997,
    };
    await saveDownloadedTrack(original, 'konna.m4a');
    const imported = {
      ...track('youtube', 'video2'),
      title: original.title,
      artists: [{ name: 'Fairouz', roles: [] }],
      durationMs: 203000,
    };
    expect(await findDownloadedTrack(imported)).toBe('konna.m4a');
    expect(
      await findDownloadedTrack({ ...imported, durationMs: 283000 }),
    ).toBeUndefined();
    expect(await findDownloadedTrack(imported, 'other')).toBeUndefined();
  });
});
