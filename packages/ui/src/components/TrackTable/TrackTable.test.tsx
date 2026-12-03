import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import type { Track } from '@nuclearplayer/model';

import { TrackTable, TrackTableLabels } from '.';

const labels: TrackTableLabels = {
  headers: {
    artist: 'Artist',
    title: 'Title',
    album: 'Album',
    duration: 'Duration',
    spotifyStreams: 'Spotify streams',
  },
  favorite: 'Add to favorites',
  unfavorite: 'Remove from favorites',
  playAll: 'Play all',
  addAllToQueue: 'Add all to queue',
  addToQueue: 'Add to queue',
  trackOptions: 'Track options',
  remove: 'Remove from list',
  filterPlaceholder: 'Filter tracks',
};

const TEST_CONTAINER_HEIGHT = 400;

vi.mock('@tanstack/react-virtual', () => import('../../test/mockReactVirtual'));

function makeTracks(count: number): Track[] {
  return Array.from({ length: count }).map((_, i) => ({
    trackNumber: i + 1,
    artwork: { items: [{ url: 'https://i.imgur.com/4euOws2.jpg' }] },
    title: `Track ${i + 1}`,
    artists: [{ name: 'Frank Zappa', roles: [] }],
    album: {
      title: 'Album',
      artists: [
        { name: 'Frank Zappa', source: { provider: 'local', id: 'a' } },
      ],
      source: { provider: 'local', id: 'a' },
    },
    source: { provider: 'local', id: `t-${i + 1}` },
    durationMs: ((i % 300) + 30) * 1000,
  }));
}

describe('TrackTable', () => {
  it('(Snapshot) Basic', async () => {
    const { asFragment, findByText } = render(
      <TrackTable
        tracks={makeTracks(3)}
        labels={labels}
        display={{
          displayPosition: true,
          displayThumbnail: true,
          displayArtist: true,
          displayAlbum: true,
          displayDuration: true,
        }}
      />,
    );
    await findByText('Track 1');
    expect(asFragment()).toMatchSnapshot();
  });

  it('(Snapshot) DragAndDrop', async () => {
    const { asFragment, findByText } = render(
      <TrackTable
        tracks={makeTracks(5)}
        labels={labels}
        features={{ reorderable: true }}
        display={{
          displayPosition: true,
          displayThumbnail: true,
          displayArtist: true,
          displayAlbum: true,
          displayDuration: true,
        }}
      />,
    );
    await findByText('Track 1');
    expect(asFragment()).toMatchSnapshot();
  });

  it('(Snapshot) Filtering', async () => {
    const { asFragment, findByPlaceholderText } = render(
      <TrackTable
        tracks={makeTracks(5)}
        labels={labels}
        features={{ filterable: true }}
        display={{
          displayPosition: true,
          displayThumbnail: true,
          displayArtist: true,
          displayAlbum: true,
          displayDuration: true,
        }}
      />,
    );
    await findByPlaceholderText('Filter tracks');
    expect(asFragment()).toMatchSnapshot();
  });

  it('(Snapshot) LargeDataset', async () => {
    const { asFragment, findByText } = render(
      <div style={{ height: TEST_CONTAINER_HEIGHT }}>
        <TrackTable
          tracks={makeTracks(500)}
          labels={labels}
          display={{
            displayPosition: true,
            displayThumbnail: true,
            displayArtist: true,
            displayAlbum: true,
            displayDuration: true,
          }}
        />
      </div>,
    );
    await findByText('Track 1');
    expect(asFragment()).toMatchSnapshot();
  });

  it('(Snapshot) Toolbar', async () => {
    const { asFragment, findByTestId } = render(
      <TrackTable
        tracks={makeTracks(3)}
        labels={labels}
        features={{ playAll: true, addAllToQueue: true, filterable: true }}
        display={{
          displayPosition: true,
          displayThumbnail: true,
          displayArtist: true,
          displayAlbum: true,
          displayDuration: true,
        }}
        actions={{ onPlayAll: vi.fn(), onAddAllToQueue: vi.fn() }}
      />,
    );
    await findByTestId('add-all-to-queue-button');
    expect(asFragment()).toMatchSnapshot();
  });

  it('shows Spotify stream counts only when enabled', async () => {
    const tracks = makeTracks(3);
    tracks[0].spotifyStreamCount = 1234567;
    tracks[1].spotifyStreamCount = 0;
    const { findByRole, queryByText, rerender } = render(
      <TrackTable
        tracks={tracks}
        labels={labels}
        actions={{}}
        display={{ displaySpotifyStreams: true }}
      />,
    );

    await expect(
      findByRole('columnheader', { name: 'Spotify streams' }),
    ).resolves.toBeInTheDocument();
    await expect(
      findByRole('cell', { name: new Intl.NumberFormat().format(1234567) }),
    ).resolves.toBeInTheDocument();
    await expect(
      findByRole('cell', { name: '0' }),
    ).resolves.toBeInTheDocument();
    await expect(
      findByRole('cell', { name: '—' }),
    ).resolves.toBeInTheDocument();

    rerender(<TrackTable tracks={tracks} labels={labels} actions={{}} />);

    expect(queryByText('Spotify streams')).toBeNull();
    expect(queryByText(new Intl.NumberFormat().format(1234567))).toBeNull();
  });

  it('opens pages from names and treats the rest of the row as a play target', async () => {
    const onRowClick = vi.fn();
    const onTitleClick = vi.fn();
    const onArtistClick = vi.fn();
    const tracks = makeTracks(1);
    render(
      <TrackTable
        tracks={tracks}
        labels={labels}
        actions={{ onRowClick, onTitleClick, onArtistClick }}
      />,
    );

    await userEvent.click(screen.getByRole('link', { name: 'Track 1' }));
    await userEvent.click(screen.getByRole('link', { name: 'Frank Zappa' }));

    expect(onTitleClick).toHaveBeenCalledExactlyOnceWith(tracks[0]);
    expect(onArtistClick).toHaveBeenCalledExactlyOnceWith(tracks[0].artists[0]);
    expect(onRowClick).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('img', { name: 'Track 1' }));

    expect(onRowClick).toHaveBeenCalledExactlyOnceWith(tracks[0], 0);
  });

  it('scrolls its header together with the rows', () => {
    render(
      <TrackTable
        tracks={makeTracks(1)}
        labels={labels}
        actions={{}}
        scrollHeader={<h1>My playlist</h1>}
      />,
    );

    const header = screen.getByTestId('track-table-scroll-header');
    expect(
      within(header).getByRole('heading', { name: 'My playlist' }),
    ).toBeInTheDocument();
    expect(header.parentElement).toContainElement(screen.getByRole('table'));
  });
});
