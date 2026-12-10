import { render, screen } from '@testing-library/react';
import { createRef } from 'react';

import type { LineSyncedLyrics } from '@nuclearplayer/model';

import { SyncedLyrics } from '.';

const LABELS = { currentLine: 'Current line' };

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

  const mountScrolling = () => {
    const viewportRef = createRef<HTMLDivElement>();
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: HTMLElement) {
        const viewport = viewportRef.current;
        const scrollTop = viewport?.scrollTop ?? 0;
        if (this.textContent === 'First line') {
          return new DOMRect(0, 60 - scrollTop);
        }
        if (this.textContent === 'Next line') {
          return new DOMRect(0, 140 - scrollTop);
        }
        return new DOMRect(0, 0);
      },
    );
    const renderAt = (positionMs: number) => (
      <div ref={viewportRef} data-testid="lyrics-viewport">
        <SyncedLyrics
          lyrics={twoLineLyrics}
          positionMs={positionMs}
          onSeek={() => {}}
          labels={LABELS}
          viewportRef={viewportRef}
          autoScroll
        />
      </div>
    );
    const { rerender } = render(renderAt(0));
    return {
      viewport: screen.getByTestId('lyrics-viewport'),
      playTo(positionMs: number, atMs: number) {
        now = atMs;
        rerender(renderAt(positionMs));
      },
    };
  };

  afterEach(() => vi.restoreAllMocks());

  it('starts partway to the next line before that line starts', () => {
    const { viewport, playTo } = mountScrolling();
    playTo(1000, 0);
    expect(viewport.scrollTop).toBe(50);
  });

  it('eases towards the next line instead of jumping', () => {
    const { viewport, playTo } = mountScrolling();
    playTo(1000, 0);

    playTo(2000, 16);
    expect(viewport.scrollTop).toBeGreaterThanOrEqual(50);
    expect(viewport.scrollTop).toBeLessThan(55);

    for (let frame = 2; frame <= 90; frame++) {
      playTo(2000 + frame, frame * 16);
    }
    expect(viewport.scrollTop).toBeGreaterThanOrEqual(69);
    expect(viewport.scrollTop).toBeLessThanOrEqual(72);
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
