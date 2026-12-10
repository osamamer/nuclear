import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory, createRouter } from '@tanstack/react-router';
import {
  act,
  render,
  RenderResult,
  screen,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import App from '../../App';
import { routeTree } from '../../routeTree.gen';
import { providersHost } from '../../services/providersHost';
import { useDailyMixesStore } from '../../stores/dailyMixesStore';
import { useExploreCacheStore } from '../../stores/exploreCacheStore';
import { usePlaylistStore } from '../../stores/playlistStore';
import { useStartupStore } from '../../stores/startupStore';
import { DashboardProviderBuilder } from '../../test/builders/DashboardProviderBuilder';
import { PlaylistBuilder } from '../../test/builders/PlaylistBuilder';
import { PlaylistProviderBuilder } from '../../test/builders/PlaylistProviderBuilder';
import {
  EDITORIAL_PLAYLISTS_DASHBOARD,
  EDITORIAL_PLAYLISTS_WITH_URL,
  NEW_RELEASES_DASHBOARD,
  TOP_ALBUMS_DASHBOARD,
  TOP_ARTISTS_DASHBOARD,
  TOP_TRACKS_RADIOHEAD,
} from '../../test/fixtures/dashboard';
import { resetInMemoryTauriStore } from '../../test/utils/inMemoryTauriStore';
import { createMockTrack } from '../../test/utils/mockTrack';

type MountResult = RenderResult & {
  router: ReturnType<typeof createRouter<typeof routeTree>>;
};

const findCard = (section: HTMLElement, text: string, label: string) => {
  const cards = within(section).getAllByTestId('card');
  const card = cards.find((card) => within(card).queryByText(text));
  if (!card) {
    throw new Error(`${label} "${text}" not found`);
  }
  return card;
};

export const DashboardWrapper = {
  reset() {
    providersHost.clear();
    resetInMemoryTauriStore();
    useExploreCacheStore.setState({ cached: null });
    useDailyMixesStore.setState({ cached: null });
    usePlaylistStore.setState({
      index: [],
      playlists: new Map(),
      loaded: true,
    });
    useStartupStore.setState({
      isStartingUp: false,
      startupFinishedAt: undefined,
      totalStartupTimeMs: undefined,
      pluginDurations: {},
    });
  },

  seedProvider(builder: DashboardProviderBuilder) {
    providersHost.register(builder.build());
  },

  seedPlaylistProvider(builder: PlaylistProviderBuilder) {
    providersHost.register(builder.build());
  },

  seedPlaylists(...builders: PlaylistBuilder[]) {
    usePlaylistStore.setState({
      index: builders.map((builder) => builder.buildIndexEntry()),
      playlists: new Map(
        builders.map((builder) => {
          const playlist = builder.build();
          return [playlist.id, playlist];
        }),
      ),
      loaded: true,
    });
  },

  seedPlaylistFolder(builder: PlaylistBuilder) {
    usePlaylistStore.setState((state) => ({
      index: [
        ...state.index,
        {
          kind: 'folder',
          id: 'favorite-folder',
          name: 'Favorites',
          playlists: [builder.buildIndexEntry()],
        },
      ],
      playlists: new Map(state.playlists).set(
        builder.build().id,
        builder.build(),
      ),
      loaded: true,
    }));
  },

  simulateStartupWithProvider(builder: DashboardProviderBuilder) {
    act(() => {
      useStartupStore.getState().startStartup();
    });
    act(() => {
      providersHost.register(builder.build());
      useStartupStore.getState().finishStartup(100);
    });
  },

  async mount(): Promise<MountResult> {
    const history = createMemoryHistory({ initialEntries: ['/dashboard'] });
    const router = createRouter({ routeTree, history });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const component = render(
      <App routerProp={router} queryClientProp={queryClient} />,
    );
    await screen.findByTestId('dashboard-view');
    return { ...component, router };
  },

  get view() {
    return {
      find() {
        return screen.findByTestId('dashboard-view');
      },
    };
  },

  get skeleton() {
    return screen.queryByTestId('dashboard-skeleton');
  },

  get exploreHeading() {
    return screen.queryByRole('heading', { name: 'Discover music' });
  },

  get emptyState() {
    return screen.queryByTestId('dashboard-empty-state');
  },

  yourPlaylists: {
    get section() {
      return screen.getByTestId('dashboard-your-playlists');
    },
    get heading() {
      return within(this.section).getByRole('heading', {
        name: 'Your playlists',
      });
    },
    get cards() {
      return within(this.section).queryAllByTestId('dashboard-playlist-card');
    },
    async open(name: string) {
      await userEvent.click(
        within(this.section).getByRole('button', { name: new RegExp(name) }),
      );
    },
  },

  dailyMixes: {
    seedToday(day: string, titles: string[]) {
      useDailyMixesStore.setState({
        cached: {
          day,
          mixes: [
            {
              id: 'mix-1',
              artists: ['Portishead'],
              tracks: titles.map(createMockTrack),
              newCount: 0,
            },
          ],
        },
      });
    },
    async findNames() {
      const names = await screen.findAllByTestId('daily-mix-name');
      return names.map((name) => name.textContent);
    },
    get subtitles() {
      return screen
        .getAllByTestId('daily-mix-subtitle')
        .map((subtitle) => subtitle.textContent);
    },
    async open(name: string) {
      await userEvent.click(
        screen.getByRole('button', { name: new RegExp(`^${name}`) }),
      );
    },
    async findPageTitle() {
      return (await screen.findByTestId('daily-mix-title')).textContent;
    },
    async play(name: string) {
      await userEvent.click(
        screen.getByRole('button', { name: `Play ${name}` }),
      );
    },
    async findOpenTitles() {
      const section = await screen.findByTestId('daily-mix-view');
      return within(section)
        .getAllByTestId('track-title')
        .map((title) => title.textContent);
    },
    async playOpenTrack(title: string) {
      const section = await screen.findByTestId('daily-mix-view');
      const row = within(section)
        .getAllByTestId('track-row')
        .find(
          (element) =>
            within(element).getByTestId('track-title').textContent === title,
        )!;
      await userEvent.click(row);
    },
  },

  explore: {
    seedLastPicks(titles: string[], { hoursAgo }: { hoursAgo: number }) {
      useExploreCacheStore.setState({
        cached: {
          result: {
            status: 'ready',
            picks: titles.map((title) => ({
              track: createMockTrack(title),
              because: [],
            })),
            shownSongKeys: [],
          },
          savedAt: Date.now() - hoursAgo * 60 * 60 * 1000,
        },
      });
    },
    get skeleton() {
      return screen.queryByTestId('explore-skeleton');
    },
    async find() {
      return screen.findByTestId('dashboard-explore');
    },
    async findTitles() {
      const titles = await screen.findAllByTestId('explore-card-title');
      return titles.map((title) => title.textContent);
    },
    get reasons() {
      return screen
        .getAllByTestId('explore-card-reason')
        .map((reason) => reason.textContent);
    },
    async refresh() {
      await userEvent.click(screen.getByTestId('explore-refresh'));
    },
  },

  emptyStateAction: {
    get element() {
      return screen.queryByTestId('dashboard-empty-state-action');
    },
    async click() {
      await userEvent.click(screen.getByTestId('dashboard-empty-state-action'));
    },
  },

  async settingsDialog() {
    return screen.findByRole('dialog');
  },

  async pluginsHeading() {
    return screen.findByRole('heading', { name: 'Plugins' });
  },

  topTracks: {
    get heading() {
      return screen.queryByRole('heading', { name: /top tracks/i });
    },
    get table() {
      return screen.queryByTestId('dashboard-top-tracks');
    },
    async findTrack(title: string) {
      const table = await screen.findByTestId('dashboard-top-tracks');
      return within(table).findByText(title);
    },
  },

  topArtists: {
    get heading() {
      return screen.queryByRole('heading', { name: /top artists/i });
    },
    artist(name: string) {
      return {
        async find() {
          const section = await screen.findByTestId('dashboard-top-artists');
          return within(section).findByText(name);
        },
        async click() {
          const section = await screen.findByTestId('dashboard-top-artists');
          await userEvent.click(findCard(section, name, 'Artist card'));
        },
      };
    },
  },

  topAlbums: {
    get heading() {
      return screen.queryByRole('heading', { name: /top albums/i });
    },
    album(title: string) {
      return {
        async find() {
          const section = await screen.findByTestId('dashboard-top-albums');
          return within(section).findByText(title);
        },
        async click() {
          const section = await screen.findByTestId('dashboard-top-albums');
          await userEvent.click(findCard(section, title, 'Album card'));
        },
      };
    },
  },

  editorialPlaylists: {
    get heading() {
      return screen.queryByRole('heading', { name: /top playlists/i });
    },
    playlist(name: string) {
      return {
        async find() {
          const section = await screen.findByTestId(
            'dashboard-editorial-playlists',
          );
          return within(section).findByText(name);
        },
        async click() {
          const section = await screen.findByTestId(
            'dashboard-editorial-playlists',
          );
          await userEvent.click(findCard(section, name, 'Playlist card'));
        },
      };
    },
  },

  newReleases: {
    get heading() {
      return screen.queryByRole('heading', { name: /new releases/i });
    },
    release(title: string) {
      return {
        async find() {
          const section = await screen.findByTestId('dashboard-new-releases');
          return within(section).findByText(title);
        },
        async click() {
          const section = await screen.findByTestId('dashboard-new-releases');
          await userEvent.click(findCard(section, title, 'Release card'));
        },
      };
    },
  },

  fixtures: {
    topTracksProvider() {
      return new DashboardProviderBuilder()
        .withId('acme-dashboard')
        .withName('Acme Music')
        .withCapabilities('topTracks')
        .withFetchTopTracks(async () => TOP_TRACKS_RADIOHEAD);
    },
    topTracksAndArtistsProvider() {
      return new DashboardProviderBuilder()
        .withId('acme-dashboard')
        .withName('Acme Music')
        .withCapabilities('topTracks', 'topArtists')
        .withFetchTopTracks(async () => TOP_TRACKS_RADIOHEAD)
        .withFetchTopArtists(async () => TOP_ARTISTS_DASHBOARD);
    },
    topAlbumsProvider() {
      return new DashboardProviderBuilder()
        .withId('acme-dashboard')
        .withName('Acme Music')
        .withCapabilities('topAlbums')
        .withFetchTopAlbums(async () => TOP_ALBUMS_DASHBOARD);
    },
    editorialPlaylistsProvider() {
      return new DashboardProviderBuilder()
        .withId('acme-dashboard')
        .withName('Acme Music')
        .withCapabilities('editorialPlaylists')
        .withFetchEditorialPlaylists(async () => EDITORIAL_PLAYLISTS_DASHBOARD);
    },
    newReleasesProvider() {
      return new DashboardProviderBuilder()
        .withId('acme-dashboard')
        .withName('Acme Music')
        .withCapabilities('newReleases')
        .withFetchNewReleases(async () => NEW_RELEASES_DASHBOARD);
    },
    editorialPlaylistsWithUrlProvider() {
      return new DashboardProviderBuilder()
        .withId('acme-dashboard')
        .withName('Acme Music')
        .withCapabilities('editorialPlaylists')
        .withFetchEditorialPlaylists(async () => EDITORIAL_PLAYLISTS_WITH_URL);
    },
    topArtistsProviderWithoutMetadata() {
      return new DashboardProviderBuilder()
        .withId('discovery-dashboard')
        .withName('Discovery')
        .withMetadataProviderId(undefined)
        .withCapabilities('topArtists')
        .withFetchTopArtists(async () => TOP_ARTISTS_DASHBOARD);
    },
  },
};
