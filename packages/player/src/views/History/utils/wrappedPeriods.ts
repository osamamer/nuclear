import { DateTime } from 'luxon';

import type { TimeRange } from '../../../services/tauri/bindings';

export const WRAPPED_PERIOD_IDS = [
  'thisWeek',
  'thisMonth',
  'lastMonth',
  'thisYear',
  'lastYear',
  'allTime',
  'custom',
] as const;

export type WrappedPeriodId = (typeof WRAPPED_PERIOD_IDS)[number];

export type CustomDates = {
  from: string;
  to: string;
};

const toRange = (from: DateTime, to: DateTime): TimeRange => ({
  from: from.toMillis(),
  to: to.toMillis(),
});

const customRange = ({ from, to }: CustomDates): TimeRange | null => {
  const start = DateTime.fromISO(from).startOf('day');
  const end = DateTime.fromISO(to).endOf('day');
  if (!start.isValid || !end.isValid || start > end) {
    return null;
  }
  return toRange(start, end);
};

export const wrappedRange = (
  periodId: WrappedPeriodId,
  now: DateTime,
  firstPlayAt: number,
  custom: CustomDates,
): TimeRange | null => {
  const lastMonth = now.minus({ months: 1 });
  const lastYear = now.minus({ years: 1 });

  switch (periodId) {
    case 'thisWeek':
      return toRange(now.startOf('week'), now);
    case 'thisMonth':
      return toRange(now.startOf('month'), now);
    case 'lastMonth':
      return toRange(lastMonth.startOf('month'), lastMonth.endOf('month'));
    case 'thisYear':
      return toRange(now.startOf('year'), now);
    case 'lastYear':
      return toRange(lastYear.startOf('year'), lastYear.endOf('year'));
    case 'allTime':
      return { from: firstPlayAt, to: now.toMillis() };
    case 'custom':
      return customRange(custom);
  }
};
