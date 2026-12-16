import type { StreamCandidate, Track } from '@nuclearplayer/model';

import { createMockCandidate } from '../builders/StreamingProviderBuilder';

export const KARMA_POLICE: Track = {
  title: 'Karma Police',
  artists: [{ name: 'Radiohead', roles: ['primary'] }],
  durationMs: 264_000,
  source: { provider: 'test', id: 'karma-police' },
};

export const KARMA_POLICE_VERSIONS = {
  musicVideo: createMockCandidate(
    'kp-video',
    'Radiohead - Karma Police (Official Music Video)',
    { uploader: 'Radiohead', durationMs: 270_000 },
  ),
  live: createMockCandidate(
    'kp-live',
    'Radiohead - Karma Police (Live at Glastonbury 1997)',
    { uploader: 'Concert Archive', durationMs: 281_000 },
  ),
  cover: createMockCandidate('kp-cover', 'Karma Police - Piano Cover', {
    uploader: 'Piano Dan',
    durationMs: 250_000,
  }),
  spedUp: createMockCandidate('kp-sped', 'Karma Police (sped up)', {
    uploader: 'nightcore zone',
    durationMs: 211_000,
  }),
  lyrics: createMockCandidate(
    'kp-lyrics',
    'Radiohead - Karma Police (Lyrics)',
    {
      uploader: 'Lyric Vault',
      durationMs: 264_000,
    },
  ),
  topic: createMockCandidate('kp-topic', 'Karma Police', {
    uploader: 'Radiohead - Topic',
    durationMs: 263_000,
  }),
  officialAudio: createMockCandidate(
    'kp-audio',
    'Radiohead - Karma Police (Official Audio)',
    { uploader: 'Radiohead', durationMs: 264_000 },
  ),
  reupload: createMockCandidate('kp-reupload', 'Radiohead - Karma Police', {
    uploader: 'Some Fan',
    durationMs: 390_000,
  }),
} satisfies Record<string, StreamCandidate>;
