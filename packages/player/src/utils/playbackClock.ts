const SNAP_THRESHOLD_MS = 400;
const CORRECTION_WINDOW_MS = 800;
const MAX_RATE_CHANGE = 0.25;

export class PlaybackClock {
  #anchorMs = 0;
  #anchorAt = 0;
  #rateOffset = 0;
  #lastReportedMs: number | null = null;
  #isAdvancing = false;

  report(positionMs: number, now: number, isAdvancing: boolean) {
    if (
      positionMs === this.#lastReportedMs &&
      isAdvancing === this.#isAdvancing
    ) {
      return;
    }
    const predicted = this.read(now);
    const error = positionMs - predicted;
    const wasAdvancing = this.#isAdvancing;
    this.#lastReportedMs = positionMs;
    this.#isAdvancing = isAdvancing;
    if (!isAdvancing || !wasAdvancing || Math.abs(error) > SNAP_THRESHOLD_MS) {
      this.#anchorMs = positionMs;
      this.#anchorAt = now;
      this.#rateOffset = 0;
      return;
    }
    this.#anchorMs = predicted;
    this.#anchorAt = now;
    this.#rateOffset = Math.max(
      -MAX_RATE_CHANGE,
      Math.min(MAX_RATE_CHANGE, error / CORRECTION_WINDOW_MS),
    );
  }

  read(now: number): number {
    if (!this.#isAdvancing) {
      return this.#anchorMs;
    }
    const elapsed = Math.max(0, now - this.#anchorAt);
    return (
      this.#anchorMs +
      elapsed +
      this.#rateOffset * Math.min(elapsed, CORRECTION_WINDOW_MS)
    );
  }
}
