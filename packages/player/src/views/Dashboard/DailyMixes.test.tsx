import { DateTime } from 'luxon';

import { useQueueStore } from '../../stores/queueStore';
import { useStartupStore } from '../../stores/startupStore';
import { PlaylistBuilder } from '../../test/builders/PlaylistBuilder';
import {
  createDiscoverWrapper,
  topArtist,
  type RelatedGraph,
} from '../Discover/Discover.test-wrapper';
import { DashboardWrapper } from './Dashboard.test-wrapper';

const commandMocks = await vi.hoisted(async () => {
  const { TauriCommandMocks } = await import('../../test/utils/commandMocks');
  return new TauriCommandMocks();
});

vi.mock('../../services/tauri/bindings', () => commandMocks.moduleFactory());

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn().mockResolvedValue(9100),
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
    expect((await DashboardWrapper.dailyMixes.findOpenTitles()).sort()).toEqual(
      [
        'Army of Me',
        'Hyperballad',
        'Karma Police',
        'No Surprises',
        'Starlight',
      ],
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

    expect(
      useQueueStore
        .getState()
        .items.map((item) => item.track.title)
        .sort(),
    ).toEqual([
      'Army of Me',
      'Hyperballad',
      'Karma Police',
      'No Surprises',
      'Starlight',
    ]);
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
});
