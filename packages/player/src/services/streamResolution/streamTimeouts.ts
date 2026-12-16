import { errorMessage } from '../../utils/errorMessage';

const TIMEOUT_PATTERN = /took longer than|timed? ?out|timeout/i;

export const isTimeoutError = (error: unknown): boolean =>
  TIMEOUT_PATTERN.test(errorMessage(error));
