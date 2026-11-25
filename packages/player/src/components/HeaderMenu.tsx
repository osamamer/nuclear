import { MoreVertical, RefreshCw } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { ActionMenu, Button } from '@nuclearplayer/ui';

import { checkForUpdatesManually } from '../services/manualUpdateCheck';

export const HeaderMenu: FC = () => {
  const { t } = useTranslation('updater');

  return (
    <ActionMenu
      trigger={
        <Button
          size="icon-sm"
          variant="text"
          aria-label={t('moreOptions')}
          title={t('moreOptions')}
          data-testid="header-menu-button"
        >
          <MoreVertical />
        </Button>
      }
    >
      <ActionMenu.Item
        icon={<RefreshCw size={16} />}
        onSelect={() => void checkForUpdatesManually()}
        data-testid="header-menu-check-for-updates"
      >
        {t('checkForUpdates')}
      </ActionMenu.Item>
    </ActionMenu>
  );
};
