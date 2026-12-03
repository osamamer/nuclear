import maxBy from 'lodash-es/maxBy';
import { DateTime } from 'luxon';

import type { DailyListeningTime } from '../../../services/tauri/bindings';

export type Persona =
  'earlyBird' | 'daydreamer' | 'eveningListener' | 'nightOwl';

const personaForHour = (hour: number): Persona => {
  if (hour >= 5 && hour < 11) {
    return 'earlyBird';
  }
  if (hour >= 11 && hour < 17) {
    return 'daydreamer';
  }
  if (hour >= 17 && hour < 22) {
    return 'eveningListener';
  }
  return 'nightOwl';
};

export const listeningRhythm = (
  hourly: number[],
  daily: DailyListeningTime[],
) => {
  const peakHour = hourly.indexOf(Math.max(...hourly));
  const weekdayTotals = Array.from({ length: 7 }, () => 0);
  daily.forEach((day) => {
    weekdayTotals[DateTime.fromISO(day.date).weekday - 1] += day.value;
  });

  return {
    peakHour,
    persona: personaForHour(peakHour),
    weekdayIndex: weekdayTotals.indexOf(Math.max(...weekdayTotals)),
    biggestDay: maxBy(daily, 'value'),
  };
};
