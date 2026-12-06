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
      await findDownloadedTrack(
        track('nuclear-legacy', '0000000000000000000000'),
      ),
    ).toBeUndefined();
  });
});
