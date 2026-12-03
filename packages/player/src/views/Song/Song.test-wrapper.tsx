import { createMemoryHistory, createRouter } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Track } from '@nuclearplayer/model';

import App from '../../App';
import { routeTree } from '../../routeTree.gen';
import { useFavoritesStore } from '../../stores/favoritesStore';

const user = userEvent.setup();

export const SongWrapper = {
  async mount(track: Track) {
    useFavoritesStore.setState({
      tracks: [{ ref: track, addedAtIso: '2026-01-01T00:00:00Z' }],
      albums: [],
      artists: [],
      loaded: true,
    });
    const history = createMemoryHistory({
      initialEntries: ['/favorites/tracks'],
    });
    const router = createRouter({ routeTree, history });
    render(<App routerProp={router} />);
    await user.click(await screen.findByRole('link', { name: track.title }));
    await screen.findByTestId('song-view');
    return router;
  },
  async findTitle() {
    const header = await screen.findByTestId('song-header');
    return within(header).getByRole('heading', { level: 1 }).textContent;
  },
  get eyebrow() {
    return within(screen.getByTestId('song-header')).getByText('Song');
  },
  async findAlbum() {
    return screen.findByTestId('song-album');
  },
  async findMoreAlbums() {
    const section = await screen.findByTestId('song-artist-albums');
    return within(section)
      .getAllByTestId('card')
      .map((card) => card.textContent);
  },
  async findStats() {
    return screen.findByTestId('song-listening-stats');
  },
  async findMoreFromArtist() {
    const section = await screen.findByTestId('song-more-from-artist');
    return within(section)
      .getAllByTestId('track-title')
      .map((title) => title.textContent);
  },
  async openArtist(name: string) {
    await user.click(
      within(screen.getByTestId('song-artists')).getByRole('link', { name }),
    );
  },
  async play() {
    await user.click(screen.getByTestId('song-play'));
  },
};
