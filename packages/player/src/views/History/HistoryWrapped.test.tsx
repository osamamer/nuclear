import times from 'lodash-es/times';

import { createHistoryWrapper } from './History.test-wrapper';

const commandMocks = await vi.hoisted(async () => {
  const { TauriCommandMocks } = await import('../../test/utils/commandMocks');
  return new TauriCommandMocks();
});

vi.mock('../../services/tauri/bindings', () => commandMocks.moduleFactory());

const Wrapper = createHistoryWrapper(commandMocks);

const seedListening = () => {
  Wrapper.mockListeningSummary({
    msPlayed: 7_200_000,
    plays: 40,
    tracks: 12,
    artists: 5,
    newArtists: 2,
  });
  Wrapper.mockHourlyListeningTime(
    times(24, (hour) => (hour === 23 ? 7_200_000 : 0)),
  );
  Wrapper.mockDailyListeningTime([{ date: '2026-07-04', value: 7_200_000 }]);
  Wrapper.mockTopArtists({
    name: 'John Maus',
    artworkUrl: null,
    msPlayed: 6_600_000,
    plays: 31,
  });
  Wrapper.mockTopTracks({
    title: 'Believer',
    artists: ['John Maus'],
    artworkUrl: null,
    msPlayed: 1_800_000,
    plays: 9,
  });
};

describe('Wrapped', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.parse('2026-07-11T12:00:00Z'));
    Wrapper.init();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('tells the story of the year so far', async () => {
    seedListening();
    await Wrapper.mount();
    await Wrapper.wrapped.open();

    expect(await Wrapper.wrapped.findMinutes()).toBe('120');
    await Wrapper.wrapped.next();
    expect(Wrapper.wrapped.hero).toBe('John Maus');
    await Wrapper.wrapped.next();
    expect(Wrapper.wrapped.hero).toBe('Believer');
    await Wrapper.wrapped.next();
    expect(Wrapper.wrapped.persona).toBe('Night owl');
    await Wrapper.wrapped.next();
    expect(Wrapper.wrapped.newArtists).toBe('2 of them were new to you');
  });

  it('wraps custom dates, including the whole last day', async () => {
    seedListening();
    await Wrapper.mount();
    await Wrapper.wrapped.open();

    await Wrapper.wrapped.selectPeriod('Custom dates');
    await Wrapper.wrapped.setDate('From', '2026-06-10');
    await Wrapper.wrapped.setDate('To', '2026-06-20');

    expect(
      commandMocks.command('historyListeningSummary'),
    ).toHaveBeenLastCalledWith({
      from: Date.parse('2026-06-10T00:00:00Z'),
      to: Date.parse('2026-06-20T23:59:59.999Z'),
    });
    expect(await Wrapper.wrapped.findMinutes()).toBe('120');
  });

  it('rejects custom dates that end before they start', async () => {
    await Wrapper.mount();
    await Wrapper.wrapped.open();

    await Wrapper.wrapped.selectPeriod('Custom dates');
    await Wrapper.wrapped.setDate('From', '2026-07-20');

    expect(Wrapper.wrapped.alert).toHaveTextContent(
      "Pick a start date that isn't after the end date.",
    );
  });

  it('requests the previous calendar year', async () => {
    await Wrapper.mount();
    await Wrapper.wrapped.open();

    await Wrapper.wrapped.selectPeriod('Last year');

    expect(
      commandMocks.command('historyListeningSummary'),
    ).toHaveBeenLastCalledWith({
      from: Date.parse('2025-01-01T00:00:00Z'),
      to: Date.parse('2025-12-31T23:59:59.999Z'),
    });
  });

  it('shows an empty state for a period without listening', async () => {
    await Wrapper.mount();
    await Wrapper.wrapped.open();

    expect(await Wrapper.wrapped.findEmptyState()).toHaveTextContent(
      'Nothing to wrap yet',
    );
  });

  it('plays the top songs from the summary', async () => {
    seedListening();
    await Wrapper.mount();
    await Wrapper.wrapped.open();
    await Wrapper.wrapped.findMinutes();

    await Wrapper.wrapped.goToSlide(6);
    await Wrapper.wrapped.playTopSongs();

    expect(Wrapper.queue.currentTrackTitle).toBe('Believer');
  });
});
