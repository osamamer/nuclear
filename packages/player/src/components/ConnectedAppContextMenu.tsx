import { RefreshCw } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { ContextMenu, ContextMenuPosition } from '@nuclearplayer/ui';

import { checkForUpdatesManually } from '../services/manualUpdateCheck';

type ConnectedAppContextMenuProps = {
  position: ContextMenuPosition | null;
  onClose: () => void;
};

export const ConnectedAppContextMenu: FC<ConnectedAppContextMenuProps> = ({
  position,
  onClose,
}) => {
  const { t } = useTranslation('updater');

  return (
    <ContextMenu position={position} onClose={onClose}>
      <ContextMenu.Item
        icon={<RefreshCw size={16} />}
        onSelect={() => void checkForUpdatesManually()}
        data-testid="app-context-menu-check-for-updates"
      >
        {t('checkForUpdates')}
      </ContextMenu.Item>
    </ContextMenu>
  );
};
