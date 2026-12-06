import { createMemoryHistory, createRouter } from '@tanstack/react-router';
import { openUrl } from '@tauri-apps/plugin-opener';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import App from '../../App';
import { routeTree } from '../../routeTree.gen';
import { providersHost } from '../../services/providersHost';
import { usePlaylistStore } from '../../stores/playlistStore';
import { MetadataProviderBuilder } from '../../test/builders/MetadataProviderBuilder';
import { PlaylistBuilder } from '../../test/builders/PlaylistBuilder';
import { PlaylistProviderBuilder } from '../../test/builders/PlaylistProviderBuilder';
import {
  TOP_ALBUMS_DASHBOARD,
  TOP_ARTISTS_DASHBOARD,
  TOP_TRACKS_RADIOHEAD,
} from '../../test/fixtures/dashboard';
import { PlaylistsWrapper } from '../Playlists/Playlists.test-wrapper';
import { SearchWrapper } from './Search.test-wrapper';

const user = userEvent.setup();

vi.mock('@tauri-apps/plugin-opener', () => ({
  openUrl: vi.fn().mockResolvedValue(undefined),
}));

describe('Search view', () => {
  beforeEach(() => {
    providersHost.clear();
    usePlaylistStore.setState({ index: [], playlists: new Map() });
  });

  it('(Snapshot) renders the search view', async () => {
    const { asFragment } = await SearchWrapper.mount('test');
    expect(asFragment()).toMatchSnapshot();
  });

  it('executes search when navigating via url search query', async () => {
    const history = createMemoryHistory({
      initialEntries: ['/search?q=hello'],
    });
    const router = createRouter({ routeTree, history });

    render(<App routerProp={router} />);

    expect(await screen.findByTestId('search-view')).toBeVisible();
    expect(await screen.findByText('Query: "hello"')).toBeVisible();
  });

  it('shows empty state when no metadata provider is available', async () => {
    await SearchWrapper.mount('test');
    expect(SearchWrapper.emptyState).toBeInTheDocument();
  });

  it('shows tracks, artists, and albums together and lets you focus on one category', async () => {
    providersHost.register(
      MetadataProviderBuilder.bioStyleProvider()
        .withSearch(async () => ({
          tracks: TOP_TRACKS_RADIOHEAD,
          artists: TOP_ARTISTS_DASHBOARD,
          albums: TOP_ALBUMS_DASHBOARD,
        }))
        .build(),
    );

    await SearchWrapper.mount('radiohead');
    await SearchWrapper.findResultSection('Tracks');

    expect(
      await SearchWrapper.resultSection('Tracks').findByText('Idioteque'),
    ).toBeVisible();
    expect(
      SearchWrapper.resultSection('Artists').getByText('Radiohead'),
    ).toBeVisible();
    expect(
      SearchWrapper.resultSection('Albums').getByText('Kid A'),
    ).toBeVisible();

    await SearchWrapper.filterResults('Albums');
    expect(SearchWrapper.resultHeadings).toEqual(['Albums']);

    await SearchWrapper.filterResults('All');
    expect(SearchWrapper.resultHeadings).toEqual([
      'Tracks',
      'Artists',
      'Albums',
    ]);
  });

  it('searches as you type, without pressing Enter', async () => {
    providersHost.register(
      MetadataProviderBuilder.bioStyleProvider()
        .withSearch(async () => ({ tracks: TOP_TRACKS_RADIOHEAD }))
        .build(),
    );
    await SearchWrapper.mount();

    await SearchWrapper.searchBox.type('radiohead');

    expect(await screen.findByText('Query: "radiohead"')).toBeVisible();
  });

  it('keeps a page open after leaving a live search', async () => {
    await SearchWrapper.mount();
    await SearchWrapper.searchBox.type('radiohead');
    expect(await SearchWrapper.findSearchQuery('radiohead')).toBeVisible();

    await SearchWrapper.navigateToPlaylists();
    await new Promise((resolve) => setTimeout(resolve, 550));

    expect(screen.getByTestId('playlists-view')).toBeVisible();
    expect(screen.queryByTestId('search-view')).not.toBeInTheDocument();
  });

  it('suggests top artists and songs while you type', async () => {
    providersHost.register(
      MetadataProviderBuilder.bioStyleProvider()
        .withSearch(async () => ({
          tracks: TOP_TRACKS_RADIOHEAD,
          artists: TOP_ARTISTS_DASHBOARD,
        }))
        .build(),
    );
    await SearchWrapper.mount();

    await SearchWrapper.searchBox.type('radiohead');

    expect(await SearchWrapper.searchBox.findSuggestedArtists()).toEqual(
      TOP_ARTISTS_DASHBOARD.slice(0, 2).map((artist) => artist.name),
    );
    expect(await SearchWrapper.searchBox.findSuggestedTracks()).toHaveLength(
      TOP_TRACKS_RADIOHEAD.slice(0, 3).length,
    );
  });

  it('shows a message when the provider returns no matches', async () => {
    providersHost.register(
      MetadataProviderBuilder.bioStyleProvider()
        .withSearch(async () => ({ tracks: [], artists: [], albums: [] }))
        .build(),
    );

    await SearchWrapper.mount('no matches');

    expect(await SearchWrapper.findNoResults()).toBeVisible();
  });

  it('lets you search and open a saved playlist without a metadata provider', async () => {
    await PlaylistsWrapper.savePlaylists(
      new PlaylistBuilder().withName('Night Drive'),
    );
    await SearchWrapper.mount('night drive');
    expect(
      await SearchWrapper.openPlaylistResult('Night Drive'),
    ).toHaveTextContent('Night Drive');
  });

  it('opens a Spotify playlist result that only has a provider ID', async () => {
    const url = 'https://open.spotify.com/playlist/37i9dQZF1DX0XUsuxWHRQd';
    providersHost.register(
      MetadataProviderBuilder.bioStyleProvider()
        .withSearch(async () => ({
          playlists: [
            {
              id: '37i9dQZF1DX0XUsuxWHRQd',
              name: 'Provider playlist',
              source: { provider: 'spotify', id: '37i9dQZF1DX0XUsuxWHRQd' },
            },
          ],
        }))
        .build(),
    );
    providersHost.register(
      new PlaylistProviderBuilder()
        .withMatchesUrl((candidate) => candidate === url)
        .thatReturnsPlaylist(
          new PlaylistBuilder().withName('Imported playlist').build(),
        )
        .build(),
    );

    await SearchWrapper.mount('provider playlist');

    expect(
      await SearchWrapper.openPlaylistResult('Provider playlist'),
    ).toHaveTextContent('Imported playlist');
  });

  it('opens the provider link when no playlist plugin can import it', async () => {
    const url = 'https://music.example.com/playlist/night-drive';
    providersHost.register(
      MetadataProviderBuilder.bioStyleProvider()
        .withSearch(async () => ({
          playlists: [
            {
              id: 'night-drive',
              name: 'External playlist',
              source: { provider: 'example', id: 'night-drive', url },
            },
          ],
        }))
        .build(),
    );

    await SearchWrapper.mount('external playlist');
    await SearchWrapper.clickPlaylistResult('External playlist');

    expect(openUrl).toHaveBeenCalledWith(url);
  });

  it('shows a skeleton while search results are loading', async () => {
    const delay = () => new Promise<never>(() => {});
    providersHost.register(
      MetadataProviderBuilder.bioStyleProvider()
        .withId('search-never-resolves')
        .withSearch(delay)
        .build(),
    );

    await SearchWrapper.mount('test');

    expect(await SearchWrapper.findSkeleton()).toBeInTheDocument();
    expect(SearchWrapper.emptyState).not.toBeInTheDocument();
  });

  it('opens the plugin store when clicking the search empty state action', async () => {
    await SearchWrapper.mount('test');
    await SearchWrapper.emptyStateAction.click();
    expect(await SearchWrapper.settingsDialog()).toBeInTheDocument();
    expect(await SearchWrapper.pluginsHeading()).toBeInTheDocument();
  });
});

describe('Search box', () => {
  it('shows the clear button only when there is text', async () => {
    await SearchWrapper.mount();

    expect(SearchWrapper.searchBox.clearButton.element).not.toBeInTheDocument();

    await SearchWrapper.searchBox.type('nirvana');

    expect(SearchWrapper.searchBox.clearButton.element).toBeInTheDocument();
  });

  it('clears the text and refocuses the input when clicking the clear button', async () => {
    await SearchWrapper.mount();
    await SearchWrapper.searchBox.type('nirvana');

    await SearchWrapper.searchBox.clearButton.click();

    expect(SearchWrapper.searchBox.input).toHaveValue('');
    expect(SearchWrapper.searchBox.clearButton.element).not.toBeInTheDocument();
    expect(SearchWrapper.searchBox.input).toHaveFocus();
  });

  it('does not open the popover when clicking the clear button', async () => {
    await SearchWrapper.mount();
    await SearchWrapper.search('nirvana');

    await SearchWrapper.searchBox.clearButton.click();

    expect(SearchWrapper.searchBox.input).toHaveFocus();
    expect(SearchWrapper.searchBox.popover).not.toBeInTheDocument();
  });

  it('clears the text on Escape, then blurs on a second Escape', async () => {
    await SearchWrapper.mount();
    await SearchWrapper.searchBox.type('nirvana');

    await SearchWrapper.searchBox.clear();

    expect(SearchWrapper.searchBox.input).toHaveValue('');
    expect(SearchWrapper.searchBox.input).toHaveFocus();

    await SearchWrapper.searchBox.clear();

    expect(SearchWrapper.searchBox.input).not.toHaveFocus();
  });

  it('shows the last 5 searches in the popover, most recent first', async () => {
    await SearchWrapper.mount();

    const queries = ['one', 'two', 'three', 'four', 'five', 'six'];
    for (const query of queries) {
      await SearchWrapper.search(query);
    }

    await SearchWrapper.searchBox.focus();

    expect(SearchWrapper.searchBox.recentSearches).toEqual([
      'six',
      'five',
      'four',
      'three',
      'two',
    ]);
  });

  it('does not show the popover when there are no recent searches', async () => {
    await SearchWrapper.mount();

    await SearchWrapper.searchBox.focus();

    expect(SearchWrapper.searchBox.popover).not.toBeInTheDocument();
  });

  it('deduplicates recent searches, moving repeats to the top', async () => {
    await SearchWrapper.mount();

    await SearchWrapper.search('nirvana');
    await SearchWrapper.search('pixies');
    await SearchWrapper.search('nirvana');

    await SearchWrapper.searchBox.focus();

    expect(SearchWrapper.searchBox.recentSearches).toEqual([
      'nirvana',
      'pixies',
    ]);
  });

  it('clears the recent searches when clicking the clear history button', async () => {
    await SearchWrapper.mount();

    await SearchWrapper.search('nirvana');
    await SearchWrapper.searchBox.focus();

    await SearchWrapper.searchBox.clearHistoryButton.click();

    expect(SearchWrapper.searchBox.recentSearches).toEqual([]);
    expect(
      SearchWrapper.searchBox.clearHistoryButton.element,
    ).not.toBeInTheDocument();
  });

  it('navigates to a recent search when clicking it', async () => {
    await SearchWrapper.mount();

    await SearchWrapper.search('nirvana');
    await SearchWrapper.search('pixies');

    await SearchWrapper.searchBox.focus();
    await SearchWrapper.searchBox.clickRecentSearch('nirvana');

    expect(await SearchWrapper.findSearchQuery('nirvana')).toBeVisible();
    await waitFor(() => {
      expect(SearchWrapper.searchBox.input).toHaveValue('nirvana');
    });
  });

  it('navigates to a recent search with arrow keys and Enter', async () => {
    await SearchWrapper.mount();

    await SearchWrapper.search('one');
    await SearchWrapper.search('two');
    await SearchWrapper.search('three');

    await SearchWrapper.searchBox.focus();
    await SearchWrapper.searchBox.highlightNext();
    await SearchWrapper.searchBox.highlightNext();

    expect(SearchWrapper.searchBox.highlightedRecentSearch).toBe('two');

    await SearchWrapper.searchBox.selectHighlighted();

    expect(await SearchWrapper.findSearchQuery('two')).toBeVisible();
    await waitFor(() => {
      expect(SearchWrapper.searchBox.input).toHaveValue('two');
    });
  });

  it('keeps a single highlight across keyboard and mouse', async () => {
    await SearchWrapper.mount();

    await SearchWrapper.search('one');
    await SearchWrapper.search('two');
    await SearchWrapper.search('three');

    await SearchWrapper.searchBox.focus();
    await SearchWrapper.searchBox.highlightNext();

    expect(SearchWrapper.searchBox.highlightedRecentSearches).toEqual([
      'three',
    ]);

    await SearchWrapper.searchBox.hoverRecentSearch('one');

    expect(SearchWrapper.searchBox.highlightedRecentSearches).toEqual(['one']);
  });

  it('searches the typed text when pressing Enter after hovering over a recent search', async () => {
    await SearchWrapper.mount();

    await SearchWrapper.search('one');
    await SearchWrapper.search('two');

    await SearchWrapper.searchBox.focus();
    await SearchWrapper.searchBox.hoverRecentSearch('one');
    await SearchWrapper.searchBox.replaceText('radiohead');

    expect(SearchWrapper.searchBox.highlightedRecentSearches).toEqual([]);

    await user.keyboard('{Enter}');

    expect(await SearchWrapper.findSearchQuery('radiohead')).toBeVisible();
  });

  it('reflects the query from the URL', async () => {
    await SearchWrapper.mount();

    await SearchWrapper.navigateToSearch('aphex twin');

    await waitFor(() => {
      expect(SearchWrapper.searchBox.input).toHaveValue('aphex twin');
    });
  });

  it('restores the previous query when navigating back', async () => {
    await SearchWrapper.mount('boards of canada');

    await SearchWrapper.searchBox.replaceText('autechre');
    SearchWrapper.searchBox.input.focus();
    await user.keyboard('{Enter}');
    await screen.findByTestId('search-view');

    SearchWrapper.goBack();

    await waitFor(() => {
      expect(SearchWrapper.searchBox.input).toHaveValue('boards of canada');
    });
  });
});
