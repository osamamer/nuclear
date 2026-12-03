import { waitFor } from '@testing-library/react';

import { useQueueStore } from '../../stores/queueStore';
import { useStartupStore } from '../../stores/startupStore';
import { PlaylistBuilder } from '../../test/builders/PlaylistBuilder';
import {
  createDiscoverWrapper,
  topArtist,
} from '../Discover/Discover.test-wrapper';
import { PlaylistDetailWrapper } from './PlaylistDetail.test-wrapper';

const commandMocks = await vi.hoisted(async () => {
  const { TauriCommandMocks } = await import('../../test/utils/commandMocks');
  return new TauriCommandMocks();
});

vi.mock('../../services/tauri/bindings', () => commandMocks.moduleFactory());

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn().mockResolvedValue(9100),
}));

const Discover = createDiscoverWrapper(commandMocks);

const OWN_SONGS = [
  'Airbag',
  'Paranoid Android',
  'Karma Police',
  'Let Down',
  'No Surprises',
  'Lucky',
];

const radioheadSong = (title: string) => ({
  id: title,
  addedAtIso: '2026-01-01T00:00:00.000Z',
  track: {
    title,
    artists: [{ name: 'Radiohead', roles: [] }],
    source: { provider: 'test', id: title },
  },
});

describe('Smart shuffle', () => {
  beforeEach(() => {
    Discover.init();
    useStartupStore.setState({ isStartingUp: false });
    Discover.seedRelatedMetadataProvider({
      Radiohead: { related: ['Björk', 'Muse'], topTracks: [] },
      Björk: { related: [], topTracks: ['Army of Me', 'Hyperballad'] },
      Muse: { related: [], topTracks: ['Starlight'] },
    });
    Discover.mockHistory({
      recentArtists: [topArtist('Radiohead', 4_000_000)],
      allTimeTracks: [],
    });
    Discover.seedPlaylist(
      new PlaylistBuilder()
        .withId('ok-computer')
        .withName('OK Computer')
        .withItems(OWN_SONGS.map(radioheadSong)),
    );
  });

  it('shuffles the playlist and adds a fitting new song after every three', async () => {
    await PlaylistDetailWrapper.mount('ok-computer');

    await PlaylistDetailWrapper.smartShuffle();

    await waitFor(() => expect(useQueueStore.getState().items).toHaveLength(8));
    const items = useQueueStore.getState().items;
    const suggested = items.filter((item) => item.isRecommendation);
    expect(suggested.map((item) => items.indexOf(item))).toEqual([3, 7]);
    suggested.forEach((item) =>
      expect(OWN_SONGS).not.toContain(item.track.title),
    );
    expect(
      items
        .filter((item) => !item.isRecommendation)
        .map((item) => item.track.title)
        .sort(),
    ).toEqual([...OWN_SONGS].sort());
  });
});
