import { toast } from 'sonner';

import { i18n } from '@nuclearplayer/i18n';

import { useUpdaterStore } from '../stores/updaterStore';

const TOAST_ID = 'manual-update-check';

const showRestartToast = () => {
  toast.success(i18n.t('updater:readyToRestart'), {
    id: TOAST_ID,
    duration: Infinity,
    action: {
      label: i18n.t('updater:restartNow'),
      onClick: () => void useUpdaterStore.getState().restartToUpdate(),
    },
  });
};

const installUpdate = async () => {
  toast.loading(i18n.t('updater:installing'), { id: TOAST_ID });
  await useUpdaterStore.getState().downloadUpdate();
  const { isReadyToRestart, error } = useUpdaterStore.getState();
  if (isReadyToRestart) {
    showRestartToast();
    return;
  }
  toast.error(i18n.t('updater:installFailed', { error }), { id: TOAST_ID });
};

export const checkForUpdatesManually = async () => {
  const store = useUpdaterStore.getState();

  if (store.isReadyToRestart) {
    showRestartToast();
    return;
  }

  if (store.isChecking || store.isDownloading || store.isInstalling) {
    toast.info(i18n.t('updater:alreadyInProgress'), { id: TOAST_ID });
    return;
  }

  toast.loading(i18n.t('updater:checking'), { id: TOAST_ID });
  const result = await store.checkForUpdate({ manual: true });
  const { updateInfo, isReadyToRestart, error } = useUpdaterStore.getState();

  if (result === 'upToDate') {
    toast.success(i18n.t('updater:upToDate'), { id: TOAST_ID });
    return;
  }

  if (result === 'failed') {
    toast.error(i18n.t('updater:checkFailed', { error }), { id: TOAST_ID });
    return;
  }

  if (error) {
    toast.error(i18n.t('updater:installFailed', { error }), { id: TOAST_ID });
    return;
  }

  if (isReadyToRestart) {
    showRestartToast();
    return;
  }

  toast.info(
    i18n.t('updater:updateFound', { version: updateInfo?.version ?? '' }),
    {
      id: TOAST_ID,
      duration: Infinity,
      action: {
        label: i18n.t('updater:installNow'),
        onClick: () => void installUpdate(),
      },
    },
  );
};
