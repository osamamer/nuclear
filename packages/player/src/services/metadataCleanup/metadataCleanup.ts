import { LazyStore } from '@tauri-apps/plugin-store';

import type { Playlist, Track } from '@nuclearplayer/model';
import { stripResolutionState } from '@nuclearplayer/model';

import { useFavoritesStore } from '../../stores/favoritesStore';
import { usePlaylistStore } from '../../stores/playlistStore';
import { useQueueStore } from '../../stores/queueStore';
import { useStreamVerificationStore } from '../../stores/streamVerificationStore';
import { Logger } from '../logger';
import { metadataHost } from '../metadataHost';
import { providersHost } from '../providersHost';
import {
  bestSpotifyMatch,
  keepsOriginalRecording,
  VideoInfo,
} from './spotifyMatch';
import { searchQueriesFor } from './youtubeTitle';

const SPOTIFY_PROVIDER_ID = 'spotify';
const YOUTUBE_PROVIDER_ID = 'youtube';
const SEARCH_LIMIT = 10;
const LOOKUP_SPACING_MS = 300;
const RETRY_MISSES_AFTER_MS = 14 * 24 * 3600 * 1000;
const APPLY_EVERY = 20;

type LookupResult = {
  track?: Track;
  pinVideo?: boolean;
  checkedAtIso: string;
};

const store = new LazyStore('metadata-cleanup.json');

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

const isYoutubeTrack = (track: Track): boolean =>
  track.source.provider === YOUTUBE_PROVIDER_ID && Boolean(track.source.id);

const videoInfoOf = (track: Track): VideoInfo => ({
  title: track.title,
  uploader: track.artists.map((artist) => artist.name).join(' '),
  durationMs: track.durationMs,
});

const isFresh = (result: LookupResult | undefined): boolean =>
  Boolean(
    result &&
    (result.track ||
      Date.now() - new Date(result.checkedAtIso).getTime() <
        RETRY_MISSES_AFTER_MS),
  );

const searchSpotify = async (query: string): Promise<Track[]> => {
  const results = await metadataHost.search(
    { query, types: ['tracks'], limit: SEARCH_LIMIT },
    SPOTIFY_PROVIDER_ID,
  );
  return results.tracks ?? [];
};

export const findSpotifyTrack = async (
  track: Track,
): Promise<Track | undefined> => {
  const video = videoInfoOf(track);
  for (const query of searchQueriesFor(video.title, video.uploader)) {
    const match = bestSpotifyMatch(video, await searchSpotify(query));
    if (match) {
      return stripResolutionState(match);
    }
  }
  return undefined;
};

const replaceTrack = (
  track: Track,
  replacements: Map<string, Track>,
): Track | undefined =>
  isYoutubeTrack(track) ? replacements.get(track.source.id) : undefined;

const applyToPlaylists = async (replacements: Map<string, Track>) => {
  const { playlists, putPlaylist } = usePlaylistStore.getState();
  for (const playlist of playlists.values()) {
    let changed = false;
    const items = playlist.items.map((item) => {
      const replacement = replaceTrack(item.track, replacements);
      if (!replacement) {
        return item;
      }
      changed = true;
      return { ...item, track: replacement };
    });
    if (changed) {
      const updated: Playlist = {
        ...playlist,
        items,
        lastModifiedIso: new Date().toISOString(),
      };
      await putPlaylist(updated);
    }
  }
};

const applyToFavorites = async (replacements: Map<string, Track>) => {
  const { tracks, replaceAll } = useFavoritesStore.getState();
  if (!tracks.some((entry) => replaceTrack(entry.ref, replacements))) {
    return;
  }
  await replaceAll({
    tracks: tracks.map((entry) => {
      const replacement = replaceTrack(entry.ref, replacements);
      return replacement ? { ...entry, ref: replacement } : entry;
    }),
  });
};

const applyToQueue = (replacements: Map<string, Track>) => {
  const queue = useQueueStore.getState();
  const current = queue.getCurrentItem();
  queue.items.forEach((item) => {
    if (item.id === current?.id) {
      return;
    }
    const replacement = replaceTrack(item.track, replacements);
    if (replacement) {
      queue.updateItemState(item.id, { track: replacement });
    }
  });
};

const pinVideos = async (
  results: Map<string, LookupResult>,
  videoIds: string[],
) => {
  if (providersHost.getActive('streaming') !== YOUTUBE_PROVIDER_ID) {
    return;
  }
  const { saveVerification } = useStreamVerificationStore.getState();
  for (const videoId of videoIds) {
    const result = results.get(videoId);
    if (result?.track && result.pinVideo) {
      await saveVerification(result.track, videoId);
    }
  }
};

const loadAllPlaylists = async () => {
  const playlistStore = usePlaylistStore.getState();
  if (!playlistStore.loaded) {
    await playlistStore.loadIndex();
  }
  const ids = usePlaylistStore
    .getState()
    .index.flatMap((node) =>
      node.kind === 'folder'
        ? node.playlists.map((playlist) => playlist.id)
        : [node.id],
    );
  for (const id of ids) {
    await usePlaylistStore.getState().loadPlaylist(id);
  }
};

const collectYoutubeTracks = (): Map<string, Track> => {
  const tracks = new Map<string, Track>();
  const add = (track: Track) => {
    if (isYoutubeTrack(track) && !tracks.has(track.source.id)) {
      tracks.set(track.source.id, track);
    }
  };
  usePlaylistStore
    .getState()
    .playlists.forEach((playlist) =>
      playlist.items.forEach((item) => add(item.track)),
    );
  useFavoritesStore.getState().tracks.forEach((entry) => add(entry.ref));
  useQueueStore.getState().items.forEach((item) => add(item.track));
  return tracks;
};

class MetadataCleanup {
  private running: Promise<void> | null = null;
  private rerunRequested = false;

  run(): Promise<void> {
    if (this.running) {
      this.rerunRequested = true;
      return this.running;
    }
    this.running = this.runOnce()
      .catch((error) => {
        Logger.metadata.warn(`Metadata cleanup failed: ${String(error)}`);
      })
      .finally(() => {
        this.running = null;
        if (this.rerunRequested) {
          this.rerunRequested = false;
          void this.run();
        }
      });
    return this.running;
  }

  private async runOnce(): Promise<void> {
    if (!providersHost.get(SPOTIFY_PROVIDER_ID, 'metadata')) {
      return;
    }
    await loadAllPlaylists();
    const results = new Map(
      Object.entries(
        (await store.get<Record<string, LookupResult>>('videos')) ?? {},
      ),
    );
    const youtubeTracks = collectYoutubeTracks();
    if (youtubeTracks.size === 0) {
      return;
    }

    let pending: string[] = [];
    const flush = async () => {
      await store.set('videos', Object.fromEntries(results));
      await store.save();
      await this.apply(results, pending);
      pending = [];
    };

    for (const [videoId, track] of youtubeTracks) {
      if (isFresh(results.get(videoId))) {
        pending.push(videoId);
        continue;
      }
      try {
        const match = await findSpotifyTrack(track);
        results.set(videoId, {
          track: match,
          pinVideo: match
            ? keepsOriginalRecording(videoInfoOf(track))
            : undefined,
          checkedAtIso: new Date().toISOString(),
        });
        if (match) {
          Logger.metadata.info(
            `Matched '${track.title}' to '${match.artists[0]?.name} - ${match.title}'`,
          );
        }
      } catch (error) {
        Logger.metadata.warn(
          `Could not look up '${track.title}': ${String(error)}`,
        );
      }
      pending.push(videoId);
      if (pending.length >= APPLY_EVERY) {
        await flush();
      }
      await sleep(LOOKUP_SPACING_MS);
    }
    await flush();
  }

  private async apply(results: Map<string, LookupResult>, videoIds: string[]) {
    const replacements = new Map<string, Track>();
    videoIds.forEach((videoId) => {
      const match = results.get(videoId)?.track;
      if (match) {
        replacements.set(videoId, match);
      }
    });
    if (replacements.size === 0) {
      return;
    }
    await pinVideos(results, videoIds);
    await applyToPlaylists(replacements);
    await applyToFavorites(replacements);
    applyToQueue(replacements);
  }
}

export const metadataCleanup = new MetadataCleanup();
