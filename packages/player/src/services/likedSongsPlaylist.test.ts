import { useFavoritesStore } from '../stores/favoritesStore';
import { usePlaylistStore } from '../stores/playlistStore';
import { PlaylistBuilder } from '../test/builders/PlaylistBuilder';
import { resetInMemoryTauriStore } from '../test/utils/inMemoryTauriStore';
import { likeSongsFromLikedPlaylists } from './likedSongsPlaylist';

const likedTitles = () =>
  useFavoritesStore.getState().tracks.map((entry) => entry.ref.title);

const seedPlaylists = (...builders: PlaylistBuilder[]) =>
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

describe('Liked Songs playlists', () => {
  beforeEach(() => {
    localStorage.clear();
    resetInMemoryTauriStore();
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

  it('likes every song when a Spotify Liked Songs playlist is imported', async () => {
    await usePlaylistStore
      .getState()
      .importPlaylist(
        new PlaylistBuilder()
          .withName('Liked Songs')
          .withTrackNames(['Roads', 'Teardrop'])
          .build(),
      );

    expect(likedTitles()).toEqual(['Roads', 'Teardrop']);
  });

  it('leaves songs from other imported playlists alone', async () => {
    await usePlaylistStore
      .getState()
      .importPlaylist(
        new PlaylistBuilder()
          .withName('Road trip')
          .withTrackNames(['Roads'])
          .build(),
      );

    expect(likedTitles()).toEqual([]);
  });

  it('likes the songs of a Liked Songs playlist imported before, only once', async () => {
    seedPlaylists(
      new PlaylistBuilder()
        .withId('liked')
        .withName('Liked Songs')
        .withTrackNames(['Roads', 'Teardrop']),
    );

    await likeSongsFromLikedPlaylists(usePlaylistStore.getState());
    expect(likedTitles()).toEqual(['Roads', 'Teardrop']);

    const roads = useFavoritesStore.getState().tracks[0].ref;
    await useFavoritesStore.getState().removeTrack(roads.source);
    await likeSongsFromLikedPlaylists(usePlaylistStore.getState());

    expect(likedTitles()).toEqual(['Teardrop']);
  });
});
