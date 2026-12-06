import type { Playlist, Track } from '@nuclearplayer/model';

import { SyncServerApi } from '../../apis/syncServerApi';
import { useAccountStore } from '../../stores/accountStore';
import { useBlacklistStore } from '../../stores/blacklistStore';
import { useFavoritesStore } from '../../stores/favoritesStore';
import { usePlaylistStore } from '../../stores/playlistStore';
import { useStreamVerificationStore } from '../../stores/streamVerificationStore';
import { PlaylistBuilder } from '../../test/builders/PlaylistBuilder';
import { ok, TauriCommandMocks } from '../../test/utils/commandMocks';
import { resetInMemoryTauriStore } from '../../test/utils/inMemoryTauriStore';
import type { SyncTestServer } from '../../test/utils/syncTestServer';
import { startSyncTestServer } from '../../test/utils/syncTestServer';
import { restoreFromAccount, runSync } from './syncEngine';

const commandMocks = vi.hoisted(() => ({
  current: undefined as TauriCommandMocks | undefined,
}));

vi.mock('../tauri/bindings', async () => {
  const { TauriCommandMocks: Mocks } =
    await import('../../test/utils/commandMocks');
  commandMocks.current = new Mocks();
  return commandMocks.current.moduleFactory();
});

vi.mock('@tauri-apps/api/core', () => ({
  invoke: async (
    _command: string,
    { request }: { request: RequestInit & { url: string } },
  ) => {
    const response = await fetch(request.url, request);
    return {
      status: response.status,
      headers: {},
      body: await response.text(),
    };
  },
}));

type Json = ReturnType<typeof JSON.parse>;

const ADDED = '2026-01-01T00:00:00.000Z';
const USER_ID = 'user';

const song = (title: string): Track => ({
  title,
  artists: [{ name: 'Radiohead', roles: ['main'] }],
  source: { provider: 'spotify', id: title },
});

const playlist = (id: string, name: string, titles: string[]): Playlist =>
  new PlaylistBuilder()
    .withId(id)
    .withName(name)
    .withItems(
      titles.map((title) => ({
        id: `${id}-${title}`,
        addedAtIso: ADDED,
        track: song(title),
      })),
    )
    .build();

const phoneItem = (title: string) => ({
  id: `phone-${title}`,
  addedAtIso: ADDED,
  title,
  artists: ['Radiohead'],
  provider: 'youtube',
  providerId: title,
});

const phonePlaylist = (name: string, titles: string[]) => ({
  name,
  createdAtIso: ADDED,
  items: titles.map(phoneItem),
});

const phoneRecord = (collection: string, id: string, data: Json, rev = 0) => ({
  collection,
  id,
  baseRev: rev,
  data,
});

const localTitles = (id: string) =>
  usePlaylistStore
    .getState()
    .playlists.get(id)
    ?.items.map((item) => item.track.title);

describe('syncEngine against the real server', () => {
  let server: SyncTestServer;
  let phone: {
    push: (body: Json) => Promise<Json>;
    changes: () => Promise<Json>;
  };
  let api: SyncServerApi;

  const sync = (options = {}) => runSync(api, USER_ID, options);

  const phoneRecords = async () => (await phone.changes()).records as Json[];

  const phonePlaylistNamed = async (name: string) =>
    (await phoneRecords()).find((record) => record.data?.name === name);

  beforeEach(async () => {
    localStorage.clear();
    resetInMemoryTauriStore();
    usePlaylistStore.setState({
      index: [],
      playlists: new Map(),
      loaded: true,
    });
    useFavoritesStore.setState({ tracks: [], albums: [], artists: [] });
    useBlacklistStore.setState({ rules: [] });
    useStreamVerificationStore.setState({ verifications: {} });
    useAccountStore.setState({ preferences: {} });

    commandMocks.current!.reset();
    commandMocks
      .current!.command('historyPendingPlays')
      .mockResolvedValue(ok({ plays: [], deletedPlayIds: [] }));
    commandMocks
      .current!.command('historyApplyRemotePlays')
      .mockResolvedValue(ok(null));
    commandMocks
      .current!.command('historyMarkPlaysSynced')
      .mockResolvedValue(ok(null));

    server = await startSyncTestServer();
    const { token: phoneToken } = await server.register('mobile');
    phone = {
      push: (body) => server.call('POST', '/push', body, phoneToken),
      changes: () =>
        server.call('GET', '/changes?since=0', undefined, phoneToken),
    };
    const { token } = await server.login('desktop');
    api = new SyncServerApi(server.url, token);
  });
  afterEach(() => server.stop());

  const savePlaylist = (value: Playlist) =>
    usePlaylistStore.getState().putPlaylist(value);

  it('lets the desktop win when both have a playlist with the same name', async () => {
    await phone.push({
      records: [
        phoneRecord('playlist', 'phone-1', phonePlaylist('Mix', ['Old'])),
        phoneRecord('playlist', 'phone-2', phonePlaylist('Only phone', ['X'])),
      ],
    });
    await savePlaylist(playlist('pc-1', 'mix', ['Creep', 'Karma Police']));

    await sync();

    const shared = (await phoneRecords()).filter(
      (record) => record.data.name.toLowerCase() === 'mix',
    );
    expect(shared).toHaveLength(1);
    expect(shared[0].id).toBe('phone-1');
    expect(shared[0].data.items.map((item: Json) => item.title)).toEqual([
      'Creep',
      'Karma Police',
    ]);
    expect(localTitles('phone-2')).toEqual(['X']);
    expect(usePlaylistStore.getState().index).toHaveLength(2);
  });

  it('sends nothing when nothing changed', async () => {
    await savePlaylist(playlist('pc-1', 'Mix', ['Creep']));
    await sync();
    const push = vi.spyOn(api, 'push');
    await sync();
    expect(push).not.toHaveBeenCalled();
  });

  it('combines songs added on both devices', async () => {
    await savePlaylist(playlist('pc-1', 'Mix', ['Creep']));
    await sync();
    const { rev, data } = await phonePlaylistNamed('Mix');
    await phone.push({
      records: [
        phoneRecord(
          'playlist',
          'pc-1',
          { ...data, items: [...data.items, phoneItem('From phone')] },
          rev,
        ),
      ],
    });
    await usePlaylistStore.getState().addTracks('pc-1', [song('From PC')]);

    await sync();

    expect(localTitles('pc-1')?.toSorted()).toEqual([
      'Creep',
      'From PC',
      'From phone',
    ]);
    expect((await phonePlaylistNamed('Mix')).data.items).toHaveLength(3);
    const push = vi.spyOn(api, 'push');
    await sync();
    expect(push).not.toHaveBeenCalled();
  });

  it('follows deletions in both directions', async () => {
    await savePlaylist(playlist('pc-1', 'One', ['Creep']));
    await savePlaylist(playlist('pc-2', 'Two', ['Creep']));
    await sync();
    const { rev } = await phonePlaylistNamed('One');
    await phone.push({ records: [phoneRecord('playlist', 'pc-1', null, rev)] });
    await usePlaylistStore.getState().deletePlaylist('pc-2');

    await sync();

    expect(usePlaylistStore.getState().index).toEqual([]);
    expect((await phoneRecords()).every((record) => record.data === null)).toBe(
      true,
    );
  });

  it('asks before deleting most of the library, and can restore it', async () => {
    for (let index = 0; index < 12; index++) {
      await savePlaylist(playlist(`pc-${index}`, `P${index}`, ['Creep']));
    }
    await sync();
    usePlaylistStore.setState({ index: [], playlists: new Map() });

    await expect(sync()).rejects.toMatchObject({
      code: 'mass_delete',
      collection: 'playlist',
      count: 12,
    });
    await restoreFromAccount(api, USER_ID);
    expect(usePlaylistStore.getState().index).toHaveLength(12);
    await sync();
    expect((await phoneRecords()).filter((record) => record.data)).toHaveLength(
      12,
    );
  });

  it('shares favorites, blacklist rules, versions and taste', async () => {
    await useFavoritesStore.getState().addTrack(song('Creep'));
    useBlacklistStore.getState().addRule({
      target: 'artist',
      value: 'Nickelback',
      schedule: { type: 'time-window', startTime: '08:05', endTime: '17:00' },
    });
    await phone.push({
      records: [
        phoneRecord('favoriteTrack', 'radiohead::lucky', {
          ...phoneItem('Lucky'),
        }),
        phoneRecord('block', 'track::hello::adele::-', {
          target: 'track',
          value: 'Hello',
          artist: 'Adele',
        }),
        phoneRecord('version', 'radiohead::creep::youtube', {
          artist: 'Radiohead',
          title: 'Creep',
          provider: 'youtube',
          streamId: 'video',
        }),
        phoneRecord('taste', 'artist:muse', {
          kind: 'artist',
          artist: 'Muse',
          preference: 'never',
        }),
      ],
    });

    await sync();

    expect(
      useFavoritesStore.getState().tracks.map((entry) => entry.ref.title),
    ).toEqual(['Lucky', 'Creep']);
    expect(useBlacklistStore.getState().rules).toMatchObject([
      { value: 'Nickelback' },
      { value: 'Hello', artist: 'Adele', schedule: { type: 'always' } },
    ]);
    expect(useStreamVerificationStore.getState().verifications).toEqual({
      'Radiohead:Creep:youtube': 'video',
    });
    expect(useAccountStore.getState().preferences).toMatchObject({
      'artist:muse': { preference: 'never' },
    });
    const records = await phoneRecords();
    expect(
      records.find((record) => record.data.value === 'Nickelback').data,
    ).toEqual({
      target: 'artist',
      value: 'Nickelback',
      startMinute: 485,
      endMinute: 1020,
    });
    const push = vi.spyOn(api, 'push');
    await sync();
    await sync();
    expect(push).not.toHaveBeenCalled();
  });

  it('recognizes a phone favorite on a Spotify playlist track', async () => {
    await phone.push({
      records: [
        phoneRecord(
          'playlist',
          'liked-songs',
          phonePlaylist('Liked Songs', ['Lucky']),
        ),
        phoneRecord('favoriteTrack', 'radiohead::lucky', {
          ...phoneItem('Lucky'),
          addedAtIso: ADDED,
        }),
      ],
    });

    await sync();

    expect(localTitles('liked-songs')).toEqual(['Lucky']);
    expect(useFavoritesStore.getState().isTrackFavorite(song('Lucky'))).toBe(
      true,
    );
  });

  it('likes songs in a newly synced Liked Songs playlist only once', async () => {
    await phone.push({
      records: [
        phoneRecord(
          'playlist',
          'liked-songs',
          phonePlaylist('Liked Songs', ['Lucky']),
        ),
      ],
    });

    await sync();

    expect(useFavoritesStore.getState().isTrackFavorite(song('Lucky'))).toBe(
      true,
    );
    await useFavoritesStore.getState().removeTrack(song('Lucky'));
    await sync();

    expect(useFavoritesStore.getState().isTrackFavorite(song('Lucky'))).toBe(
      false,
    );
  });

  it('exchanges plays with the phone', async () => {
    const play = {
      id: 'phone-play',
      title: 'Creep',
      artists: ['Radiohead'],
      startedAt: 1,
      msPlayed: 2,
    };
    await phone.push({ plays: [play] });
    commandMocks.current!.command('historyPendingPlays').mockResolvedValueOnce(
      ok({
        plays: [
          {
            playId: 'pc-play',
            title: 'Lucky',
            artists: ['Radiohead'],
            albumTitle: null,
            durationMs: null,
            artworkUrl: null,
            provider: 'spotify',
            providerId: '1',
            startedAt: 5,
            msPlayed: 6,
            endReason: 'finished',
            endPositionMs: 6,
          },
        ],
        deletedPlayIds: [],
      }),
    );

    await sync();

    expect(
      commandMocks.current!.command('historyApplyRemotePlays'),
    ).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining(play)]),
      [],
    );
    expect((await phone.changes()).plays).toMatchObject([
      { id: 'pc-play', play: { title: 'Lucky' } },
    ]);
  });
});
