import type { Track } from '@nuclearplayer/model';

import { usePlaylistStore } from '../../stores/playlistStore';
import { useQueueStore } from '../../stores/queueStore';
import { MetadataProviderBuilder } from '../../test/builders/MetadataProviderBuilder';
import { resetInMemoryTauriStore } from '../../test/utils/inMemoryTauriStore';
import { createMockTrack } from '../../test/utils/mockTrack';
import { providersHost } from '../providersHost';
import { applySongInfo, searchSongInfo } from './songInfo';

const rightSong: Track = {
  title: 'Creep',
  artists: [{ name: 'Radiohead', roles: ['primary'] }],
  album: { title: 'Pablo Honey' },
  source: { provider: 'test', id: 'radiohead-creep' },
};

describe('song info', () => {
  beforeEach(() => {
    resetInMemoryTauriStore();
    providersHost.clear();
    usePlaylistStore.setState({
      index: [],
      playlists: new Map(),
      loaded: false,
    });
    useQueueStore.setState({ items: [], currentIndex: 0 });
  });

  it('searches the metadata provider for songs by title', async () => {
    providersHost.register(
      new MetadataProviderBuilder()
        .withSearchCapabilities(['tracks'])
        .withSearchTracks(async ({ query }) =>
          query === 'creep' ? [rightSong] : [],
        )
        .build(),
    );

    expect(await searchSongInfo('creep')).toEqual([rightSong]);
  });

  it('replaces the wrong song in playlists and the queue', async () => {
    const wrongSong = createMockTrack('Creep');
    const playlistId = await usePlaylistStore.getState().createPlaylist('Mix');
    await usePlaylistStore
      .getState()
      .addTracks(playlistId, [wrongSong, createMockTrack('Other')]);
    useQueueStore.getState().addToQueue([wrongSong]);

    await applySongInfo(wrongSong, rightSong, playlistId);

    const playlist = usePlaylistStore.getState().playlists.get(playlistId);
    expect(playlist?.items.map((item) => item.track.artists[0].name)).toEqual([
      'Radiohead',
      'Test Artist',
    ]);
    expect(useQueueStore.getState().items[0].track.artists[0].name).toBe(
      'Radiohead',
    );
  });
});
