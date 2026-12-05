import type { FC } from 'react';

import { useStreamResolution } from '../hooks/useStreamResolution';
import { useStreamStatusToasts } from '../hooks/useStreamStatusToasts';

export const StreamResolver: FC = () => {
  useStreamResolution();
  useStreamStatusToasts();
  return null;
};
