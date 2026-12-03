import { RefreshCw } from 'lucide-react';
import { DateTime } from 'luxon';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { Button } from '@nuclearplayer/ui';

import { SyncServerError } from '../../../apis/syncServerApi';
import { restoreLibrary, syncNow } from '../../../services/sync/accountService';
import { useAccountStore } from '../../../stores/accountStore';
import { useAccountError } from '../useAccountError';

export const SyncStatusCard: FC = () => {
  const { t } = useTranslation('account');
  const status = useAccountStore((state) => state.status);
  const lastSyncedAt = useAccountStore((state) => state.lastSyncedAt);
  const describeError = useAccountError();
  const isSyncing = status.phase === 'syncing';

  if (status.phase === 'needsConfirmation') {
    return (
      <section
        role="alert"
        data-testid="account-mass-delete"
        className="border-accent-red/50 flex flex-col gap-3 rounded-lg border p-4"
      >
        <h2 className="font-bold">{t('massDelete.title')}</h2>
        <p className="text-foreground/70 text-sm">
          {t('massDelete.description', {
            count: status.count,
            items: t(`massDelete.items.${status.collection}`),
          })}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void restoreLibrary()}>
            {t('massDelete.restore')}
          </Button>
          <Button
            size="sm"
            intent="danger"
            onClick={() => void syncNow({ confirmMassDelete: true })}
          >
            {t('massDelete.confirm')}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p data-testid="account-sync-status" className="font-semibold">
          {isSyncing
            ? t('sync.syncing')
            : status.phase === 'failed'
              ? t('sync.failed')
              : lastSyncedAt
                ? t('sync.last', {
                    time: DateTime.fromMillis(lastSyncedAt).toRelative(),
                  })
                : t('sync.never')}
        </p>
        {status.phase === 'failed' && (
          <p className="text-accent-red text-sm">
            {describeError(new SyncServerError(status.code, status.message))}
          </p>
        )}
      </div>
      <Button
        size="sm"
        disabled={isSyncing}
        data-testid="account-sync-now"
        onClick={() => void syncNow()}
      >
        <RefreshCw
          size={15}
          className={isSyncing ? 'mr-1.5 animate-spin' : 'mr-1.5'}
        />
        {t('sync.now')}
      </Button>
    </section>
  );
};
