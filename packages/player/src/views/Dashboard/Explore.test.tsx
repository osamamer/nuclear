import { act, waitFor } from '@testing-library/react';

import { useStartupStore } from '../../stores/startupStore';
import { PlaylistBuilder } from '../../test/builders/PlaylistBuilder';
import { createMockTrack } from '../../test/utils/mockTrack';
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
  invoke: vi.fn().mockResolvedValue(9100),
}));

const Discover = createDiscoverWrapper(commandMocks);

const GRAPH: RelatedGraph = {
  Radiohead: { related: ['Portishead', 'Björk', 'Muse'], topTracks: ['Creep'] },
  Björk: { related: ['Radiohead'], topTracks: ['Army of Me', 'Hyperballad'] },
  Portishead: {
    related: [],
    topTracks: ['Roads - 2011 Remaster', 'Glory Box'],
  },
  Muse: { related: [], topTracks: ['Starlight'] },
};

describe('Dashboard explore section', () => {
  beforeEach(() => {
    Discover.init();
    useStartupStore.setState({ isStartingUp: false });
  });

  it('suggests unheard songs and leaves out artists on repeat', async () => {
    Discover.seedRelatedMetadataProvider(GRAPH);
    Discover.mockHistory({
      recentArtists: [
        topArtist('Radiohead', 4_000_000),
        topArtist('Björk', 3_000_000),
      ],
      allTimeTracks: [topTrack('Portishead', 'Roads', 1)],
    });

    await DashboardWrapper.mount();

    expect((await DashboardWrapper.explore.findTitles()).sort()).toEqual([
      'Glory Box',
      'Starlight',
    ]);
    expect(DashboardWrapper.explore.reasons).toEqual([
      'Because you play Radiohead',
      'Because you play Radiohead',
    ]);
    expect(DashboardWrapper.emptyState).not.toBeInTheDocument();
  });

  it('offers several songs when only one related artist is available', async () => {
    Discover.seedRelatedMetadataProvider({
      Radiohead: { related: ['Portishead'], topTracks: [] },
      Portishead: {
        related: [],
        topTracks: ['Roads', 'Glory Box', 'Sour Times', 'Wandering Star'],
      },
    });
    Discover.mockHistory({
      recentArtists: [topArtist('Radiohead', 4_000_000)],
      allTimeTracks: [],
    });
    await DashboardWrapper.mount();
    const titles = await DashboardWrapper.explore.findTitles();
    expect(new Set(titles).size).toBeGreaterThan(1);
  });

  it('never suggests songs that are already in a playlist', async () => {
    Discover.seedRelatedMetadataProvider(GRAPH);
    Discover.mockHistory({
      recentArtists: [topArtist('Radiohead', 4_000_000)],
      allTimeTracks: [],
    });
    Discover.seedPlaylist(
      new PlaylistBuilder().withItems([
        {
          id: 'starlight',
          addedAtIso: '2026-01-01T00:00:00.000Z',
          track: {
            ...createMockTrack('Starlight'),
            artists: [{ name: 'Muse', roles: [] }],
          },
        },
      ]),
    );

    await DashboardWrapper.mount();

    expect(await DashboardWrapper.explore.findTitles()).not.toContain(
      'Starlight',
    );
  });

  it('replaces the picks with ones not shown before', async () => {
    Discover.seedRelatedMetadataProvider({
      Radiohead: { related: ['Portishead'], topTracks: [] },
      Portishead: { related: [], topTracks: ['Glory Box', 'Sour Times'] },
    });
    Discover.mockHistory({
      recentArtists: [topArtist('Radiohead', 4_000_000)],
      allTimeTracks: [],
    });

    await DashboardWrapper.mount();
    const [first] = await DashboardWrapper.explore.findTitles();
    await DashboardWrapper.explore.refresh();

    await vi.waitFor(async () => {
      const [second] = await DashboardWrapper.explore.findTitles();
      expect(second).not.toBe(first);
    });
  });

  it('explains what is missing when no source can make suggestions', async () => {
    Discover.mockHistory({
      recentArtists: [topArtist('Radiohead')],
      allTimeTracks: [],
    });

    await DashboardWrapper.mount();

    expect(await DashboardWrapper.explore.find()).toHaveTextContent(
      'Enable a metadata plugin with related artists',
    );
  });

  it('shows the last picks right away, even while starting up, then refreshes them', async () => {
    Discover.seedRelatedMetadataProvider(GRAPH);
    Discover.mockHistory({
      recentArtists: [
        topArtist('Radiohead', 4_000_000),
        topArtist('Björk', 3_000_000),
      ],
      allTimeTracks: [topTrack('Portishead', 'Roads', 1)],
    });
    DashboardWrapper.explore.seedLastPicks(['Teardrop'], { hoursAgo: 12 });
    useStartupStore.setState({ isStartingUp: true });

    await DashboardWrapper.mount();

    expect(await DashboardWrapper.explore.findTitles()).toEqual(['Teardrop']);
    expect(DashboardWrapper.explore.skeleton).not.toBeInTheDocument();

    act(() => useStartupStore.setState({ isStartingUp: false }));

    await waitFor(async () =>
      expect((await DashboardWrapper.explore.findTitles()).sort()).toEqual([
        'Glory Box',
        'Starlight',
      ]),
    );
  });

  it('keeps recent picks instead of searching again', async () => {
    Discover.seedRelatedMetadataProvider(GRAPH);
    Discover.mockHistory({
      recentArtists: [topArtist('Radiohead', 4_000_000)],
      allTimeTracks: [],
    });
    const picks = [
      'Teardrop',
      'Angel',
      'Risingson',
      'Inertia Creeps',
      'Black Milk',
      'Dissolved Girl',
    ];
    DashboardWrapper.explore.seedLastPicks(picks, { hoursAgo: 0.1 });

    await DashboardWrapper.mount();

    expect(await DashboardWrapper.explore.findTitles()).toEqual(picks);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await DashboardWrapper.explore.findTitles()).toEqual(picks);
  });
});
