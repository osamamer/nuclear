import { render, RenderResult, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Track } from '@nuclearplayer/model';

import { usePlaylistStore } from '../stores/playlistStore';
import { PlaylistBuilder } from '../test/builders/PlaylistBuilder';
import { ConnectedPlaylistPicker } from './ConnectedPlaylistPicker';
import { ConnectedTrackContextMenu } from './ConnectedTrackContextMenu';

const user = userEvent.setup();

const roads: Track = {
  title: 'Roads',
  artists: [{ name: 'Portishead', roles: [] }],
  source: { provider: 'test', id: 'roads' },
};

export const ConnectedPlaylistPickerWrapper = {
  async seedPlaylists(...builders: PlaylistBuilder[]) {
    for (const builder of builders) {
      await usePlaylistStore.getState().putPlaylist(builder.build());
    }
  },

  async mount(): Promise<RenderResult> {
    const result = render(
      <>
        <ConnectedTrackContextMenu track={roads}>
          <button>Open</button>
        </ConnectedTrackContextMenu>
        <ConnectedPlaylistPicker />
      </>,
    );
    await user.click(screen.getByText('Open'));
    await user.click(screen.getByTestId('add-to-playlist-action'));
    await waitFor(() => expect(this.doneButton.element).toBeEnabled());
    return result;
  },

  get names() {
    return screen
      .getAllByRole('checkbox')
      .map((checkbox) => checkbox.getAttribute('aria-label'));
  },
  get emptyState() {
    return screen.getByTestId('playlist-picker-empty');
  },
  async waitUntilClosed() {
    await waitFor(() =>
      expect(screen.queryByTestId('playlist-picker')).not.toBeInTheDocument(),
    );
  },

  playlist(name: string) {
    return {
      get element() {
        return screen.getByRole('checkbox', { name });
      },
      async find() {
        return screen.findByRole('checkbox', { name });
      },
      async toggle() {
        await user.click(this.element);
      },
    };
  },

  async search(text: string) {
    await user.type(screen.getByTestId('playlist-picker-search'), text);
  },
  async clearSearch() {
    await user.clear(screen.getByTestId('playlist-picker-search'));
  },

  newPlaylist: {
    async open() {
      await user.click(screen.getByTestId('playlist-picker-new'));
    },
    get nameInput() {
      return screen.getByTestId('playlist-picker-new-name');
    },
    async create() {
      await user.click(screen.getByTestId('playlist-picker-create'));
    },
  },

  doneButton: {
    get element() {
      return screen.getByTestId('playlist-picker-done');
    },
    async click() {
      await user.click(this.element);
    },
  },
  cancelButton: {
    async click() {
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
    },
  },

  fixtures: {
    roads,
    playlist(name: string, ...tracks: Track[]) {
      return new PlaylistBuilder().withName(name).withItems(
        tracks.map((track, position) => ({
          id: `${name}-${position}`,
          track,
          addedAtIso: '2026-01-01T00:00:00.000Z',
        })),
      );
    },
  },

  async savedTitles() {
    const { index, loadPlaylist } = usePlaylistStore.getState();
    const playlists = await Promise.all(
      index.map((node) => loadPlaylist(node.id)),
    );
    return Object.fromEntries(
      playlists.map((playlist) => [
        playlist?.name,
        playlist?.items.map((item) => item.track.title),
      ]),
    );
  },
};
