import type { StreamCandidate, Track } from '@nuclearplayer/model';

import { streamingHost } from '../streamingHost';
import {
  extractYoutubeVideoId,
  findVersionsByQuery,
  resolveDirectVersion,
} from './trackVersions';

vi.mock('../streamingHost', () => ({
  hasFreshStream: vi.fn().mockReturnValue(false),
  streamingHost: {
    resolveCandidatesForTrack: vi.fn(),
    resolveStreamForCandidate: vi.fn(),
  },
}));

const sampleTrack: Track = {
  title: 'Idioteque',
  artists: [{ name: 'Radiohead', roles: [] }],
  durationMs: 309000,
  source: { provider: 'spotify', id: 'track-1' },
};

describe('extractYoutubeVideoId', () => {
  it('extracts video IDs from watch, short, music, embed, and bare ID inputs', () => {
    expect(
      extractYoutubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    ).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42')).toBe(
      'dQw4w9WgXcQ',
    );
    expect(
      extractYoutubeVideoId('https://music.youtube.com/watch?v=dQw4w9WgXcQ'),
    ).toBe('dQw4w9WgXcQ');
    expect(
      extractYoutubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'),
    ).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeVideoId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('returns null for normal search queries and unrelated URLs', () => {
    expect(extractYoutubeVideoId('radiohead idioteque live')).toBeNull();
    expect(extractYoutubeVideoId('https://example.com/watch?v=123')).toBeNull();
  });
});

describe('findVersionsByQuery', () => {
  it('preserves raw provider order when requested', async () => {
    const candidates: StreamCandidate[] = [
      {
        id: 'first',
        title: 'Idioteque (Live at Glastonbury)',
        failed: false,
        source: { provider: 'youtube', id: 'first' },
      },
      {
        id: 'second',
        title: 'Idioteque (Official Audio)',
        failed: false,
        source: { provider: 'youtube', id: 'second' },
      },
    ];
    vi.mocked(streamingHost.resolveCandidatesForTrack).mockResolvedValue({
      success: true,
      candidates,
    });

    const raw = await findVersionsByQuery(sampleTrack, 'idioteque live', true);
    expect(raw.map((candidate) => candidate.id)).toEqual(['first', 'second']);

    const ranked = await findVersionsByQuery(
      sampleTrack,
      'idioteque live',
      false,
    );
    expect(ranked.map((candidate) => candidate.id)).toEqual([
      'second',
      'first',
    ]);
  });
});

describe('resolveDirectVersion', () => {
  it('resolves a direct YouTube URL into a stream candidate with stream stats', async () => {
    vi.mocked(streamingHost.resolveStreamForCandidate).mockImplementation(
      async (candidate) => ({
        ...candidate,
        stream: {
          url: 'https://example.com/audio.webm',
          protocol: 'https',
          bitrateKbps: 160,
          codec: 'opus',
          container: 'webm',
          durationMs: 310000,
          title: 'Radiohead - Idioteque (BBC Session)',
          source: candidate.source,
        },
      }),
    );

    const resolved = await resolveDirectVersion(
      'https://youtu.be/dQw4w9WgXcQ',
      'youtube',
      'Idioteque',
    );

    expect(resolved.id).toBe('dQw4w9WgXcQ');
    expect(resolved.title).toBe('Radiohead - Idioteque (BBC Session)');
    expect(resolved.durationMs).toBe(310000);
    expect(resolved.stream?.bitrateKbps).toBe(160);
    expect(resolved.stream?.codec).toBe('opus');
  });
});
