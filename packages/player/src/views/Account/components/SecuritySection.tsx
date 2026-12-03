import { useMutation } from '@tanstack/react-query';
import { FC, FormEvent, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { Button, Dialog, Input } from '@nuclearplayer/ui';

import {
  accountApi,
  deleteAccount,
  signOut,
} from '../../../services/sync/accountService';
import { useAccountError } from '../useAccountError';
import { AccountSection } from './AccountSection';

const ChangePasswordForm: FC = () => {
  const { t } = useTranslation('account');
  const describeError = useAccountError();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const { mutate, isPending, isSuccess, error } = useMutation({
    mutationFn: () => accountApi().changePassword(currentPassword, newPassword),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    mutate();
  };

  return (
    <form className="flex max-w-md flex-col gap-3" onSubmit={submit}>
      <Input
        label={t('security.currentPassword')}
        variant="password"
        value={currentPassword}
        onChange={(event) => setCurrentPassword(event.target.value)}
        autoComplete="current-password"
        required
      />
      <Input
        label={t('security.newPassword')}
        variant="password"
        description={t('passwordHint')}
        value={newPassword}
        onChange={(event) => setNewPassword(event.target.value)}
        autoComplete="new-password"
        minLength={8}
        required
      />
      {error && (
        <p role="alert" className="text-accent-red text-sm">
          {describeError(error)}
        </p>
      )}
      {isSuccess && (
        <p role="status" className="text-sm">
          {t('security.changed')}
        </p>
      )}
      <div>
        <Button type="submit" size="sm" disabled={isPending}>
          {t('security.changePassword')}
        </Button>
      </div>
    </form>
  );
};

export const SecuritySection: FC = () => {
  const { t } = useTranslation('account');
  const describeError = useAccountError();
  const [isDeleting, setIsDeleting] = useState(false);
  const [password, setPassword] = useState('');
  const { mutate, isPending, error } = useMutation({
    mutationFn: deleteAccount,
  });

  return (
    <AccountSection
      title={t('security.title')}
      description={t('security.signOutHint')}
    >
      <ChangePasswordForm />
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          size="sm"
          data-testid="account-sign-out"
          onClick={() => void signOut()}
        >
          {t('security.signOut')}
        </Button>
        <Button size="sm" intent="danger" onClick={() => setIsDeleting(true)}>
          {t('security.delete')}
        </Button>
      </div>
      <Dialog.Root isOpen={isDeleting} onClose={() => setIsDeleting(false)}>
        <Dialog.Title>{t('security.delete')}</Dialog.Title>
        <Dialog.Description>
          {t('security.deleteDescription')}
        </Dialog.Description>
        <div className="mt-4">
          <Input
            label={t('password')}
            variant="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={error ? describeError(error) : undefined}
          />
        </div>
        <Dialog.Actions>
          <Dialog.Close>{t('common:actions.cancel')}</Dialog.Close>
          <Button
            intent="danger"
            disabled={!password || isPending}
            onClick={() => mutate(password)}
          >
            {t('common:actions.delete')}
          </Button>
        </Dialog.Actions>
      </Dialog.Root>
    </AccountSection>
  );
};
