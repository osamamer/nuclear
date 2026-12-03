import { act, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { providersHost } from '../../services/providersHost';
import { resetSkipGates } from '../../services/skipGate';
import { useQueueStore } from '../../stores/queueStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useSmartShuffleStore } from '../../stores/smartShuffleStore';
import { useSoundStore } from '../../stores/soundStore';
import { DiscoveryProviderBuilder } from '../../test/builders/DiscoveryProviderBuilder';
import { MetadataProviderBuilder } from '../../test/builders/MetadataProviderBuilder';
import { ConnectedPlayerBarWrapper as Wrapper } from './ConnectedPlayerBar.test-wrapper';

vi.mock('../../services/skipRefusalSound', () => ({
  playSkipRefusalSound: vi.fn(),
}));

beforeEach(() => {
  resetSkipGates();
  useSmartShuffleStore.setState({ isActive: false });
  providersHost.clear();
  useQueueStore.setState({
    items: [],
    currentIndex: 0,
  });
  useSettingsStore.setState({
    definitions: {},
    values: {},
    loaded: true,
  });
  useSoundStore.setState({
    status: 'stopped',
    streamLoadingItemId: undefined,
    pausedAt: null,
    seek: 0,
    duration: 0,
  });
});

describe('ConnectedSeekBar', () => {
  afterEach(() => vi.useRealTimers());

  it('keeps the seekbar clear during the download lookup', () => {
    vi.useFakeTimers();
    Wrapper.seedQueueItem(
      new Wrapper.QueueItemBuilder().withStatus('loading').build(),
    );
    Wrapper.seekBar.mount();

    act(() => vi.advanceTimersByTime(1000));

    expect(Wrapper.seekBar.element).toHaveAttribute('aria-disabled', 'true');
    expect(Wrapper.seekBar.loadingIndicators).toHaveLength(0);
  });

  it('only shows loading stripes when a stream is still loading after the delay', () => {
    vi.useFakeTimers();
    const item = new Wrapper.QueueItemBuilder().withStatus('loading').build();
    Wrapper.seedQueueItem(item);
    useSoundStore.setState({ streamLoadingItemId: item.id });
    Wrapper.seekBar.mount();

    act(() => vi.advanceTimersByTime(100));
    expect(Wrapper.seekBar.loadingIndicators).toHaveLength(0);

    act(() => Wrapper.seedQueueItem({ ...item, status: 'success' }));
    act(() => vi.advanceTimersByTime(300));
    expect(Wrapper.seekBar.loadingIndicators).toHaveLength(0);

    act(() => Wrapper.seedQueueItem(item));
    act(() => vi.advanceTimersByTime(300));
    expect(Wrapper.seekBar.loadingIndicators).toHaveLength(1);

    act(() => Wrapper.seedQueueItem({ ...item, status: 'success' }));
    expect(Wrapper.seekBar.loadingIndicators).toHaveLength(0);
  });
});

describe('ConnectedNowPlaying', () => {
  it('opens the active track menu on right-click', async () => {
    Wrapper.seedQueueItem(new Wrapper.QueueItemBuilder().build());
    await Wrapper.mount();

    const menu = await Wrapper.nowPlaying.openContextMenu();

    expect(
      within(menu).getByRole('menuitem', { name: 'Play now' }),
    ).toBeVisible();
  });

  it('returns to the previous view when the lyrics control is clicked again', async () => {
    const { router } = await Wrapper.mount();

    await Wrapper.toggleLyrics();
    expect(router.state.location.pathname).toBe('/lyrics');

    await Wrapper.toggleLyrics();
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/dashboard'),
    );
  });

  it('shows track title, artist, and thumbnail when a track is playing', async () => {
    const item = new Wrapper.QueueItemBuilder()
      .withTitle('Paranoid Android')
      .withArtwork('https://example.com/art.jpg')
      .withArtist('Radiohead')
      .build();
    Wrapper.seedQueueItem(item);
    await Wrapper.mount();

    expect(Wrapper.nowPlaying.title('Paranoid Android')).toBeInTheDocument();
    expect(Wrapper.nowPlaying.artist('Radiohead')).toBeInTheDocument();
    expect(Wrapper.nowPlaying.thumbnail).toBeInTheDocument();
    expect(Wrapper.nowPlaying.thumbnail).toHaveAttribute(
      'src',
      'https://example.com/art.jpg',
    );
  });

  it('shows placeholder when no track is playing', async () => {
    await Wrapper.mount();

    expect(Wrapper.nowPlaying.placeholder).toBeInTheDocument();
    expect(Wrapper.nowPlaying.thumbnail).not.toBeInTheDocument();
  });

  it('opens the version picker for the active song', async () => {
    Wrapper.seedQueueItems(
      [
        new Wrapper.QueueItemBuilder()
          .withId('first')
          .withTitle('First')
          .build(),
        new Wrapper.QueueItemBuilder()
          .withId('second')
          .withTitle('Paranoid Android')
          .withArtist('Radiohead')
          .build(),
      ],
      1,
    );
    await Wrapper.mount();

    await Wrapper.nowPlaying.chooseVersion();

    expect(
      await Wrapper.nowPlaying.findVersionTrack('Paranoid Android · Radiohead'),
    ).toBeInTheDocument();
  });

  it('shows placeholder when track has no artwork', async () => {
    const item = new Wrapper.QueueItemBuilder().build();
    Wrapper.seedQueueItem(item);
    await Wrapper.mount();

    expect(Wrapper.nowPlaying.placeholder).toBeInTheDocument();
    expect(Wrapper.nowPlaying.thumbnail).not.toBeInTheDocument();
  });

  it('navigates to the artist page when the artist name is clicked', async () => {
    providersHost.register(
      MetadataProviderBuilder.bioStyleProvider()
        .withId('test-provider')
        .build(),
    );
    const item = new Wrapper.QueueItemBuilder()
      .withArtist('Radiohead')
      .withArtistSource('test-provider', 'artist-123')
      .build();
    Wrapper.seedQueueItem(item);
    const { router } = await Wrapper.mount();

    await Wrapper.nowPlaying.clickArtist();

    expect(router.state.location.pathname).toBe(
      '/artist/test-provider/artist-123',
    );
  });

  it('navigates to the song page when the title is clicked', async () => {
    Wrapper.seedQueueItem(
      new Wrapper.QueueItemBuilder().withTitle('Paranoid Android').build(),
    );
    const { router } = await Wrapper.mount();

    await Wrapper.nowPlaying.clickTitle();

    expect(router.state.location.pathname).toBe('/song/test/t1');
    expect(router.state.location.state.song?.title).toBe('Paranoid Android');
  });

  it('navigates to search when clicking an artist without a source', async () => {
    const item = new Wrapper.QueueItemBuilder()
      .withArtist('Radiohead')
      .withoutArtistSource()
      .build();
    Wrapper.seedQueueItem(item);
    const { router } = await Wrapper.mount();

    await Wrapper.nowPlaying.clickArtist();

    expect(router.state.location.pathname).toBe('/search');
    expect(router.state.location.search).toEqual({ q: 'Radiohead' });
  });
});

describe('ConnectedControls', () => {
  it('refuses the first Next on a playing track and shows the skip countdown bubble on the second', async () => {
    Wrapper.seedQueueItems([
      new Wrapper.QueueItemBuilder().withId('first').withTitle('First').build(),
      new Wrapper.QueueItemBuilder()
        .withId('second')
        .withTitle('Second')
        .build(),
    ]);
    useSoundStore.setState({ seek: 30, duration: 200 });
    useSoundStore.getState().play();
    await Wrapper.mount();

    await Wrapper.controls.nextButton.click();
    expect(Wrapper.nowPlaying.title('First')).toBeInTheDocument();

    await Wrapper.controls.nextButton.click();

    expect(Wrapper.nowPlaying.title('First')).toBeInTheDocument();
    expect(await Wrapper.skipBubble.find()).toHaveAttribute(
      'data-ready',
      'false',
    );
    expect(Wrapper.skipBubble.seconds).toHaveTextContent('10');
  });

  it('refuses Previous on a playing track', async () => {
    Wrapper.seedQueueItems(
      [
        new Wrapper.QueueItemBuilder()
          .withId('first')
          .withTitle('First')
          .build(),
        new Wrapper.QueueItemBuilder()
          .withId('second')
          .withTitle('Second')
          .build(),
      ],
      1,
    );
    useSoundStore.setState({ seek: 30, duration: 200 });
    useSoundStore.getState().play();
    await Wrapper.mount();

    await Wrapper.controls.previousButton.click();

    expect(Wrapper.nowPlaying.title('Second')).toBeInTheDocument();
    expect(useQueueStore.getState().currentIndex).toBe(1);
  });

  it('clicking shuffle cycles through off, shuffle and smart shuffle', async () => {
    Wrapper.seedShuffle(false);
    await Wrapper.mount();

    await Wrapper.controls.shuffleButton.click();
    expect(useSettingsStore.getState().values['core.playback.shuffle']).toBe(
      true,
    );
    expect(Wrapper.controls.shuffleButton.isSmart).toBe(false);

    await Wrapper.controls.shuffleButton.click();
    expect(useSettingsStore.getState().values['core.playback.shuffle']).toBe(
      true,
    );
    expect(Wrapper.controls.shuffleButton.isSmart).toBe(true);

    await Wrapper.controls.shuffleButton.click();
    expect(useSettingsStore.getState().values['core.playback.shuffle']).toBe(
      false,
    );
    expect(Wrapper.controls.shuffleButton.isSmart).toBe(false);
  });

  it('clicking repeat cycles through modes: off -> all -> one -> off', async () => {
    Wrapper.seedRepeatMode('off');
    await Wrapper.mount();

    await Wrapper.controls.repeatButton.click();
    expect(useSettingsStore.getState().values['core.playback.repeat']).toBe(
      'all',
    );

    await Wrapper.controls.repeatButton.click();
    expect(useSettingsStore.getState().values['core.playback.repeat']).toBe(
      'one',
    );

    await Wrapper.controls.repeatButton.click();
    expect(useSettingsStore.getState().values['core.playback.repeat']).toBe(
      'off',
    );
  });

  it('clicking discovery toggles the discovery setting', async () => {
    providersHost.register(new DiscoveryProviderBuilder().build());
    await Wrapper.mount();

    await Wrapper.controls.discoveryButton.click();
    expect(useSettingsStore.getState().values['core.playback.discovery']).toBe(
      true,
    );

    await Wrapper.controls.discoveryButton.click();
    expect(useSettingsStore.getState().values['core.playback.discovery']).toBe(
      false,
    );
  });
});

describe('ConnectedPlayerBar time', () => {
  it('shows elapsed time and total length of the current track', async () => {
    Wrapper.seedQueueItem(new Wrapper.QueueItemBuilder().build());
    await Wrapper.mount();

    act(() => {
      Wrapper.setPlaybackTiming(83, 245);
    });

    expect(Wrapper.elapsedTime).toHaveTextContent('1:23');
    expect(Wrapper.totalTime).toHaveTextContent('4:05');
  });
});

describe('ConnectedVolume', () => {
  it('volume slider reflects the current volume from settings store', async () => {
    Wrapper.seedVolume(0.6);
    await Wrapper.mount();

    expect(Wrapper.volume.rangeInput).toHaveValue('60');
  });

  it('slider updates when the store volume changes after mount', async () => {
    Wrapper.seedVolume(0.5);
    await Wrapper.mount();

    expect(Wrapper.volume.rangeInput).toHaveValue('50');

    act(() => {
      useSettingsStore.setState({
        values: { 'core.playback.volume': 0.8 },
      });
    });

    expect(Wrapper.volume.rangeInput).toHaveValue('80');
  });

  it('changing the volume slider updates the settings store value', async () => {
    Wrapper.seedVolume(0.5);
    await Wrapper.mount();

    await Wrapper.volume.changeValue(75);

    const storedVolume = useSettingsStore.getState().values[
      'core.playback.volume'
    ] as number;
    expect(storedVolume).toBe(0.75);
  });
});
