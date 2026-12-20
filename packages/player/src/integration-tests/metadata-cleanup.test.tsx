import { screen, waitFor } from '@testing-library/react';

import type { Track } from '@nuclearplayer/model';

import { metadataCleanup } from '../services/metadataCleanup/metadataCleanup';
import { providersHost } from '../services/providersHost';
import { useFavoritesStore } from '../stores/favoritesStore';
import { useQueueStore } from '../stores/queueStore';
import { useStartupStore } from '../stores/startupStore';
import { useStreamVerificationStore } from '../stores/streamVerificationStore';
import { MetadataProviderBuilder } from '../test/builders/MetadataProviderBuilder';
import { PlaylistBuilder } from '../test/builders/PlaylistBuilder';
import { StreamingProviderBuilder } from '../test/builders/StreamingProviderBuilder';
import { resetInMemoryTauriStore } from '../test/utils/inMemoryTauriStore';
import { PlaylistDetailWrapper } from '../views/PlaylistDetail/PlaylistDetail.test-wrapper';

const youtubeTrack = (
  videoId: string,
  title: string,
  uploader: string,
  durationMs: number,
): Track => ({
  title,
  artists: [{ name: uploader, roles: [] }],
  durationMs,
  source: { provider: 'youtube', id: videoId },
});

const spotifyTrack = (
  artist: string,
  title: string,
  durationMs: number,
): Track => ({
  title,
  artists: [{ name: artist, roles: ['main'] }],
  durationMs,
  source: { provider: 'spotify', id: `${artist}:${title}` },
});

const SPOTIFY_CATALOG = [
  spotifyTrack('Leila Mourad', 'Otlob Enaya', 196_000),
  spotifyTrack('Shakira', 'Loca', 183_000),
];

const registerSpotify = (catalog: Track[]) =>
  providersHost.register(
    new MetadataProviderBuilder()
      .withId('spotify')
      .withSearchCapabilities(['tracks'])
      .withSearchTracks(async ({ query }) =>
        catalog.filter((track) =>
          query.toLowerCase().includes(track.title.toLowerCase()),
        ),
      )
      .build(),
  );

const seedPlaylist = (tracks: Track[]) =>
  PlaylistDetailWrapper.seedPlaylist(
    new PlaylistBuilder()
      .withId('mixed')
      .withName('Mixed')
      .withItems(
        tracks.map((track, index) => ({
          id: `item-${index}`,
          track,
          addedAtIso: '2026-01-01T00:00:00.000Z',
        })),
      ),
  );

describe('Metadata cleanup', () => {
  beforeEach(() => {
    resetInMemoryTauriStore();
    providersHost.clear();
    useQueueStore.setState({ items: [], currentIndex: 0 });
    useFavoritesStore.setState({ tracks: [], albums: [], artists: [] });
    useStreamVerificationStore.setState({ verifications: {} });
    useStartupStore.setState({ isStartingUp: false });
    providersHost.register(
      new StreamingProviderBuilder().withId('youtube').build(),
    );
  });

  it('replaces YouTube video titles in playlists with the Spotify song', async () => {
    registerSpotify(SPOTIFY_CATALOG);
    seedPlaylist([
      youtubeTrack(
        'otlob-video',
        'Leila Mourad - Otlob Enaya (Official Audio)',
        'Émile Simon 💖',
        195_000,
      ),
    ]);

    await metadataCleanup.run();
    await PlaylistDetailWrapper.mount('mixed');

    expect(await screen.findByText('Otlob Enaya')).toBeInTheDocument();
    expect(screen.getByText('Leila Mourad')).toBeInTheDocument();
    expect(
      screen.queryByText('Leila Mourad - Otlob Enaya (Official Audio)'),
    ).not.toBeInTheDocument();
  });

  it('keeps playing the same video after renaming it', async () => {
    registerSpotify(SPOTIFY_CATALOG);
    seedPlaylist([
      youtubeTrack(
        'otlob-video',
        'Leila Mourad - Otlob Enaya',
        'Émile Simon',
        195_000,
      ),
    ]);

    await metadataCleanup.run();

    await waitFor(() =>
      expect(
        Object.values(useStreamVerificationStore.getState().verifications),
      ).toEqual(['otlob-video']),
    );
  });

  it('does not pin a karaoke upload to the original song', async () => {
    registerSpotify(SPOTIFY_CATALOG);
    seedPlaylist([
      youtubeTrack('karaoke-video', 'Loca', "Shakira Karaoke's Band", 181_000),
    ]);

    await metadataCleanup.run();
    await PlaylistDetailWrapper.mount('mixed');

    expect(await screen.findByText('Shakira')).toBeInTheDocument();
    expect(useStreamVerificationStore.getState().verifications).toEqual({});
  });

  it('leaves songs alone when Spotify has no confident match', async () => {
    registerSpotify(SPOTIFY_CATALOG);
    seedPlaylist([
      youtubeTrack('unknown-video', 'Zay El Asal', 'Sabah', 513_000),
    ]);

    await metadataCleanup.run();
    await PlaylistDetailWrapper.mount('mixed');

    expect(await screen.findByText('Zay El Asal')).toBeInTheDocument();
    expect(screen.getByText('Sabah')).toBeInTheDocument();
  });

  it('fixes liked songs too', async () => {
    registerSpotify(SPOTIFY_CATALOG);
    seedPlaylist([]);
    useFavoritesStore.setState({
      tracks: [
        {
          ref: youtubeTrack(
            'otlob-video',
            'Leila Mourad - Otlob Enaya',
            'Émile Simon',
            195_000,
          ),
          addedAtIso: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    await metadataCleanup.run();

    expect(
      useFavoritesStore.getState().tracks.map((entry) => entry.ref.title),
    ).toEqual(['Otlob Enaya']);
  });
});
