import { DateTime, Interval } from 'luxon';
import { FC, useMemo, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { EmptyState, ScrollableArea, Select } from '@nuclearplayer/ui';

import { useFirstPlayAt } from '../../hooks/queries/useFirstPlayAt';
import { useWrapped } from '../../hooks/queries/useWrapped';
import type { WrappedPeriodId } from '../../utils/wrappedPeriods';
import { WRAPPED_PERIOD_IDS, wrappedRange } from '../../utils/wrappedPeriods';
import { HistoryStatsEmptyState } from '../HistoryStatsEmptyState';
import { WrappedStory } from './WrappedStory';

type WrappedBodyProps = {
  firstPlayAt: number;
};

const WrappedBody: FC<WrappedBodyProps> = ({ firstPlayAt }) => {
  const { t } = useTranslation('history');
  const [now] = useState(() => DateTime.now());
  const [periodId, setPeriodId] = useState<WrappedPeriodId>('thisYear');
  const [customDates, setCustomDates] = useState({
    from: DateTime.fromMillis(firstPlayAt).toFormat('yyyy-MM-dd'),
    to: now.toFormat('yyyy-MM-dd'),
  });
  const range = useMemo(
    () => wrappedRange(periodId, now, firstPlayAt, customDates),
    [periodId, now, firstPlayAt, customDates],
  );
  const { data, isError } = useWrapped(range);
  const periodLabel =
    range &&
    Interval.fromDateTimes(
      DateTime.fromMillis(range.from),
      DateTime.fromMillis(range.to),
    ).toLocaleString(DateTime.DATE_MED);

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <div data-testid="wrapped-period" className="w-44">
          <Select
            label={t('wrapped.period')}
            options={WRAPPED_PERIOD_IDS.map((id) => ({
              id,
              label: t(`wrapped.periods.${id}`),
            }))}
            value={periodId}
            onValueChange={(value) => setPeriodId(value as WrappedPeriodId)}
          />
        </div>
        {periodId === 'custom' &&
          (['from', 'to'] as const).map((edge) => (
            <label
              key={edge}
              className="flex w-44 flex-col gap-2 text-sm font-semibold"
            >
              {t(`wrapped.${edge}`)}
              <input
                type="date"
                placeholder="YYYY-MM-DD"
                className="surface-input border-border focus-visible:ring-ring h-10 rounded-md border-(length:--border-width) px-3 font-normal focus-visible:ring-2 focus-visible:outline-none"
                value={customDates[edge]}
                onChange={(event) => {
                  const value = event.target.value;
                  setCustomDates((dates) => ({ ...dates, [edge]: value }));
                }}
              />
            </label>
          ))}
        {periodLabel && (
          <span
            data-testid="wrapped-dates"
            className="text-foreground/60 pb-2 text-sm"
          >
            {periodLabel}
          </span>
        )}
      </div>
      {!range && (
        <p role="alert" className="text-accent-red text-sm">
          {t('wrapped.invalidRange')}
        </p>
      )}
      {isError && (
        <p role="alert" className="text-accent-red text-sm">
          {t('wrapped.failed')}
        </p>
      )}
      {range &&
        data &&
        periodLabel &&
        (data.summary.msPlayed > 0 ? (
          <WrappedStory
            key={`${range.from}-${range.to}`}
            data={data}
            periodLabel={periodLabel}
          />
        ) : (
          <EmptyState
            data-testid="wrapped-empty"
            title={t('wrapped.empty')}
            description={t('wrapped.emptyDescription')}
            className="flex-1"
          />
        ))}
    </>
  );
};

export const HistoryWrapped: FC = () => {
  const { data: firstPlayAt, isPending } = useFirstPlayAt();

  return (
    <ScrollableArea
      data-testid="history-wrapped"
      viewportClassName="flex flex-col gap-4 p-4"
    >
      {!isPending &&
        (firstPlayAt ? (
          <WrappedBody firstPlayAt={firstPlayAt.at} />
        ) : (
          <HistoryStatsEmptyState />
        ))}
    </ScrollableArea>
  );
};
