import type { CatalogTrack, MusicCatalog } from './deezer.ts';
import { startTestServer } from './testClient.ts';
import type { TestServer } from './testClient.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

const track = (id: number, title: string, artist: string): CatalogTrack => ({
  id,
  title,
  artists: [artist],
  albumTitle: null,
  durationMs: 200_000,
  artworkUrl: null,
});

const catalog: MusicCatalog = {
  findArtist: async (name) =>
    name === 'Radiohead' ? { id: 1, name, imageUrl: null } : null,
  relatedArtists: async () => [
    { id: 2, name: 'Muse', imageUrl: null },
    { id: 3, name: 'Portishead', imageUrl: null },
  ],
  topTracks: async (artistId) =>
    artistId === 2
      ? [track(20, 'Starlight', 'Muse'), track(21, 'Hysteria', 'Muse')]
      : [
          track(30, 'Roads', 'Portishead'),
          track(31, 'Glory Box', 'Portishead'),
        ],
};

const play = (
  id: string,
  artist: string,
  title: string,
  overrides: Record<string, unknown> = {},
) => ({
  id,
  title,
  artists: [artist],
  durationMs: 200_000,
  startedAt: Date.now() - DAY_MS,
  msPlayed: 200_000,
  endReason: 'finished',
  ...overrides,
});

const taste = (data: Record<string, string>) => ({
  collection: 'taste',
  id: `${data.kind}:${data.artist}:${data.title ?? ''}`,
  baseRev: 0,
  data,
});

describe('Taste and suggestions', () => {
  let server: TestServer;
  let desktop: Awaited<ReturnType<TestServer['register']>>;

  beforeEach(async () => {
    server = await startTestServer(catalog);
    desktop = await server.register();
  });
  afterEach(() => server.stop());

  const titles = async () => {
    const { body } = await desktop.call('GET', '/suggestions');
    return body.madeForYou.map((entry: CatalogTrack) => entry.title).sort();
  };

  it('learns from finished songs and from early skips', async () => {
    await desktop.push({
      plays: [
        play('1', 'Radiohead', 'Creep'),
        play('2', 'Skipped', 'One', { msPlayed: 3000, endReason: 'skipped' }),
      ],
    });
    const { body } = await desktop.call('GET', '/taste');
    expect(body.artists).toMatchObject([
      { name: 'Radiohead', weight: 1 },
      { name: 'Skipped', weight: 0 },
    ]);
  });

  it('shares the most played songs so a new device can build mixes before it has any history', async () => {
    await desktop.push({
      plays: [
        play('1', 'Radiohead', 'Creep', { artworkUrl: 'https://img/creep' }),
        play('2', 'Radiohead', 'Creep'),
        play('3', 'Portishead', 'Roads'),
        play('4', 'Skipped', 'One', { msPlayed: 3000, endReason: 'skipped' }),
      ],
    });
    const laptop = await server.login('desktop');
    const { body } = await laptop.call('GET', '/taste');
    expect(body.tracks).toEqual([
      expect.objectContaining({
        title: 'Creep',
        artists: ['Radiohead'],
        artworkUrl: 'https://img/creep',
        plays: 2,
      }),
      expect.objectContaining({ title: 'Roads', artists: ['Portishead'] }),
    ]);
  });

  it('leaves out songs you never want to hear from the shared songs', async () => {
    await desktop.push({
      plays: [play('1', 'Radiohead', 'Creep'), play('2', 'Muse', 'Starlight')],
      records: [taste({ kind: 'artist', artist: 'Muse', preference: 'never' })],
    });
    const { body } = await desktop.call('GET', '/taste');
    expect(body.tracks.map((track: { title: string }) => track.title)).toEqual([
      'Creep',
    ]);
  });

  it('suggests new songs from related artists and leaves out known ones', async () => {
    await desktop.push({
      plays: [
        play('1', 'Radiohead', 'Creep'),
        play('2', 'Muse', 'Starlight (Live)', {
          msPlayed: 1000,
          endReason: 'skipped',
        }),
      ],
    });
    expect(await titles()).toEqual(['Glory Box', 'Hysteria', 'Roads']);
  });

  it('follows never and not interested at once, even for saved suggestions', async () => {
    await desktop.push({ plays: [play('1', 'Radiohead', 'Creep')] });
    expect(await titles()).toHaveLength(4);
    await desktop.push({
      records: [
        taste({ kind: 'artist', artist: 'muse', preference: 'never' }),
        taste({
          kind: 'track',
          artist: 'Portishead',
          title: 'Roads',
          preference: 'never',
        }),
      ],
    });
    expect(await titles()).toEqual(['Glory Box']);
  });

  it('never repeats a song in two rows', async () => {
    const wide = await startTestServer({
      findArtist: async (name) => ({ id: 1, name, imageUrl: null }),
      relatedArtists: async () =>
        [10, 20, 30].map((id) => ({
          id,
          name: `Artist ${id}`,
          imageUrl: null,
        })),
      topTracks: async (artistId) =>
        Array.from({ length: 8 }, (_, index) =>
          track(
            artistId * 10 + index,
            `Song ${artistId}-${index}`,
            `Artist ${artistId}`,
          ),
        ),
    });
    const device = await wide.register();
    await device.push({
      plays: [play('1', 'Radiohead', 'Creep'), play('2', 'Blur', 'Song 2')],
    });
    const { body } = await device.call('GET', '/suggestions');
    const ids = [
      ...body.madeForYou,
      ...body.becauseYouListen.flatMap(
        (shelf: { tracks: unknown[] }) => shelf.tracks,
      ),
    ].map((entry) => entry.providerId);
    expect(body.becauseYouListen).toHaveLength(2);
    expect(new Set(ids).size).toBe(ids.length);
    await wide.stop();
  });

  it('brings back songs that were played often, long ago', async () => {
    const startedAt = Date.now() - 100 * DAY_MS;
    await desktop.push({
      plays: ['1', '2', '3'].map((id) =>
        play(id, 'Radiohead', 'Creep', { startedAt }),
      ),
    });
    const { body } = await desktop.call('GET', '/suggestions');
    expect(body.forgotten).toMatchObject([{ title: 'Creep' }]);
  });

  it('still answers when the music catalog is down', async () => {
    const offline = await startTestServer({
      ...catalog,
      findArtist: async () => {
        throw new Error('offline');
      },
    });
    const device = await offline.register();
    await device.push({ plays: [play('1', 'Radiohead', 'Creep')] });
    const { status, body } = await device.call('GET', '/suggestions');
    expect(status).toBe(200);
    expect(body).toMatchObject({ isCatalogAvailable: false, madeForYou: [] });
    await offline.stop();
  });
});
