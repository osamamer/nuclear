import type { AudioSource } from '@nuclearplayer/hifi';

import { useSoundStore } from '../../stores/soundStore';
import { Logger } from '../logger';

const FIRST_AUDIO_TIMEOUT_MS = 120_000;

export class StreamTiming {
  private readonly startedAt = performance.now();
  private lastMarkAt = this.startedAt;
  private readonly steps: string[] = [];

  constructor(
    private readonly title: string,
    private readonly signal: AbortSignal,
  ) {}

  mark(step: string): void {
    const now = performance.now();
    this.steps.push(`${step} ${Math.round(now - this.lastMarkAt)}ms`);
    this.lastMarkAt = now;
  }

  report(outcome: string): void {
    Logger.streaming.info(
      `Timing '${this.title}' (${outcome}): ${[...this.steps, `total ${Math.round(performance.now() - this.startedAt)}ms`].join(', ')}`,
    );
  }

  reportFirstAudio(source: AudioSource): void {
    const finish = (outcome: string) => {
      clearTimeout(timeoutId);
      unsubscribe();
      this.signal.removeEventListener('abort', onAbort);
      this.mark('buffering');
      this.report(outcome);
    };
    const onAbort = () => finish('skipped before audio');
    let sourceLoaded = useSoundStore.getState().src === source;
    const unsubscribe = useSoundStore.subscribe((state) => {
      if (state.src === source) {
        sourceLoaded = true;
      } else if (sourceLoaded) {
        finish('replaced before audio');
        return;
      }
      if (sourceLoaded && state.seek > 0) {
        finish('first audio');
      }
    });
    const timeoutId = setTimeout(
      () => finish('no audio yet'),
      FIRST_AUDIO_TIMEOUT_MS,
    );
    this.signal.addEventListener('abort', onAbort, { once: true });
  }
}
