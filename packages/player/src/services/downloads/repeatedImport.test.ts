import { LazyStore } from '@tauri-apps/plugin-store';

import { usePlaylistDownloadProgressStore } from '../../stores/playlistDownloadProgressStore';
import { usePlaylistStore } from '../../stores/playlistStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { PlaylistBuilder } from '../../test/builders/PlaylistBuilder';
import { playlistFileService } from '../playlistFileService';
import { startPlaylistDownloadService } from './playlistDownloadService';
import { findDownloadedTrack, trackDownloadKey } from './trackDownloadCatalog';

vi.mock('../playlistFileService', () => ({
  playlistFileService: { loadPlaylist: vi.fn() },
}));

vi.mock('../tauri/trackDownloads', () => ({
  trackFileExists: async () => true,
}));

it('reuses files from a repeated import even when the original entries come last and still queues new music', async () => {
  const builder = new PlaylistBuilder().withId('selected').withTrackCount(12);
  const playlist = builder.build();
  const originals = playlist.items.slice(0, 10);
  const copies = originals.map(({ track }, index) => ({
    id: 'copy-' + index,
    addedAtIso: '2026-11-21T16:22:51.486Z',
    track: { ...track, source: { provider: 'youtube', id: 'video-' + index } },
  }));
  const unknown = {
    ...playlist.items[10],
    addedAtIso: copies[0].addedAtIso,
    track: {
      ...playlist.items[10].track,
      source: { provider: 'youtube', id: 'uncertain' },
    },
  };
  const newSong = playlist.items[11];
  playlist.items = [...copies, unknown, ...originals, newSong];
  const store = new LazyStore('downloads.json');
  await store.set(
    'tracks',
    Object.fromEntries(
      originals.map(({ track }, index) => [
        trackDownloadKey(track),
        { fileName: index + '.m4a' },
      ]),
    ),
  );
  vi.mocked(playlistFileService.loadPlaylist).mockResolvedValue(playlist);
  useSettingsStore.setState({
    values: {
      'core.playback.autoDownloadPlaylists': true,
      'core.playback.autoDownloadPlaylistIds': ['selected'],
    },
  });
  usePlaylistStore.setState({
    index: [builder.buildIndexEntry()],
    playlists: new Map(),
    loaded: true,
  });
  startPlaylistDownloadService();
  await vi.waitFor(() =>
    expect(usePlaylistDownloadProgressStore.getState().queuedCount).toBe(1),
  );
  expect(
    usePlaylistDownloadProgressStore.getState().queuedDownloads[0].title,
  ).toBe(newSong.track.title);
  expect(await findDownloadedTrack(copies[0].track)).toBe('0.m4a');
  expect(await findDownloadedTrack(unknown.track)).toBeUndefined();
});
