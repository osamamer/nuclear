import { FC, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { FilterChips, ViewShell } from '@nuclearplayer/ui';

import { useAccountStore } from '../../stores/accountStore';
import { AccountOverview } from './components/AccountOverview';
import { SignInForm } from './components/SignInForm';
import { TasteEditor } from './components/TasteEditor';

const TABS = ['overview', 'taste'] as const;

export const Account: FC = () => {
  const { t } = useTranslation('account');
  const session = useAccountStore((state) => state.session);
  const [tab, setTab] = useState<string>('overview');

  if (!session) {
    return (
      <ViewShell data-testid="account-view" title={t('title')}>
        <SignInForm />
      </ViewShell>
    );
  }

  return (
    <ViewShell data-testid="account-view" title={session.username}>
      <FilterChips
        className="mb-6"
        items={TABS.map((id) => ({ id, label: t(`tabs.${id}`) }))}
        selected={tab}
        onChange={setTab}
      />
      {tab === 'taste' ? <TasteEditor /> : <AccountOverview />}
    </ViewShell>
  );
};
