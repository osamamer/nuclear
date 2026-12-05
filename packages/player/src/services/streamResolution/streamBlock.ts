import { errorMessage } from '../../utils/errorMessage';

const BOT_CHECK_ERROR_PREFIX = 'youtube_bot_check:';
const BLOCK_DURATION_MS = 10 * 60 * 1000;

export const isBotCheckError = (error: unknown): boolean =>
  errorMessage(error).includes(BOT_CHECK_ERROR_PREFIX);

class StreamBlock {
  private blockedAt = 0;

  markBlocked(): void {
    this.blockedAt = Date.now();
  }

  clear(): void {
    this.blockedAt = 0;
  }

  isBlocked(): boolean {
    return this.remainingMs() > 0;
  }

  remainingMs(): number {
    if (!this.blockedAt) {
      return 0;
    }
    return Math.max(0, this.blockedAt + BLOCK_DURATION_MS - Date.now());
  }

  blockedSince(timestamp: number): boolean {
    return this.blockedAt >= timestamp && this.blockedAt > 0;
  }
}

export const streamBlock = new StreamBlock();
