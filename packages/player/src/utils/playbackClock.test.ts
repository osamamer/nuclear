import { PlaybackClock } from './playbackClock';

describe('PlaybackClock', () => {
  it('advances with real time while playing', () => {
    const clock = new PlaybackClock();
    clock.report(10_000, 0, true);
    expect(clock.read(500)).toBe(10_500);
  });

  it('holds still while paused', () => {
    const clock = new PlaybackClock();
    clock.report(10_000, 0, false);
    expect(clock.read(5000)).toBe(10_000);
  });

  it('freezes at the live position when paused with a stale report', () => {
    const clock = new PlaybackClock();
    clock.report(10_000, 0, true);
    expect(clock.read(180)).toBe(10_180);
    clock.report(10_000, 180, false);
    expect(clock.read(500)).toBe(10_180);
  });

  it('never moves backwards when a slightly late position arrives', () => {
    const clock = new PlaybackClock();
    clock.report(10_000, 0, true);
    const beforeReport = clock.read(250);
    clock.report(10_200, 250, true);
    expect(clock.read(250)).toBe(beforeReport);
    expect(clock.read(266)).toBeGreaterThan(beforeReport);
  });

  it('never moves backwards when a frame timestamp is slightly earlier than a report', () => {
    const clock = new PlaybackClock();
    clock.report(10_000, 100, true);
    const first = clock.read(116);
    expect(clock.read(112)).toBe(first);
  });

  it('catches up gradually instead of jumping when it falls behind', () => {
    const clock = new PlaybackClock();
    clock.report(10_000, 0, true);
    clock.report(10_300, 250, true);
    expect(clock.read(250)).toBe(10_250);
    expect(clock.read(1050)).toBe(11_100);
  });

  it('jumps straight to a position after a seek', () => {
    const clock = new PlaybackClock();
    clock.report(10_000, 0, true);
    clock.report(60_000, 100, true);
    expect(clock.read(100)).toBe(60_000);
  });
});
