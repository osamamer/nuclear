import { useEffect } from 'react';
import { toast } from 'sonner';

import { useTranslation } from '@nuclearplayer/i18n';

import {
  StreamStatus,
  useStreamStatusStore,
} from '../stores/streamStatusStore';

const TOAST_ID = 'stream-status';
const QUIET_PERIOD_MS = 2500;

export const useStreamStatusToasts = (): void => {
  const { t } = useTranslation('streaming');
  const { t: translateAny } = useTranslation();

  useEffect(() => {
    let pendingTimer: ReturnType<typeof setTimeout> | undefined;
    let loadingSince = 0;
    let hiddenItemId: string | undefined;

    const showLoading = (message: string, itemId: string) => {
      toast.loading(message, {
        id: TOAST_ID,
        dismissible: true,
        cancel: {
          label: t('status.hide'),
          onClick: () => {
            hiddenItemId = itemId;
            clearTimeout(pendingTimer);
            pendingTimer = undefined;
          },
        },
      });
    };

    const describe = (status: StreamStatus): string | undefined => {
      switch (status.phase) {
        case 'searching':
          return t('status.searching', { title: status.title });
        case 'trying':
          return status.attempt === 1
            ? t('status.resolving', { title: status.title })
            : t('status.retrying', {
                title: status.title,
                attempt: status.attempt,
                total: status.total,
              });
        case 'buffering':
          return t('status.buffering', { title: status.title });
        default:
          return undefined;
      }
    };

    const show = (status: StreamStatus) => {
      if (status.phase === 'idle') {
        clearTimeout(pendingTimer);
        pendingTimer = undefined;
        loadingSince = 0;
        hiddenItemId = undefined;
        toast.dismiss(TOAST_ID);
        return;
      }

      if (status.phase === 'failed') {
        clearTimeout(pendingTimer);
        pendingTimer = undefined;
        loadingSince = 0;
        toast.error(t('status.failed', { title: status.title }), {
          id: TOAST_ID,
          description: translateAny(status.reason as never, {
            defaultValue: status.reason,
          }),
          duration: 8000,
        });
        return;
      }

      const message = describe(status);
      if (!message || !('itemId' in status)) {
        return;
      }
      if (status.itemId === hiddenItemId) {
        return;
      }
      hiddenItemId = undefined;
      if (!loadingSince) {
        loadingSince = Date.now();
      }
      const waited = Date.now() - loadingSince;
      clearTimeout(pendingTimer);
      if (
        waited >= QUIET_PERIOD_MS ||
        (status.phase === 'trying' && status.attempt > 1)
      ) {
        showLoading(message, status.itemId);
        return;
      }
      pendingTimer = setTimeout(() => {
        const current = useStreamStatusStore.getState().status;
        const latest = describe(current);
        if (latest && 'itemId' in current && current.itemId !== hiddenItemId) {
          showLoading(latest, current.itemId);
        }
      }, QUIET_PERIOD_MS - waited);
    };

    const unsubscribe = useStreamStatusStore.subscribe((state, previous) => {
      if (state.status !== previous.status) {
        show(state.status);
      }
    });

    return () => {
      clearTimeout(pendingTimer);
      unsubscribe();
    };
  }, [t, translateAny]);
};
