import { createMockCandidate } from '../../test/builders/StreamingProviderBuilder';
import {
  KARMA_POLICE,
  KARMA_POLICE_VERSIONS as VERSIONS,
} from '../../test/fixtures/versionCandidates';
import { rankCandidates } from './candidateRanking';

const idsOf = (candidates: { id: string }[]) =>
  candidates.map((candidate) => candidate.id);

describe('rankCandidates', () => {
  it('puts official audio from the artist first and penalizes alternate takes', () => {
    const ranked = rankCandidates(KARMA_POLICE, [
      VERSIONS.live,
      VERSIONS.cover,
      VERSIONS.spedUp,
      VERSIONS.musicVideo,
      VERSIONS.lyrics,
      VERSIONS.officialAudio,
      VERSIONS.topic,
    ]);

    expect(idsOf(ranked).slice(0, 2)).toEqual(['kp-audio', 'kp-topic']);
    expect(idsOf(ranked).slice(-3)).toEqual(
      expect.arrayContaining(['kp-live', 'kp-cover', 'kp-sped']),
    );
  });

  it('prefers the artist topic channel over a music video', () => {
    const ranked = rankCandidates(KARMA_POLICE, [
      VERSIONS.musicVideo,
      VERSIONS.topic,
    ]);

    expect(idsOf(ranked)).toEqual(['kp-topic', 'kp-video']);
  });

  it('prefers a duration close to the track over a long re-upload', () => {
    const closeMatch = createMockCandidate(
      'close',
      'Radiohead - Karma Police',
      {
        durationMs: 265_000,
      },
    );

    const ranked = rankCandidates(KARMA_POLICE, [
      VERSIONS.reupload,
      closeMatch,
    ]);

    expect(idsOf(ranked)).toEqual(['close', 'kp-reupload']);
  });

  it('does not penalize live versions when the track itself is live', () => {
    const liveTrack = { ...KARMA_POLICE, title: 'Karma Police (Live)' };
    const studio = createMockCandidate('studio', 'Radiohead - Karma Police');

    const ranked = rankCandidates(liveTrack, [studio, VERSIONS.live]);

    expect(idsOf(ranked)).toEqual(['kp-live', 'studio']);
  });

  it('does not penalize the variant the user is looking for', () => {
    const ranked = rankCandidates(
      KARMA_POLICE,
      [VERSIONS.officialAudio, VERSIONS.live],
      'live',
    );

    expect(idsOf(ranked)).toEqual(['kp-live', 'kp-audio']);
  });

  it('breaks ties with the higher audio bitrate', () => {
    const low = createMockCandidate('low', 'Radiohead - Karma Police', {
      stream: {
        url: 'https://example.com/low',
        protocol: 'https',
        bitrateKbps: 48,
        source: { provider: 'test', id: 'low' },
      },
    });
    const high = createMockCandidate('high', 'Radiohead - Karma Police', {
      stream: {
        url: 'https://example.com/high',
        protocol: 'https',
        bitrateKbps: 160,
        source: { provider: 'test', id: 'high' },
      },
    });

    expect(idsOf(rankCandidates(KARMA_POLICE, [low, high]))).toEqual([
      'high',
      'low',
    ]);
  });

  it('keeps the provider order when nothing tells candidates apart', () => {
    const first = createMockCandidate('first', 'Karma Police');
    const second = createMockCandidate('second', 'Karma Police');

    expect(idsOf(rankCandidates(KARMA_POLICE, [first, second]))).toEqual([
      'first',
      'second',
    ]);
  });
});
