import { act, render, screen } from '@testing-library/react';
import { createRef } from 'react';

import type { LineSyncedLyrics } from '@nuclearplayer/model';

import { SyncedLyrics } from '.';

const LABELS = { currentLine: 'Current line' };

const readVisualScrollTop = (viewport: HTMLElement) => {
  const linesContainer = screen.getAllByTestId('lyrics-line')[0]
    ?.parentElement as HTMLElement;
  const match = linesContainer.style.transform.match(
    /translate3d\(0(?:px)?,\s*(-?[\d.]+)px,\s*0(?:px)?\)/,
  );
  const shift = match ? Number(match[1]) : 0;
  return viewport.scrollTop - shift;
};

describe('SyncedLyrics', () => {
  const twoLineLyrics: LineSyncedLyrics = {
    type: 'lineSynced',
    metadata: {},
    sections: [
      {
        lines: [
          { startMs: 0, endMs: 4000, segments: [{ text: 'First line' }] },
          { startMs: 4000, endMs: 8000, segments: [{ text: 'Next line' }] },
        ],
      },
    ],
  };

  const mountScrolling = (options?: {
    lyrics?: LineSyncedLyrics;
    heights?: number[];
    isPlaying?: boolean;
    getPositionMs?: (frameTime: number) => number;
  }) => {
    const viewportRef = createRef<HTMLDivElement>();
    const lyrics = options?.lyrics ?? twoLineLyrics;
    const heights = options?.heights ?? [80, 80];
    const lineTops = heights.reduce<number[]>((acc, height, index) => {
      acc.push(index === 0 ? 60 : acc[index - 1] + heights[index - 1]);
      return acc;
    }, []);
    const allLines = lyrics.sections.flatMap((section) => section.lines);
    const lineTexts = allLines.map((line) =>
      line.segments.map((segment) => segment.text).join(''),
    );

    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: HTMLElement) {
        const viewport = viewportRef.current;
        const scrollTop = viewport?.scrollTop ?? 0;
        const match = this.parentElement?.style.transform.match(
          /translate3d\(0(?:px)?,\s*(-?[\d.]+)px,\s*0(?:px)?\)/,
        );
        const shift = match ? Number(match[1]) : 0;
        const index = lineTexts.indexOf(this.textContent ?? '');
        if (index >= 0) {
          return new DOMRect(0, lineTops[index] - scrollTop + shift);
        }
        return new DOMRect(0, 0);
      },
    );

    const renderAt = (positionMs: number, autoScroll = true) => (
      <div ref={viewportRef} data-testid="lyrics-viewport">
        <SyncedLyrics
          lyrics={lyrics}
          positionMs={positionMs}
          onSeek={() => {}}
          labels={LABELS}
          viewportRef={viewportRef}
          autoScroll={autoScroll}
          isPlaying={options?.isPlaying}
          getPositionMs={options?.getPositionMs}
        />
      </div>
    );

    const { rerender } = render(renderAt(0));
    return {
      viewport: screen.getByTestId('lyrics-viewport'),
      rerenderAt(positionMs: number, autoScroll = true) {
        rerender(renderAt(positionMs, autoScroll));
      },
    };
  };

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts partway to the next line before that line starts', () => {
    const { viewport, rerenderAt } = mountScrolling({ isPlaying: false });
    rerenderAt(1000);
    expect(readVisualScrollTop(viewport)).toBe(50);
  });

  it('scrolls smoothly via GPU transform without touching scrollTop on long slow lines', () => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    });
    const longSlowLyrics: LineSyncedLyrics = {
      type: 'lineSynced',
      metadata: {},
      sections: [
        {
          lines: [
            { startMs: 0, endMs: 2000, segments: [{ text: 'Short intro' }] },
            {
              startMs: 2000,
              endMs: 18000,
              segments: [{ text: 'A very long line held for sixteen seconds' }],
            },
            {
              startMs: 18000,
              endMs: 22000,
              segments: [{ text: 'Outro line' }],
            },
          ],
        },
      ],
    };

    const { viewport } = mountScrolling({
      lyrics: longSlowLyrics,
      heights: [80, 240, 80],
      isPlaying: true,
      getPositionMs: (frameTime) => frameTime,
    });

    const initialScrollTop = viewport.scrollTop;
    let previousVisualTop = readVisualScrollTop(viewport);

    for (let step = 0; step < 30; step++) {
      act(() => {
        vi.advanceTimersByTime(16);
      });
      const currentVisualTop = readVisualScrollTop(viewport);
      expect(viewport.scrollTop).toBe(initialScrollTop);
      expect(currentVisualTop).toBeGreaterThanOrEqual(previousVisualTop);
      previousVisualTop = currentVisualTop;
    }

    expect(previousVisualTop).toBeGreaterThan(initialScrollTop + 10);
  });

  it('transfers visual scroll position cleanly back to scrollTop when auto-scroll turns off', () => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    });
    const { viewport, rerenderAt } = mountScrolling({
      isPlaying: true,
      getPositionMs: (frameTime) => frameTime,
    });

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    const visualBeforeStop = readVisualScrollTop(viewport);
    expect(visualBeforeStop).toBeCloseTo(70, 0);

    rerenderAt(2000, false);

    const linesContainer = screen.getAllByTestId('lyrics-line')[0]
      ?.parentElement as HTMLElement;
    expect(linesContainer.style.transform).toBe('');
    expect(viewport.scrollTop).toBe(Math.round(visualBeforeStop));
  });

  it('(Snapshot) renders line synced lyrics', () => {
    const { container } = render(
      <SyncedLyrics
        positionMs={5000}
        onSeek={() => {}}
        labels={LABELS}
        viewportRef={createRef()}
        autoScroll
        lyrics={{
          type: 'lineSynced',
          metadata: {},
          sections: [
            {
              label: 'Verse 1',
              lines: [
                {
                  startMs: 0,
                  endMs: 4000,
                  segments: [{ text: 'Lorem ipsum dolor' }],
                },
                {
                  startMs: 4000,
                  endMs: 8000,
                  segments: [{ text: 'Sit amet' }],
                },
              ],
            },
            {
              label: 'Chorus',
              lines: [
                {
                  startMs: 8000,
                  endMs: 12000,
                  segments: [{ text: 'Consectetur adipiscing' }],
                },
              ],
            },
          ],
        }}
      />,
    );
    expect(container).toMatchSnapshot();
  });

  it('(Snapshot) renders word synced lyrics', () => {
    const { container } = render(
      <SyncedLyrics
        positionMs={750}
        onSeek={() => {}}
        labels={LABELS}
        viewportRef={createRef()}
        autoScroll
        lyrics={{
          type: 'wordSynced',
          metadata: {},
          sections: [
            {
              lines: [
                {
                  startMs: 0,
                  endMs: 2000,
                  segments: [
                    { text: 'Lorem ', startMs: 0, endMs: 500 },
                    { text: 'ipsum ', startMs: 500, endMs: 1000 },
                    { text: 'dolor', startMs: 1000, endMs: 2000 },
                  ],
                },
                {
                  startMs: 2000,
                  endMs: 4000,
                  segments: [
                    { text: 'Sit ', startMs: 2000, endMs: 3000 },
                    { text: 'amet', startMs: 3000, endMs: 4000 },
                  ],
                },
              ],
            },
          ],
        }}
      />,
    );
    expect(container).toMatchSnapshot();
  });
});
