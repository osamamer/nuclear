import * as dialog from '@tauri-apps/plugin-dialog';
import * as fs from '@tauri-apps/plugin-fs';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, type Mock } from 'vitest';

import type { PlaylistItem } from '@nuclearplayer/model';

import { PlayerBarWrapper } from '../../integration-tests/PlayerBar.test-wrapper';
import { QueueWrapper } from '../../integration-tests/Queue.test-wrapper';
import { providersHost } from '../../services/providersHost';
import { useLayoutStore } from '../../stores/layoutStore';
import { usePlaylistPreferencesStore } from '../../stores/playlistPreferencesStore';
import { usePlaylistStore } from '../../stores/playlistStore';
import { useQueueStore } from '../../stores/queueStore';
import { useSoundStore } from '../../stores/soundStore';
import { useStartupStore } from '../../stores/startupStore';
import { MetadataProviderBuilder } from '../../test/builders/MetadataProviderBuilder';
import { PlaylistBuilder } from '../../test/builders/PlaylistBuilder';
import {
  createMockCandidate,
  createMockStream,
  StreamingProviderBuilder,
} from '../../test/builders/StreamingProviderBuilder';
import { resetInMemoryTauriStore } from '../../test/utils/inMemoryTauriStore';
import { createMockTrack } from '../../test/utils/mockTrack';
import { mockUuid } from '../../test/utils/mockUuid';
import { PlaylistsWrapper } from '../Playlists/Playlists.test-wrapper';
import { SongWrapper } from '../Song/Song.test-wrapper';
import { PlaylistDetailWrapper } from './PlaylistDetail.test-wrapper';

vi.mock('@tauri-apps/plugin-dialog', () => ({
  open: vi.fn(),
  save: vi.fn(),
}));

vi.mock('@tauri-apps/plugin-fs', () => ({
  readTextFile: vi.fn(),
  writeTextFile: vi.fn(),
}));

const toastError = vi.fn();
const toastSuccess = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => toastError(...args),
    success: (...args: unknown[]) => toastSuccess(...args),
    loading: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn().mockResolvedValue(9100),
}));

const defaultPlaylist = () =>
  new PlaylistBuilder()
    .withId('test-playlist')
    .withName('Test Playlist')
    .withTrackNames(['Giant Steps', 'So What']);

describe('PlaylistDetail view', () => {
  beforeEach(() => {
    mockUuid.reset();
    resetInMemoryTauriStore();
    useQueueStore.setState({ items: [], currentIndex: 0 });
    useStartupStore.setState({ isStartingUp: false });
    usePlaylistPreferencesStore.setState({ lastPlayedByPlaylist: {} });
    providersHost.clear();
    PlaylistDetailWrapper.seedPlaylist(defaultPlaylist());
    (dialog.save as Mock).mockResolvedValue(null);
    toastError.mockClear();
  });

  it('(Snapshot) renders playlist detail with tracks', async () => {
    PlaylistDetailWrapper.seedPlaylist(
      defaultPlaylist()
        .withCreatedAt('2024-01-15T10:00:00.000Z')
        .withLastModified('2024-01-15T10:00:00.000Z'),
    );
    const { getByTestId } = await PlaylistDetailWrapper.mount('test-playlist');

    expect(getByTestId('player-workspace-main')).toMatchSnapshot();
  });

  it('highlights the playlist in the expanded sidebar when a version starts playing from it', async () => {
    useLayoutStore.setState({ playlistsExpanded: true });
    providersHost.register(
      new StreamingProviderBuilder()
        .withSearchForTrack(async () => [
          createMockCandidate('live-version', 'Giant Steps (Live)'),
        ])
        .build(),
    );
    await PlaylistDetailWrapper.mount('test-playlist');

    await PlaylistDetailWrapper.playTrackVersion(
      'Giant Steps',
      'Giant Steps (Live)',
    );

    await waitFor(() => {
      expect(
        PlaylistsWrapper.playlistEqualizer('Test Playlist'),
      ).toHaveAttribute('data-paused', 'false');
    });
  });

  it('continues from the selected song and keeps earlier playback and explicit queue entries', async () => {
    PlaylistDetailWrapper.seedPlaylist(
      defaultPlaylist().withTrackNames(['Prelude', 'So What', 'Finale']),
    );
    const queue = useQueueStore.getState();
    queue.replaceQueue(
      ['Earlier', 'Playing', 'Old continuation'].map(createMockTrack),
      'old-playlist',
      1,
    );
    queue.addToQueue([createMockTrack('Queued manually')]);
    queue.addNext([createMockTrack('Play next')]);

    await PlaylistDetailWrapper.mount('test-playlist');
    act(() => useSoundStore.getState().play());
    await PlaylistDetailWrapper.playTrack('So What');

    expect(queue.getCurrentItem()?.track.title).toBe('So What');
    expect(QueueWrapper.getItems().map((track) => track.title)).toEqual([
      'Earlier',
      'Playing',
      'So What',
      'Play next',
      'Queued manually',
      'Finale',
    ]);

    act(queue.goToPrevious);
    expect(queue.getCurrentItem()?.track.title).toBe('Playing');
    act(queue.goToPrevious);
    expect(queue.getCurrentItem()?.track.title).toBe('Earlier');
  });

  it('marks the playing song with an indicator after its title', async () => {
    const playlist = usePlaylistStore
      .getState()
      .playlists.get('test-playlist')!;
    useQueueStore.getState().playPlaylist(
      playlist.items.map((item) => item.track),
      playlist.id,
      1,
    );

    await PlaylistDetailWrapper.mount('test-playlist');
    act(() => useSoundStore.getState().play());

    expect(PlaylistDetailWrapper.nowPlaying.title).toBe('So What');
    expect(PlaylistDetailWrapper.nowPlaying.indicatorFollowsTitle).toBe(true);
  });

  it('opens the song page from a title without playing the song', async () => {
    await PlaylistDetailWrapper.mount('test-playlist');

    await PlaylistDetailWrapper.openSong('Giant Steps');

    expect(await SongWrapper.findTitle()).toBe('Giant Steps');
    expect(useQueueStore.getState().items).toEqual([]);
  });

  it('scrolls the playlist header away with the tracks', async () => {
    await PlaylistDetailWrapper.mount('test-playlist');

    expect(PlaylistDetailWrapper.scrollingHeader).toContainElement(
      PlaylistDetailWrapper.title.display,
    );
  });

  it('displays the playlist name', async () => {
    await PlaylistDetailWrapper.mount('test-playlist');

    expect(PlaylistDetailWrapper.title.display).toHaveTextContent(
      'Test Playlist',
    );
  });

  it('shows when the playlist was created, updated, and last played', async () => {
    PlaylistDetailWrapper.seedPlaylist(
      defaultPlaylist()
        .withCreatedAt('2024-01-15T10:00:00.000Z')
        .withLastModified('2024-03-20T10:00:00.000Z'),
    );
    usePlaylistPreferencesStore.setState({
      lastPlayedByPlaylist: {
        'test-playlist': Date.parse('2024-05-01T10:00:00.000Z'),
      },
    });

    await PlaylistDetailWrapper.mount('test-playlist');

    expect(PlaylistDetailWrapper.dates).toHaveTextContent(/Created .*2024/);
    expect(PlaylistDetailWrapper.dates).toHaveTextContent(/Updated .*2024/);
    expect(PlaylistDetailWrapper.dates).toHaveTextContent(/Played .*2024/);
  });

  it('shows read-only badge for external playlists', async () => {
    PlaylistDetailWrapper.seedPlaylist(
      new PlaylistBuilder()
        .withId('external-playlist')
        .withName('External Playlist')
        .readOnly()
        .withOrigin({ provider: 'example-music', id: 'ext-1' })
        .withTrackNames(['Track A']),
    );

    await PlaylistDetailWrapper.mount('external-playlist');

    expect(PlaylistDetailWrapper.readOnlyBadge).toBeInTheDocument();
  });

  it('shows tooltip on read-only badge hover', async () => {
    PlaylistDetailWrapper.seedPlaylist(
      new PlaylistBuilder()
        .withId('external-playlist')
        .withName('External Playlist')
        .readOnly()
        .withOrigin({ provider: 'example-music', id: 'ext-1' })
        .withTrackNames(['Track A']),
    );

    await PlaylistDetailWrapper.mount('external-playlist');

    await userEvent.hover(screen.getByTestId('read-only-badge'));

    await vi.waitFor(() => {
      expect(screen.getByRole('tooltip')).toHaveTextContent(
        'This playlist is from example-music and is read-only. Save a local copy to edit it.',
      );
    });
  });

  it('deletes playlist and navigates back to playlists list', async () => {
    await PlaylistDetailWrapper.mount('test-playlist');

    await PlaylistDetailWrapper.deleteDialog.openFromActions();
    expect(PlaylistDetailWrapper.deleteDialog.isOpen()).toBe(true);

    await PlaylistDetailWrapper.deleteDialog.confirmButton.click();

    await vi.waitFor(() => {
      expect(PlaylistDetailWrapper.playlistsListView).toBeInTheDocument();
    });
  });

  it('adds all tracks to queue and plays', async () => {
    providersHost.register(
      new StreamingProviderBuilder()
        .withSearchForTrack(async (artist: string, title: string) => [
          createMockCandidate(`candidate-${title}`, `${artist} - ${title}`),
        ])
        .build(),
    );

    await PlaylistDetailWrapper.mount('test-playlist');

    await PlaylistDetailWrapper.playButton.click();

    const queueItems = QueueWrapper.getItems();
    expect(queueItems).toHaveLength(2);
    expect(queueItems[0]?.title).toBe('Giant Steps');
    expect(queueItems[1]?.title).toBe('So What');
    await waitFor(() => {
      expect(PlayerBarWrapper.isPlaying).toBe(true);
    });
  });

  it('asks the streaming provider for fresh streams even when the playlist contains previously resolved candidates', async () => {
    const staleItem: PlaylistItem = {
      id: 'stale-item-1',
      addedAtIso: new Date().toISOString(),
      track: {
        title: 'Paranoid Android',
        artists: [{ name: 'Radiohead', roles: ['primary'] }],
        source: { provider: 'test', id: 'paranoid-android' },
        streamCandidates: [
          {
            id: 'stale-candidate',
            title: 'Paranoid Android',
            failed: false,
            source: { provider: 'yt', id: 'stale-yt-id' },
            stream: {
              url: 'https://stale.example.com/expired.m4a?token=dead',
              protocol: 'https',
              source: { provider: 'yt', id: 'stale-yt-id' },
            },
            lastResolvedAtIso: new Date(Date.now() - 1000).toISOString(),
          },
        ],
      },
    };

    PlaylistDetailWrapper.seedPlaylist(
      new PlaylistBuilder()
        .withId('stale-playlist')
        .withName('OK Computer')
        .withItems([staleItem]),
    );

    providersHost.register(
      MetadataProviderBuilder.albumDetailsProvider().build(),
    );
    const searchForTrack = vi.fn(async (artist: string, title: string) => [
      createMockCandidate(`fresh-${title}`, `${artist} - ${title}`),
    ]);
    const getStreamUrl = vi.fn(async (candidateId: string) =>
      createMockStream(candidateId, { mimeType: 'audio/mpeg' }),
    );
    providersHost.register(
      new StreamingProviderBuilder()
        .withSearchForTrack(searchForTrack)
        .withGetStreamUrl(getStreamUrl)
        .build(),
    );

    await PlaylistDetailWrapper.mount('stale-playlist');
    await PlaylistDetailWrapper.playButton.click();

    await waitFor(() => {
      expect(searchForTrack).toHaveBeenCalledWith(
        'Radiohead',
        'Paranoid Android',
        undefined,
      );
    });
    await waitFor(() => {
      expect(getStreamUrl).toHaveBeenCalledWith('fresh-Paranoid Android');
    });
  });

  it('shows empty state when playlist has no tracks', async () => {
    PlaylistDetailWrapper.seedPlaylist(
      new PlaylistBuilder().withId('empty-playlist').withName('Empty Playlist'),
    );

    await PlaylistDetailWrapper.mount('empty-playlist');

    expect(PlaylistDetailWrapper.emptyState).toBeInTheDocument();
    expect(PlaylistDetailWrapper.trackTable).not.toBeInTheDocument();
  });

  it('removes the selected track through its right-click menu', async () => {
    await PlaylistDetailWrapper.mount('test-playlist');

    expect(PlaylistDetailWrapper.trackTitle('Giant Steps')).toBeInTheDocument();
    expect(PlaylistDetailWrapper.trackTitle('So What')).toBeInTheDocument();

    await PlaylistDetailWrapper.removeTrack('Giant Steps');

    await vi.waitFor(() => {
      expect(
        PlaylistDetailWrapper.trackTitle('Giant Steps'),
      ).not.toBeInTheDocument();
    });
    expect(PlaylistDetailWrapper.trackTitle('So What')).toBeInTheDocument();
  });

  it('does not offer track removal from a read-only playlist', async () => {
    PlaylistDetailWrapper.seedPlaylist(
      new PlaylistBuilder()
        .withId('readonly-playlist')
        .withName('Read-Only Playlist')
        .readOnly()
        .withOrigin({ provider: 'example-music', id: 'ext-1' })
        .withTrackNames(['Track A', 'Track B']),
    );

    await PlaylistDetailWrapper.mount('readonly-playlist');

    await PlaylistDetailWrapper.openTrackMenu('Track B');
    expect(PlaylistDetailWrapper.trackMenuLabels).not.toContain(
      'Remove from playlist',
    );
  });

  it('enables reorder for editable playlists', async () => {
    await PlaylistDetailWrapper.mount('test-playlist');

    const rows = screen.getAllByTestId('track-row');
    expect(rows[0]).toHaveAttribute('aria-disabled', 'false');
  });

  it('does not enable reorder for read-only playlists', async () => {
    PlaylistDetailWrapper.seedPlaylist(
      new PlaylistBuilder()
        .withId('readonly-playlist')
        .withName('Read-Only')
        .readOnly()
        .withOrigin({ provider: 'example-music', id: 'ext-1' })
        .withTrackNames(['Track A', 'Track B']),
    );

    await PlaylistDetailWrapper.mount('readonly-playlist');

    const rows = screen.getAllByTestId('track-row');
    expect(rows[0]).toHaveAttribute('aria-disabled', 'true');
  });

  it('adds all tracks to queue without clearing', async () => {
    useQueueStore.getState().addToQueue([
      {
        title: 'Existing Track',
        artists: [],
        source: { provider: 'test', id: 'existing' },
      },
    ]);

    await PlaylistDetailWrapper.mount('test-playlist');

    await PlaylistDetailWrapper.addToQueueFromActions();

    const queueItems = QueueWrapper.getItems();
    expect(queueItems).toHaveLength(3);
    expect(queueItems[0]?.title).toBe('Existing Track');
    expect(queueItems[1]?.title).toBe('Giant Steps');
    expect(queueItems[2]?.title).toBe('So What');
  });

  it('displays artwork from track thumbnails', async () => {
    PlaylistDetailWrapper.seedPlaylist(
      new PlaylistBuilder()
        .withId('art-playlist')
        .withName('Playlist With Art')
        .withTrackArtworks([
          'https://example.com/album1.jpg',
          'https://example.com/album2.jpg',
          'https://example.com/album3.jpg',
          'https://example.com/album4.jpg',
        ]),
    );

    await PlaylistDetailWrapper.mount('art-playlist');

    expect(PlaylistDetailWrapper.artworkImages.length).toBeGreaterThan(0);
  });

  it('renames the playlist via the edit button', async () => {
    await PlaylistDetailWrapper.mount('test-playlist');

    await PlaylistDetailWrapper.title.edit('Renamed Playlist');

    await vi.waitFor(() => {
      expect(PlaylistDetailWrapper.title.display).toHaveTextContent(
        'Renamed Playlist',
      );
    });
  });

  it('does not show edit button for read-only playlists', async () => {
    PlaylistDetailWrapper.seedPlaylist(
      new PlaylistBuilder()
        .withId('readonly-playlist')
        .withName('Read-Only')
        .readOnly()
        .withOrigin({ provider: 'example-music', id: 'ext-1' })
        .withTrackNames(['Track A']),
    );

    await PlaylistDetailWrapper.mount('readonly-playlist');

    expect(PlaylistDetailWrapper.editButton.element).not.toBeInTheDocument();
  });

  it('edits the playlist description', async () => {
    PlaylistDetailWrapper.seedPlaylist(
      defaultPlaylist().withDescription('Old description'),
    );

    await PlaylistDetailWrapper.mount('test-playlist');

    expect(PlaylistDetailWrapper.description.display).toHaveTextContent(
      'Old description',
    );

    await PlaylistDetailWrapper.description.edit('New description');

    await vi.waitFor(() => {
      expect(PlaylistDetailWrapper.description.display).toHaveTextContent(
        'New description',
      );
    });
  });

  it('does not show description when empty', async () => {
    await PlaylistDetailWrapper.mount('test-playlist');

    expect(PlaylistDetailWrapper.description.display).not.toBeInTheDocument();
  });

  describe('JSON export', () => {
    it('exports playlist as JSON file via save dialog', async () => {
      const expectedPath = '/downloads/Test Playlist.json';
      (dialog.save as Mock).mockResolvedValue(expectedPath);

      await PlaylistDetailWrapper.mount('test-playlist');
      await PlaylistDetailWrapper.exportJsonOption.click();

      expect(dialog.save).toHaveBeenCalledWith(
        expect.objectContaining({
          defaultPath: 'Test Playlist.json',
          filters: [{ name: 'JSON Files', extensions: ['json'] }],
        }),
      );

      expect(fs.writeTextFile).toHaveBeenCalledWith(
        expectedPath,
        expect.any(String),
      );

      const writtenJson = (fs.writeTextFile as Mock).mock.calls[0][1];
      const parsed = JSON.parse(writtenJson);
      expect(parsed.version).toBe(1);
      expect(parsed.playlist.name).toBe('Test Playlist');
      expect(parsed.playlist.items).toHaveLength(2);

      await vi.waitFor(() => {
        expect(toastSuccess).toHaveBeenCalledWith('Playlist exported');
      });
    });

    it('does nothing when the user cancels the save dialog', async () => {
      (dialog.save as Mock).mockResolvedValueOnce(null);

      await PlaylistDetailWrapper.mount('test-playlist');
      await PlaylistDetailWrapper.exportJsonOption.click();

      expect(fs.writeTextFile).not.toHaveBeenCalled();
    });

    it('shows an error toast when writing the file fails', async () => {
      (dialog.save as Mock).mockResolvedValueOnce(
        '/downloads/Test Playlist.json',
      );
      (fs.writeTextFile as Mock).mockRejectedValueOnce(
        new Error('Permission denied'),
      );

      await PlaylistDetailWrapper.mount('test-playlist');
      await PlaylistDetailWrapper.exportJsonOption.click();

      await vi.waitFor(() => {
        expect(toastError).toHaveBeenCalledWith('Failed to export playlist', {
          description: 'Permission denied',
        });
      });
    });

    it('shows an error toast when the save dialog fails', async () => {
      (dialog.save as Mock).mockRejectedValueOnce(
        new Error('Dialog unavailable'),
      );

      await PlaylistDetailWrapper.mount('test-playlist');
      await PlaylistDetailWrapper.exportJsonOption.click();

      await vi.waitFor(() => {
        expect(toastError).toHaveBeenCalledWith('Failed to export playlist', {
          description: 'Dialog unavailable',
        });
      });
    });
  });
});
