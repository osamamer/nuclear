import { Monitor, Smartphone } from 'lucide-react';
import { DateTime } from 'luxon';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { Button } from '@nuclearplayer/ui';

import type { AccountDetails } from '../../../apis/syncServerApi';
import { useRemoveDevice } from '../useAccountQueries';

type DeviceListProps = { devices: AccountDetails['devices'] };

export const DeviceList: FC<DeviceListProps> = ({ devices }) => {
  const { t } = useTranslation('account');
  const { mutate: removeDevice, isPending } = useRemoveDevice();

  return (
    <ul className="flex flex-col">
      {devices.map((device) => {
        const Icon = device.platform === 'mobile' ? Smartphone : Monitor;
        return (
          <li
            key={device.id}
            data-testid="account-device"
            className="flex items-center gap-3 py-2"
          >
            <Icon size={20} className="text-foreground/60 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{device.name}</p>
              <p className="text-foreground/55 text-xs">
                {device.isCurrent
                  ? t('devices.current')
                  : t('devices.lastSeen', {
                      time: DateTime.fromMillis(device.lastSeenAt).toRelative(),
                    })}
              </p>
            </div>
            {!device.isCurrent && (
              <Button
                size="xs"
                variant="text"
                disabled={isPending}
                aria-label={t('devices.removeLabel', { name: device.name })}
                onClick={() => removeDevice(device.id)}
              >
                {t('devices.remove')}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
};
