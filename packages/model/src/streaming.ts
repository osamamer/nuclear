import type { ProviderRef, Track } from './index';

export type Stream = {
  url: string;
  protocol: 'file' | 'http' | 'https' | 'hls';
  mimeType?: string;
  bitrateKbps?: number;
  codec?: string;
  container?: string;
  qualityLabel?: string;
  durationMs?: number;
  contentLengthBytes?: number;
  title?: string;
  source: ProviderRef;
};

export type LocalFileInfo = {
  fileUri: string;
  fileSize?: number;
  format?: string;
  bitrateKbps?: number;
  sampleRateHz?: number;
  channels?: number;
  fingerprint?: string;
  scannedAtIso?: string;
};

export type StreamCandidate = {
  id: string;
  title: string;
  durationMs?: number;
  thumbnail?: string;
  uploader?: string;
  viewCount?: number;
  stream?: Stream;
  lastResolvedAtIso?: string;
  failed: boolean;
  timedOut?: boolean;
  userSelected?: boolean;
  source: ProviderRef;
};

export type StreamVerificationStatus =
  'loading' | 'unverified' | 'weaklyVerified' | 'verified' | 'verifiedByUser';

export const stripResolutionState = (track: Track): Track => {
  const next = { ...track };
  delete next.streamCandidates;
  return next;
};
