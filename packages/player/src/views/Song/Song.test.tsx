import { waitFor } from '@testing-library/react';

import { providersHost } from '../../services/providersHost';
import { useQueueStore } from '../../stores/queueStore';
import { MetadataProviderBuilder } from '../../test/builders/MetadataProviderBuilder';
import { TOP_TRACKS_BEATLES } from '../../test/fixtures/artists';
import { ok } from '../../test/utils/commandMocks';
import { SongWrapper } from './Song.test-wrapper';

const commandMocks = await vi.hoisted(async () => {
  const { TauriCommandMocks } = await import('../../test/utils/commandMocks');
  return new TauriCommandMocks();
});

vi.mock('../../services/tauri/bindings', () => commandMocks.moduleFactory());

const song = {
  title: 'Rain',
  artists: [{ name: 'The Beatles', roles: [] }],
  source: { provider: 'imported', id: 'rain' },
};

describe('Song view', () => {
  beforeEach(() => {
    providersHost.clear();
    useQueueStore.setState({ items: [], currentIndex: 0 });
    commandMocks.reset();
    commandMocks.command('historyTrackStats').mockResolvedValue(
      ok({
        plays: 7,
        msPlayed: 3_600_000,
        firstPlayedAt: Date.parse('2026-01-05T12:00:00Z'),
        lastPlayedAt: Date.parse('2026-02-06T12:00:00Z'),
      }),
    );
  });

  it('shows the song with your listening stats', async () => {
    await SongWrapper.mount(song);

    expect(await SongWrapper.findTitle()).toBe('Rain');
    const stats = await SongWrapper.findStats();
    expect(stats).toHaveTextContent('7Plays');
    expect(stats).toHaveTextContent('1hListened');
    expect(stats).toHaveTextContent('Jan 5, 2026First played');
  });

  it('plays the song', async () => {
    await SongWrapper.mount(song);

    await SongWrapper.play();

    expect(useQueueStore.getState().getCurrentItem()?.track.title).toBe('Rain');
  });

  it('finds the artist by name when the song has no usable artist id', async () => {
    const provider = MetadataProviderBuilder.bioStyleProvider().build();
    providersHost.register(provider);
    const router = await SongWrapper.mount(song);

    expect(await SongWrapper.findMoreFromArtist()).toContain(
      TOP_TRACKS_BEATLES[0].title,
    );
    await SongWrapper.openArtist('The Beatles');

    await waitFor(() =>
      expect(router.state.location.pathname).toContain(
        `/artist/${provider.id}/`,
      ),
    );
  });

  it('shows the song as a hero with its album', async () => {
    await SongWrapper.mount({
      ...song,
      album: {
        title: 'Past Masters',
        source: { provider: 'imported', id: 'past-masters' },
      },
    });

    expect(await SongWrapper.findTitle()).toBe('Rain');
    expect(SongWrapper.eyebrow).toBeInTheDocument();
    expect(await SongWrapper.findAlbum()).toHaveTextContent('Past Masters');
  });

  it('shows albums by the artist under the song', async () => {
    providersHost.register(MetadataProviderBuilder.bioStyleProvider().build());

    await SongWrapper.mount(song);

    expect((await SongWrapper.findMoreAlbums()).join()).toContain(
      'Hello World LP',
    );
  });
});
