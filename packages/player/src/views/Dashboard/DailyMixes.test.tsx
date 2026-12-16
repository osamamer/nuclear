import { act, waitFor } from '@testing-library/react';
import { DateTime } from 'luxon';

import { useAccountStore } from '../../stores/accountStore';
import { useDailyMixesStore } from '../../stores/dailyMixesStore';
import { useQueueStore } from '../../stores/queueStore';
import { useSoundStore } from '../../stores/soundStore';
import { useStartupStore } from '../../stores/startupStore';
import { PlaylistBuilder } from '../../test/builders/PlaylistBuilder';
import { createMockTrack } from '../../test/utils/mockTrack';
import type { SyncTestServer } from '../../test/utils/syncTestServer';
import { startSyncTestServer } from '../../test/utils/syncTestServer';
import {
  createDiscoverWrapper,
  topArtist,
  topTrack,
  type RelatedGraph,
} from '../Discover/Discover.test-wrapper';
import { DashboardWrapper } from './Dashboard.test-wrapper';

const commandMocks = await vi.hoisted(async () => {
  const { TauriCommandMocks } = await import('../../test/utils/commandMocks');
  return new TauriCommandMocks();
});

vi.mock('../../services/tauri/bindings', () => commandMocks.moduleFactory());

vi.mock('@tauri-apps/api/core', () => ({
  invoke: async (
    command: string,
    args?: { request: RequestInit & { url: string } },
  ) => {
    if (command !== 'http_fetch' || !args) {
      return 9100;
    }
    const response = await fetch(args.request.url, args.request);
    return {
      status: response.status,
      headers: {},
      body: await response.text(),
    };
  },
}));

const Discover = createDiscoverWrapper(commandMocks);

const GRAPH: RelatedGraph = {
  Radiohead: { related: ['Björk', 'Muse'], topTracks: ['Creep'] },
  Björk: { related: [], topTracks: ['Army of Me', 'Hyperballad'] },
  Muse: { related: [], topTracks: ['Starlight'] },
};

const radioheadSong = (title: string) => ({
  id: title,
  addedAtIso: '2026-01-01T00:00:00.000Z',
  track: {
    title,
    artists: [{ name: 'Radiohead', roles: [] }],
    source: { provider: 'test', id: title },
  },
});

const NEW_ARTISTS = ['Björk', 'Muse', 'Portishead', 'Massive Attack', 'Air'];

const graphAround = (
  anchorTopTracks: string[] = [],
  artwork: Record<string, string> = {},
): RelatedGraph => ({
  Radiohead: { related: NEW_ARTISTS, topTracks: anchorTopTracks, artwork },
  ...Object.fromEntries(
    NEW_ARTISTS.map((artist) => [
      artist,
      { related: [], topTracks: [`${artist} One`, `${artist} Two`] },
    ]),
  ),
});

const radioheadTitles = (count: number) =>
  Array.from({ length: count }, (_, index) => `Radiohead Song ${index}`);

const todaysMix = async () => {
  await waitFor(() =>
    expect(useDailyMixesStore.getState().cached?.mixes).toHaveLength(1),
  );
  return useDailyMixesStore.getState().cached!.mixes[0];
};

const seedLibrary = () =>
  Discover.seedPlaylist(
    new PlaylistBuilder()
      .withName('Mine')
      .withItems(['Karma Police', 'No Surprises'].map(radioheadSong)),
  );

describe('Dashboard daily mixes', () => {
  beforeEach(() => {
    Discover.init();
    useStartupStore.setState({ isStartingUp: false });
  });

  it('mixes your songs with similar songs you do not have yet', async () => {
    Discover.seedRelatedMetadataProvider(GRAPH);
    Discover.mockHistory({
      recentArtists: [topArtist('Radiohead', 4_000_000)],
      allTimeTracks: [],
    });
    seedLibrary();

    await DashboardWrapper.mount();

    expect(await DashboardWrapper.dailyMixes.findNames()).toEqual([
      'Daily Mix 1',
    ]);
    expect(DashboardWrapper.dailyMixes.subtitles[0]).toContain('Radiohead');
    await DashboardWrapper.dailyMixes.open('Daily Mix 1');
    expect(await DashboardWrapper.dailyMixes.findPageTitle()).toBe(
      'Daily Mix 1',
    );
    const titles = await DashboardWrapper.dailyMixes.findOpenTitles();
    expect(titles).toHaveLength(6);
    expect(titles).toEqual(
      expect.arrayContaining(['Karma Police', 'No Surprises', 'Creep']),
    );
  });

  it('plays a whole mix', async () => {
    Discover.seedRelatedMetadataProvider(GRAPH);
    Discover.mockHistory({
      recentArtists: [topArtist('Radiohead', 4_000_000)],
      allTimeTracks: [],
    });
    seedLibrary();

    await DashboardWrapper.mount();
    await DashboardWrapper.dailyMixes.findNames();
    await DashboardWrapper.dailyMixes.play('Daily Mix 1');

    const titles = useQueueStore
      .getState()
      .items.map((item) => item.track.title);
    expect(titles).toHaveLength(6);
    expect(titles).toEqual(
      expect.arrayContaining(['Karma Police', 'No Surprises', 'Creep']),
    );
  });

  it('continues through the mix from a clicked song while keeping queued songs', async () => {
    DashboardWrapper.dailyMixes.seedToday(DateTime.now().toISODate()!, [
      'First',
      'Second',
      'Third',
    ]);
    const queue = useQueueStore.getState();
    queue.replaceQueue(
      ['Earlier', 'Playing', 'Old continuation'].map(createMockTrack),
      'old-playlist',
      1,
    );
    queue.addToQueue([createMockTrack('Queued manually')]);
    queue.addNext([createMockTrack('Play next')]);

    await DashboardWrapper.mount();
    await DashboardWrapper.dailyMixes.open('Daily Mix 1');
    await DashboardWrapper.dailyMixes.findOpenTitles();
    act(() => useSoundStore.getState().play());
    await DashboardWrapper.dailyMixes.playOpenTrack('Second');

    expect(queue.getCurrentItem()?.track.title).toBe('Second');
    expect(
      useQueueStore.getState().items.map((item) => item.track.title),
    ).toEqual([
      'Earlier',
      'Playing',
      'Second',
      'Play next',
      'Queued manually',
      'Third',
    ]);
  });

  it('keeps equal liked and new songs when recommendations are scarce', async () => {
    Discover.seedRelatedMetadataProvider({
      Radiohead: { related: ['Björk'], topTracks: [] },
      Björk: { related: [], topTracks: ['Army of Me'] },
    });
    Discover.mockHistory({
      recentArtists: [topArtist('Radiohead', 4_000_000)],
      allTimeTracks: [],
    });
    Discover.seedPlaylist(
      new PlaylistBuilder()
        .withName('Mine')
        .withItems(
          Array.from({ length: 10 }, (_, index) =>
            radioheadSong(`Liked ${index}`),
          ),
        ),
    );

    await DashboardWrapper.mount();
    await DashboardWrapper.dailyMixes.findNames();

    const [mix] = useDailyMixesStore.getState().cached!.mixes;
    expect(mix.tracks).toHaveLength(2);
    expect(mix.newCount).toBe(1);
  });

  it('fills the liked half from the anchor artist when no other owned artist is related', async () => {
    const newArtists = ['Björk', 'Muse', 'Portishead', 'Massive Attack', 'Air'];
    Discover.seedRelatedMetadataProvider({
      Radiohead: { related: newArtists, topTracks: [] },
      ...Object.fromEntries(
        newArtists.map((artist) => [
          artist,
          { related: [], topTracks: [`${artist} One`, `${artist} Two`] },
        ]),
      ),
    });
    Discover.mockHistory({
      recentArtists: [topArtist('Radiohead', 4_000_000)],
      allTimeTracks: [],
    });
    Discover.seedPlaylist(
      new PlaylistBuilder()
        .withName('Mine')
        .withItems(
          Array.from({ length: 10 }, (_, index) =>
            radioheadSong(`Liked ${index}`),
          ),
        ),
    );

    await DashboardWrapper.mount();
    await DashboardWrapper.dailyMixes.findNames();

    const [mix] = useDailyMixesStore.getState().cached!.mixes;
    expect(mix.tracks).toHaveLength(20);
    expect(mix.newCount).toBe(10);
  });

  it('hides mixes when no new songs can be found', async () => {
    Discover.seedRelatedMetadataProvider({
      Radiohead: { related: [], topTracks: [] },
    });
    Discover.mockHistory({
      recentArtists: [topArtist('Radiohead', 4_000_000)],
      allTimeTracks: [],
    });
    seedLibrary();

    await DashboardWrapper.mount();

    await waitFor(() =>
      expect(useDailyMixesStore.getState().cached).not.toBeNull(),
    );
    expect(useDailyMixesStore.getState().cached?.mixes).toEqual([]);
  });

  it('tries another anchor when one cannot produce a mix', async () => {
    Discover.seedRelatedMetadataProvider({
      Radiohead: { related: [], topTracks: [] },
      Portishead: { related: ['Björk'], topTracks: [] },
      Björk: { related: [], topTracks: ['Army of Me'] },
    });
    Discover.mockHistory({
      recentArtists: [
        topArtist('Radiohead', 4_000_000),
        topArtist('Portishead', 2_000_000),
      ],
      allTimeTracks: [],
    });
    Discover.seedPlaylist(
      new PlaylistBuilder().withName('Mine').withItems([
        radioheadSong('Karma Police'),
        {
          ...radioheadSong('Glory Box'),
          track: {
            ...radioheadSong('Glory Box').track,
            artists: [{ name: 'Portishead', roles: [] }],
          },
        },
      ]),
    );

    await DashboardWrapper.mount();
    await DashboardWrapper.dailyMixes.findNames();

    const mixes = useDailyMixesStore.getState().cached!.mixes;
    expect(mixes).toHaveLength(1);
    expect(mixes[0].id).toBe('mix-portishead');
    expect(mixes[0].tracks).toHaveLength(2);
  });

  it("shows today's mixes right away after a restart", async () => {
    DashboardWrapper.dailyMixes.seedToday(DateTime.now().toISODate()!, [
      'Teardrop',
      'Glory Box',
    ]);
    useStartupStore.setState({ isStartingUp: true });

    await DashboardWrapper.mount();

    expect(await DashboardWrapper.dailyMixes.findNames()).toEqual([
      'Daily Mix 1',
    ]);
  });

  describe('on a device where the playlists are not downloaded', () => {
    it('builds full mixes from synced listening history alone', async () => {
      Discover.seedRelatedMetadataProvider(graphAround());
      Discover.mockHistory({
        recentArtists: [topArtist('Radiohead', 4_000_000)],
        allTimeTracks: radioheadTitles(10).map((title) =>
          topTrack('Radiohead', title),
        ),
      });

      await DashboardWrapper.mount();
      const mix = await todaysMix();

      expect(mix.tracks).toHaveLength(20);
      expect(mix.newCount).toBe(10);
      expect(mix.tracks.map((track) => track.title)).toEqual(
        expect.arrayContaining(radioheadTitles(10)),
      );
    });

    it("fills the familiar half with the artist's best known songs when few are saved", async () => {
      Discover.seedRelatedMetadataProvider(graphAround(radioheadTitles(8)));
      Discover.mockHistory({
        recentArtists: [topArtist('Radiohead', 4_000_000)],
        allTimeTracks: [],
      });
      Discover.seedPlaylist(
        new PlaylistBuilder()
          .withName('Mine')
          .withItems([radioheadSong('Karma Police')]),
      );

      await DashboardWrapper.mount();
      const mix = await todaysMix();

      expect(mix.tracks).toHaveLength(18);
      expect(mix.tracks.map((track) => track.title)).toEqual(
        expect.arrayContaining(['Karma Police', ...radioheadTitles(8)]),
      );
    });

    it('looks up covers for songs that have none', async () => {
      Discover.seedRelatedMetadataProvider(
        graphAround([], { 'Radiohead Song 0': 'https://covers/song-0.jpg' }),
      );
      Discover.mockHistory({
        recentArtists: [topArtist('Radiohead', 4_000_000)],
        allTimeTracks: radioheadTitles(10).map((title) =>
          topTrack('Radiohead', title),
        ),
      });

      await DashboardWrapper.mount();
      const mix = await todaysMix();

      const covered = mix.tracks.find(
        (track) => track.title === 'Radiohead Song 0',
      );
      expect(covered?.artwork?.items[0].url).toBe('https://covers/song-0.jpg');
    });

    it('rebuilds a sparse mix once the synced playlists arrive', async () => {
      Discover.seedRelatedMetadataProvider(graphAround());
      Discover.mockHistory({
        recentArtists: [topArtist('Radiohead', 4_000_000)],
        allTimeTracks: [],
      });
      Discover.seedPlaylist(
        new PlaylistBuilder()
          .withName('Liked')
          .withItems([radioheadSong('Karma Police')]),
      );

      await DashboardWrapper.mount();
      expect((await todaysMix()).tracks).toHaveLength(2);

      await Discover.receiveSyncedPlaylist(
        new PlaylistBuilder()
          .withName('Liked')
          .withItems(radioheadTitles(10).map(radioheadSong)),
      );

      await waitFor(() =>
        expect(
          useDailyMixesStore.getState().cached?.mixes[0].tracks,
        ).toHaveLength(20),
      );
    });

    it('keeps a full mix for the rest of the day when more data syncs', async () => {
      Discover.seedRelatedMetadataProvider(graphAround());
      Discover.mockHistory({
        recentArtists: [topArtist('Radiohead', 4_000_000)],
        allTimeTracks: [],
      });
      Discover.seedPlaylist(
        new PlaylistBuilder()
          .withName('Liked')
          .withItems(radioheadTitles(10).map(radioheadSong)),
      );
      await DashboardWrapper.mount();
      const first = await todaysMix();

      await Discover.receiveSyncedPlaylist(
        new PlaylistBuilder()
          .withName('Liked')
          .withItems(radioheadTitles(12).map(radioheadSong)),
      );
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(useDailyMixesStore.getState().cached?.mixes[0]).toEqual(first);
    });
  });

  describe('signed in to a sync server', () => {
    let server: SyncTestServer;

    beforeEach(async () => {
      server = await startSyncTestServer();
    });
    afterEach(async () => {
      useAccountStore.setState({ session: null });
      await server.stop();
    });

    it('builds mixes from what you played on your other devices before their plays reach this one', async () => {
      const desktop = await server.register('desktop');
      await server.call(
        'POST',
        '/push',
        {
          plays: radioheadTitles(10).map((title, index) => ({
            id: `play-${index}`,
            title,
            artists: ['Radiohead'],
            durationMs: 200_000,
            startedAt: Date.now() - 60_000 * (index + 1),
            msPlayed: 200_000,
            endReason: 'finished',
          })),
        },
        desktop.token,
      );
      const laptop = await server.login('desktop');
      useAccountStore.setState({
        session: { serverUrl: server.url, ...laptop },
      });
      Discover.seedRelatedMetadataProvider(graphAround());

      await DashboardWrapper.mount();
      const mix = await todaysMix();

      expect(mix.tracks).toHaveLength(20);
      expect(mix.tracks.map((track) => track.title)).toEqual(
        expect.arrayContaining(radioheadTitles(10)),
      );
    });
  });
});
