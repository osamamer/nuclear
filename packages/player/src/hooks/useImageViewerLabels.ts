import { useTranslation } from '@nuclearplayer/i18n';

export const useImageViewerLabels = () => {
  const { t } = useTranslation('common');
  return {
    open: t('actions.viewImage'),
    close: t('actions.closeImage'),
    zoomIn: t('actions.zoomIn'),
    zoomOut: t('actions.zoomOut'),
    resetZoom: t('actions.resetZoom'),
  };
};
