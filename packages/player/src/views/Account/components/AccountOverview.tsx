import { useMutation } from '@tanstack/react-query';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { Button, CopyButton } from '@nuclearplayer/ui';

import { accountApi } from '../../../services/sync/accountService';
import { useAccountError } from '../useAccountError';
import { useAccountDetails } from '../useAccountQueries';
import { AccountSection } from './AccountSection';
import { DeviceList } from './DeviceList';
import { SecuritySection } from './SecuritySection';
import { SyncStatusCard } from './SyncStatusCard';

const CopyableValue: FC<{ value: string; 'data-testid'?: string }> = ({
  value,
  'data-testid': dataTestId,
}) => (
  <div className="flex items-center gap-2">
    <code
      data-testid={dataTestId}
      className="bg-foreground/5 rounded px-2 py-1 text-sm select-text"
    >
      {value}
    </code>
    <CopyButton text={value} />
  </div>
);

const InviteSection: FC = () => {
  const { t } = useTranslation('account');
  const describeError = useAccountError();
  const { mutate, data, isPending, error } = useMutation({
    mutationFn: () => accountApi().createInvite(),
  });

  return (
    <AccountSection
      title={t('invite.title')}
      description={t('invite.description')}
    >
      {data && (
        <CopyableValue value={data.code} data-testid="account-invite-code" />
      )}
      {error && (
        <p role="alert" className="text-accent-red text-sm">
          {describeError(error)}
        </p>
      )}
      <div>
        <Button size="sm" disabled={isPending} onClick={() => mutate()}>
          {t('invite.create')}
        </Button>
      </div>
    </AccountSection>
  );
};

export const AccountOverview: FC = () => {
  const { t } = useTranslation('account');
  const { data: account } = useAccountDetails();
  const counts = account?.counts ?? {};
  const totals = {
    play: counts.play ?? 0,
    playlist: counts.playlist ?? 0,
    favorites:
      (counts.favoriteTrack ?? 0) +
      (counts.favoriteAlbum ?? 0) +
      (counts.favoriteArtist ?? 0),
    block: counts.block ?? 0,
    version: counts.version ?? 0,
  };

  return (
    <div className="flex w-full max-w-2xl flex-col gap-6 pb-10">
      <SyncStatusCard />
      {account && (
        <>
          <dl className="flex flex-wrap gap-x-8 gap-y-3">
            {(Object.keys(totals) as (keyof typeof totals)[]).map((key) => (
              <div key={key} data-testid={`account-count-${key}`}>
                <dt className="text-foreground/55 text-xs">
                  {t(`counts.${key}`)}
                </dt>
                <dd className="text-xl font-bold">
                  {totals[key].toLocaleString()}
                </dd>
              </div>
            ))}
          </dl>
          <AccountSection
            title={t('phone.title')}
            description={t('phone.description')}
          >
            {account.addresses.map((address) => (
              <CopyableValue
                key={address}
                value={address}
                data-testid="account-address"
              />
            ))}
          </AccountSection>
          <AccountSection title={t('devices.title')}>
            <DeviceList devices={account.devices} />
          </AccountSection>
          {account.isAdmin && <InviteSection />}
        </>
      )}
      <SecuritySection />
    </div>
  );
};
