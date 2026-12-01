import { DateTime } from 'luxon';

import {
  buildPromptSuggestions,
  seasonOf,
  timeOfDaySlot,
} from './promptSuggestions';

const at = (iso: string) => DateTime.fromISO(iso);

describe('prompt suggestions', () => {
  it.each([
    ['2026-12-01T08:00', 'morning'],
    ['2026-12-05T08:00', 'weekendMorning'],
    ['2026-12-01T14:00', 'afternoon'],
    ['2026-12-01T19:00', 'evening'],
    ['2026-12-04T19:00', 'fridayNight'],
    ['2026-12-01T23:30', 'lateNight'],
    ['2026-12-01T02:00', 'lateNight'],
  ])('picks the right moment for %s', (iso, slot) => {
    expect(timeOfDaySlot(at(iso))).toBe(slot);
  });

  it.each([
    ['2026-01-15', 'winter'],
    ['2026-04-15', 'spring'],
    ['2026-07-15', 'summer'],
    ['2026-10-15', 'autumn'],
  ])('picks the season for %s', (iso, season) => {
    expect(seasonOf(at(iso))).toBe(season);
  });

  it('leads with a suggestion for the current moment', () => {
    const [first] = buildPromptSuggestions({ now: at('2026-12-01T23:30') });
    expect(first.key).toBe('lateNight');
  });

  it('fills six suggestions even without any listening history', () => {
    expect(
      buildPromptSuggestions({ now: at('2026-12-01T12:00') }),
    ).toHaveLength(6);
  });
});
