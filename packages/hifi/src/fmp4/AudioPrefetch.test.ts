import { AudioPrefetch, audioPrefetch } from './AudioPrefetch';
import { SegmentFetcher } from './SegmentFetcher';

const URL_A = 'http://127.0.0.1:9100/stream/a';
const URL_B = 'http://127.0.0.1:9100/stream/b';

const bytesOf = (length: number) =>
  Uint8Array.from({ length }, (_, index) => index % 256);

const servingRanges = () =>
  vi.fn(async (_url: string, init?: RequestInit) => {
    const range = new Headers(init?.headers).get('Range') ?? 'bytes=0-0';
    const [start, end] = range.replace('bytes=', '').split('-').map(Number);
    return new Response(bytesOf(end + 1).slice(start, end + 1), {
      status: 206,
    });
  });

describe('audioPrefetch', () => {
  let fetchMock: ReturnType<typeof servingRanges>;

  beforeEach(() => {
    audioPrefetch.clear();
    fetchMock = servingRanges();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('serves ranges inside the prefetched head without touching the network', async () => {
    await audioPrefetch.prefetch(URL_A, 1024);
    fetchMock.mockClear();

    const result = await new SegmentFetcher(URL_A).fetchRange(
      100,
      199,
      new AbortController().signal,
    );

    expect(result).toEqual({ kind: 'ok', bytes: bytesOf(200).slice(100) });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falls back to the network for ranges beyond the prefetched head', async () => {
    await audioPrefetch.prefetch(URL_A, 64);
    fetchMock.mockClear();

    await new SegmentFetcher(URL_A).fetchRange(
      0,
      127,
      new AbortController().signal,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fetches each url only once while a prefetch is in flight', async () => {
    await Promise.all([
      audioPrefetch.prefetch(URL_A, 64),
      audioPrefetch.prefetch(URL_A, 64),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('forgets prefetched audio on request', async () => {
    await audioPrefetch.prefetch(URL_A, 64);
    audioPrefetch.forget(URL_A);

    expect(audioPrefetch.has(URL_A)).toBe(false);
  });

  it('keeps only the most recent heads', async () => {
    const limited = new AudioPrefetch(1);
    await limited.prefetch(URL_A, 64);
    await limited.prefetch(URL_B, 64);

    expect(limited.has(URL_A)).toBe(false);
    expect(limited.has(URL_B)).toBe(true);
  });

  it('reports a failed prefetch without caching it', async () => {
    fetchMock.mockResolvedValueOnce(new Response('gone', { status: 403 }));

    expect(await audioPrefetch.prefetch(URL_A, 64)).toBe(false);
    expect(audioPrefetch.has(URL_A)).toBe(false);
  });
});
