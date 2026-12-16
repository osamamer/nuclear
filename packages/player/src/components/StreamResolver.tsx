import type { FC } from 'react';

import { useStreamPreloading } from '../hooks/useStreamPreloading';
import { useStreamResolution } from '../hooks/useStreamResolution';
import { useStreamStatusToasts } from '../hooks/useStreamStatusToasts';

export const StreamResolver: FC = () => {
  useStreamResolution();
  useStreamPreloading();
  useStreamStatusToasts();
  return null;
};
