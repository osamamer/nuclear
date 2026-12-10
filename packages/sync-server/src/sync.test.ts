import { startTestServer } from './testClient.ts';
import type { TestServer } from './testClient.ts';

const NOW = '2026-12-03T00:00:00.000Z';

const item = (id: string, title = `Song ${id}`) => ({
  id,
  addedAtIso: NOW,
  track: {
    title,
    artists: [{ name: 'Radiohead', roles: ['main'] }],
    album: { title: 'OK Computer', source: { provider: 'spotify', id: 'al' } },
    durationMs: 1000,
    artwork: { items: [{ url: 'https://img/cover.jpg', width: 640 }] },
    source: { provider: 'spotify', id },
  },
});

const playlist = (ids: string[], name = 'Mix') => ({
  name,
  createdAtIso: NOW,
  items: ids.map((id) => item(id)),
});

const play = (id: string, artists = ['Radiohead']) => ({
  id,
  title: 'Creep',
  artists,
  startedAt: 1000,
  msPlayed: 2000,
  endReason: 'finished',
});

const record = (data: unknown, baseRev = 0, id = 'p1') => ({
  collection: 'playlist',
  id,
  baseRev,
  data,
});

const itemIds = (data: { items: { id: string }[] }) =>
  data.items.map((entry) => entry.id);

describe('Sync', () => {
  let server: TestServer;
  let desktop: Awaited<ReturnType<TestServer['register']>>;
  let phone: Awaited<ReturnType<TestServer['login']>>;

  const pushPlaylist = async (ids: string[]): Promise<number> => {
    const { body } = await desktop.push({ records: [record(playlist(ids))] });
    return body.results[0].rev;
  };

  const phonePlaylist = async () => {
    const { body } = await phone.changes();
    return body.records[0];
  };

  beforeEach(async () => {
    server = await startTestServer();
    desktop = await server.register('desktop');
    phone = await server.login('mobile');
  });
  afterEach(() => server.stop());

  it('gives the phone a small version of a desktop playlist', async () => {
    await pushPlaylist(['a']);
    expect((await phonePlaylist()).data).toEqual({
      name: 'Mix',
      description: null,
      artworkUrl: null,
      spotifyUrl: null,
      createdAtIso: NOW,
      items: [
        {
          id: 'a',
          addedAtIso: NOW,
          title: 'Song a',
          artists: ['Radiohead'],
          albumTitle: 'OK Computer',
          durationMs: 1000,
          artworkUrl: 'https://img/cover.jpg',
          provider: 'spotify',
          providerId: 'a',
        },
      ],
    });
  });

  it('keeps the full desktop songs when the phone edits a playlist', async () => {
    const rev = await pushPlaylist(['a', 'b']);
    const { data } = await phonePlaylist();
    const added = {
      id: 'c',
      addedAtIso: NOW,
      title: 'New',
      artists: ['Radiohead'],
      provider: 'youtube',
      providerId: 'video',
    };
    const pushed = await phone.push({
      records: [record({ ...data, items: [data.items[1], added] }, rev)],
    });
    expect(pushed.body.results[0].status).toBe('applied');

    const { body } = await desktop.changes(rev);
    expect(body.records[0].data.items[0]).toEqual(item('b'));
    expect(body.records[0].data.items[1].track).toEqual({
      title: 'New',
      artists: [{ name: 'Radiohead', roles: [] }],
      source: { provider: 'youtube', id: 'video' },
    });
  });

  it('merges edits made on both devices at the same time', async () => {
    const rev = await pushPlaylist(['a', 'b', 'c']);
    const { data } = await phonePlaylist();
    await desktop.push({
      records: [record(playlist(['a', 'b', 'desktop', 'c']), rev)],
    });
    const { body } = await phone.push({
      records: [
        record({ ...data, name: 'Renamed', items: data.items.slice(1) }, rev),
      ],
    });

    expect(body.results[0].status).toBe('merged');
    expect(body.results[0].data.name).toBe('Renamed');
    expect(itemIds(body.results[0].data)).toEqual(['b', 'desktop', 'c']);
  });

  it('gives the same answer when a merged push is sent again', async () => {
    const rev = await pushPlaylist(['a', 'b']);
    await phonePlaylist();
    await desktop.push({ records: [record(playlist(['a', 'b', 'x']), rev)] });
    const { data } = (await phone.changes()).body.records[0];
    const request = {
      records: [record({ ...data, items: data.items.slice(1, 2) }, rev)],
    };
    const first = await phone.push(request);
    const second = await phone.push(request);
    expect(second.body.results[0].rev).toBe(first.body.results[0].rev);
    expect(itemIds(second.body.results[0].data)).toEqual(['b', 'x']);
  });

  it('combines playlists when a new device links with its own copy', async () => {
    await pushPlaylist(['a', 'b']);
    const laptop = await server.login('desktop');
    const { body } = await laptop.push({
      records: [record(playlist(['b', 'laptop']), 0)],
    });

    expect(body.results[0].status).toBe('merged');
    expect(itemIds(body.results[0].data)).toEqual(['a', 'b', 'laptop']);
  });

  it('keeps the songs another device already has when a copy with different song ids arrives', async () => {
    const rev = await pushPlaylist(['a', 'b', 'c']);
    const laptop = await server.login('desktop');
    const reimported = {
      ...playlist([]),
      items: [
        { ...item('old-a', 'Song a'), id: 'legacy-a' },
        { ...item('old-b', 'Song b'), id: 'legacy-b' },
        { ...item('old-x', 'Song x'), id: 'legacy-x' },
      ],
    };
    const { body } = await laptop.push({ records: [record(reimported, rev)] });

    expect(body.results[0].status).toBe('merged');
    expect(itemIds(body.results[0].data)).toEqual(['a', 'b', 'legacy-x', 'c']);
    expect(body.results[0].data.items[0].track.source.id).toBe('a');
  });

  it('treats songs credited to several artists as the same song', async () => {
    const rev = await pushPlaylist(['a']);
    const laptop = await server.login('desktop');
    const joined = {
      ...playlist([]),
      items: [
        {
          ...item('old-a', 'Song a'),
          id: 'legacy-a',
          track: {
            ...item('old-a', 'Song a').track,
            artists: [{ name: 'Radiohead, Björk', roles: ['main'] }],
          },
        },
      ],
    };
    const { body } = await laptop.push({ records: [record(joined, rev)] });

    expect(itemIds(body.results[0].data)).toEqual(['a']);
  });

  it('keeps the copy of a song with more details when both devices have it', async () => {
    const bare = {
      ...item('legacy-a', 'Song a'),
      track: {
        title: 'Song a',
        artists: [{ name: 'Radiohead', roles: [] }],
        source: { provider: 'nuclear-legacy', id: 'a' },
      },
    };
    const rev = (
      await desktop.push({
        records: [record({ ...playlist([]), items: [bare] })],
      })
    ).body.results[0].rev;
    const laptop = await server.login('desktop');
    await laptop.push({ records: [record(playlist(['a']), rev)] });

    const { body } = await desktop.changes(rev);
    expect(body.records[0].data.items).toEqual([item('a')]);
  });

  it('keeps a playlist cover when another device sends the playlist without one', async () => {
    const cover = { items: [{ url: 'https://img/custom.jpg', width: 640 }] };
    const { body: created } = await desktop.push({
      records: [record({ ...playlist(['a']), artwork: cover })],
    });
    const laptop = await server.login('desktop');
    const { body } = await laptop.push({
      records: [record(playlist(['a', 'b']), created.results[0].rev)],
    });

    expect(body.results[0].status).toBe('merged');
    expect(body.results[0].data.artwork).toEqual(cover);
    expect(itemIds(body.results[0].data)).toEqual(['a', 'b']);
  });

  it('deletes a playlist even when another device edited it in the meantime', async () => {
    const rev = await pushPlaylist(['a']);
    await desktop.push({ records: [record(playlist(['a', 'b']), rev)] });
    const { body } = await phone.push({ records: [record(null, rev)] });
    expect(body.results[0].status).toBe('applied');
    expect((await desktop.changes()).body.records[0].data).toBeNull();
  });

  it('does not bring back a deleted playlist when a device that had it syncs an old copy', async () => {
    const rev = await pushPlaylist(['a']);
    await phone.push({ records: [record(null, rev)] });
    const { body } = await desktop.push({
      records: [record(playlist(['a', 'b']), rev)],
    });
    expect(body.results[0].status).toBe('deleted');
    expect((await desktop.changes()).body.records[0].data).toBeNull();
  });

  it('adds a deleted playlist back from a device syncing it for the first time', async () => {
    const rev = await pushPlaylist(['a']);
    await desktop.push({ records: [record(null, rev)] });
    const laptop = await server.login('desktop');
    const { body } = await laptop.push({ records: [record(playlist(['a']))] });
    expect(body.results[0].status).toBe('applied');
  });

  it('keeps a song removed on one device out when another device syncs an old copy', async () => {
    const rev = await pushPlaylist(['a', 'b', 'c']);
    const { data } = await phonePlaylist();
    await desktop.push({ records: [record(playlist(['a', 'c']), rev)] });
    const { body } = await phone.push({
      records: [record({ ...data, name: 'Renamed' }, rev)],
    });
    expect(itemIds(body.results[0].data)).toEqual(['a', 'c']);
  });

  it('passes deletions on to other devices', async () => {
    const rev = await pushPlaylist(['a']);
    await desktop.push({ records: [record(null, rev)] });
    expect((await phonePlaylist()).data).toBeNull();
  });

  it('stops a sync that would delete most of the library', async () => {
    const ids = Array.from({ length: 12 }, (_, index) => `p${index}`);
    const { body } = await desktop.push({
      records: ids.map((id) => record(playlist(['a']), 0, id)),
    });
    const deletions = {
      records: body.results.map((result: { id: string; rev: number }) =>
        record(null, result.rev, result.id),
      ),
    };

    const refused = await desktop.push(deletions);
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({
      error: 'mass_delete',
      collection: 'playlist',
      count: 12,
    });
    const confirmed = await desktop.push({
      ...deletions,
      confirmMassDelete: true,
    });
    expect(confirmed.status).toBe(200);
  });

  it('shares plays once, without sending them back to their device', async () => {
    await phone.push({ plays: [play('1'), play('1')] });
    expect((await phone.changes()).body.plays).toEqual([]);
    const { body } = await desktop.changes();
    expect(body.plays).toEqual([{ id: '1', play: play('1') }]);
    expect((await desktop.changes(body.cursor)).body.plays).toEqual([]);
  });

  it('splits phone artist credits but keeps names it already knows', async () => {
    await desktop.push({ plays: [play('1', ['Tyler, The Creator'])] });
    await phone.push({
      plays: [play('2', ['Tyler, The Creator & Frank Ocean'])],
    });
    const { body } = await desktop.changes();
    expect(body.plays[0].play.artists).toEqual([
      'Tyler, The Creator',
      'Frank Ocean',
    ]);
  });

  it('never brings back a deleted play', async () => {
    await phone.push({ plays: [play('1')] });
    await desktop.push({ deletedPlayIds: ['1'] });
    await phone.push({ plays: [play('1')] });
    expect((await phone.changes()).body.plays).toEqual([
      { id: '1', play: null },
    ]);
  });

  it('pages through a long history without losing anything', async () => {
    await phone.push({
      plays: Array.from({ length: 1200 }, (_, index) => play(`${index}`)),
      records: [
        {
          collection: 'taste',
          id: 'artist:x',
          baseRev: 0,
          data: { kind: 'artist', artist: 'X', preference: 'more' },
        },
      ],
    });
    const received = new Set<string>();
    let cursor = 0;
    let hasMore = true;
    let records = 0;
    while (hasMore) {
      const { body } = await desktop.changes(cursor);
      body.plays.forEach((entry: { id: string }) => received.add(entry.id));
      records += body.records.length;
      ({ cursor, hasMore } = body);
    }
    expect(received.size).toBe(1200);
    expect(records).toBe(1);
  });

  it('can send a device everything, including its own data', async () => {
    await pushPlaylist(['a']);
    expect((await desktop.changes()).body.records).toEqual([]);
    expect((await desktop.changes(0, '&full=1')).body.records).toHaveLength(1);
  });

  it('keeps accounts apart', async () => {
    await pushPlaylist(['a']);
    const friend = await server.register('desktop', 'friend');
    expect((await friend.changes()).body.records).toEqual([]);
  });

  it('rejects data in the wrong shape without saving any of it', async () => {
    const { status } = await desktop.push({
      records: [record(playlist(['a'])), record({ name: 1 }, 0, 'p2')],
    });
    expect(status).toBe(400);
    expect((await phone.changes()).body.records).toEqual([]);
  });
});
