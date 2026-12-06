import type { ProviderRef } from '@nuclearplayer/model';

const SPOTIFY_TRACK_PREFIX = 'spotify:track:';
const SPOTIFY_ID = /^[0-9A-Za-z]{22}$/;

export const equivalentSources = ({
  provider,
  id,
}: ProviderRef): ProviderRef[] => {
  if (provider === 'nuclear-legacy' && SPOTIFY_ID.test(id)) {
    return [{ provider: 'spotify', id: `${SPOTIFY_TRACK_PREFIX}${id}` }];
  }
  if (provider === 'spotify' && id.startsWith(SPOTIFY_TRACK_PREFIX)) {
    return [
      { provider: 'nuclear-legacy', id: id.slice(SPOTIFY_TRACK_PREFIX.length) },
    ];
  }
  return [];
};

export const withEquivalentSources = (source: ProviderRef): ProviderRef[] => [
  source,
  ...equivalentSources(source),
];
