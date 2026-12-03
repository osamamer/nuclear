import { useFavoritesStore } from '../stores/favoritesStore';
import { usePlaylistPickerStore } from '../stores/playlistPickerStore';
import { usePlaylistStore } from '../stores/playlistStore';
import { PlaylistBuilder } from '../test/builders/PlaylistBuilder';
import { resetInMemoryTauriStore } from '../test/utils/inMemoryTauriStore';
import { ConnectedPlaylistPickerWrapper as Wrapper } from './ConnectedPlaylistPicker.test-wrapper';

const { roads, playlist } = Wrapper.fixtures;

describe('ConnectedPlaylistPicker', () => {
  beforeEach(() => {
    resetInMemoryTauriStore();
    usePlaylistPickerStore.setState({ track: null });
    useFavoritesStore.setState({
      tracks: [],
      albums: [],
      artists: [],
      loaded: true,
    });
    usePlaylistStore.setState({
      index: [],
      playlists: new Map(),
      loaded: true,
    });
  });

  it('likes a song from its heart and opens the playlist picker', async () => {
    await Wrapper.seedPlaylists(playlist('Rock'));
    await Wrapper.mountWithHeart();

    await Wrapper.clickHeart();

    expect(Wrapper.isLiked).toBe(true);
    expect(Wrapper.likedSongs.element).toHaveAttribute('aria-checked', 'true');
    expect(Wrapper.names).toEqual(['Rock']);
  });

  it('only opens the playlist picker for a song that is already liked', async () => {
    await useFavoritesStore.getState().addTrack(roads);
    await Wrapper.mountWithHeart();

    await Wrapper.clickHeart();
    await Wrapper.doneButton.click();
    await Wrapper.waitUntilClosed();

    expect(Wrapper.isLiked).toBe(true);
  });

  it('unlikes the song when Liked Songs is unticked in the picker', async () => {
    await useFavoritesStore.getState().addTrack(roads);
    await Wrapper.mountWithHeart();

    await Wrapper.clickHeart();
    await Wrapper.likedSongs.toggle();
    await Wrapper.doneButton.click();
    await Wrapper.waitUntilClosed();

    expect(Wrapper.isLiked).toBe(false);
  });

  it('adds the song to every ticked playlist', async () => {
    await Wrapper.seedPlaylists(
      playlist('Rock'),
      playlist('Chill'),
      playlist('Focus'),
    );
    await Wrapper.mount();

    await Wrapper.playlist('Rock').toggle();
    await Wrapper.playlist('Focus').toggle();
    await Wrapper.doneButton.click();
    await Wrapper.waitUntilClosed();

    expect(await Wrapper.savedTitles()).toEqual({
      Rock: ['Roads'],
      Chill: [],
      Focus: ['Roads'],
    });
  });

  it('lists playlists that already have the song first and ticked, and removes it when unticked', async () => {
    await Wrapper.seedPlaylists(
      playlist('Rock'),
      playlist('Chill', roads, { ...roads, title: 'Roads (Live)' }),
    );
    await Wrapper.mount();

    expect(Wrapper.names).toEqual(['Chill', 'Rock']);
    expect(Wrapper.playlist('Chill').element).toBeChecked();
    expect(Wrapper.playlist('Rock').element).not.toBeChecked();

    await Wrapper.playlist('Chill').toggle();
    await Wrapper.doneButton.click();
    await Wrapper.waitUntilClosed();

    expect(await Wrapper.savedTitles()).toEqual({ Rock: [], Chill: [] });
  });

  it('keeps a live version when the studio version is removed', async () => {
    const liveVersion = {
      ...roads,
      title: 'Roads (Live)',
      source: { provider: 'test', id: 'roads-live' },
    };
    await Wrapper.seedPlaylists(playlist('Chill', roads, liveVersion));
    await Wrapper.mount();

    await Wrapper.playlist('Chill').toggle();
    await Wrapper.doneButton.click();
    await Wrapper.waitUntilClosed();

    expect(await Wrapper.savedTitles()).toEqual({ Chill: ['Roads (Live)'] });
  });

  it('keeps ticks while searching', async () => {
    await Wrapper.seedPlaylists(playlist('Rock'), playlist('Chill'));
    await Wrapper.mount();

    await Wrapper.playlist('Rock').toggle();
    await Wrapper.search('chi');
    expect(Wrapper.names).toEqual(['Chill']);
    await Wrapper.playlist('Chill').toggle();
    await Wrapper.clearSearch();

    expect(Wrapper.playlist('Rock').element).toBeChecked();
    expect(Wrapper.playlist('Chill').element).toBeChecked();
  });

  it('says when no playlist matches the search', async () => {
    await Wrapper.seedPlaylists(playlist('Rock'));
    await Wrapper.mount();
    await Wrapper.search('jazz');

    expect(Wrapper.emptyState).toHaveTextContent(
      'No playlists match your filter',
    );
  });

  it('creates a playlist named after the search and ticks it', async () => {
    await Wrapper.mount();
    await Wrapper.search('Trip Hop');
    await Wrapper.newPlaylist.open();
    expect(Wrapper.newPlaylist.nameInput).toHaveValue('Trip Hop');
    await Wrapper.newPlaylist.create();

    expect(await Wrapper.playlist('Trip Hop').find()).toBeChecked();
    await Wrapper.doneButton.click();
    await Wrapper.waitUntilClosed();

    expect(await Wrapper.savedTitles()).toEqual({ 'Trip Hop': ['Roads'] });
  });

  it('changes nothing when cancelled', async () => {
    await Wrapper.seedPlaylists(playlist('Rock'));
    await Wrapper.mount();
    await Wrapper.playlist('Rock').toggle();
    await Wrapper.cancelButton.click();
    await Wrapper.waitUntilClosed();

    expect(await Wrapper.savedTitles()).toEqual({ Rock: [] });
  });

  it('includes playlists in folders and leaves out read-only ones', async () => {
    const store = usePlaylistStore.getState();
    const folderId = await store.createFolder('Summer');
    await store.createPlaylist('Beach', folderId);
    await Wrapper.seedPlaylists(
      playlist('Rock'),
      new PlaylistBuilder().withName('Imported').readOnly(),
    );
    await Wrapper.mount();

    expect(Wrapper.names).toEqual(['Beach', 'Rock']);
  });
});
