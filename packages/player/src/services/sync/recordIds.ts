import { normalizeName } from '../discover/trackKeys';

export const songId = (...parts: string[]): string =>
  parts.map(normalizeName).join('::');
