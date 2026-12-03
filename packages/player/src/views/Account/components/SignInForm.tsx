import { useMutation } from '@tanstack/react-query';
import { FC, FormEvent, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { Button, FilterChips, Input } from '@nuclearplayer/ui';

import { signIn } from '../../../services/sync/accountService';
import { useAccountStore } from '../../../stores/accountStore';
import { useAccountError } from '../useAccountError';

const MODES = ['signIn', 'createAccount'] as const;

type Mode = (typeof MODES)[number];

export const SignInForm: FC = () => {
  const { t } = useTranslation('account');
  const describeError = useAccountError();
  const savedServerUrl = useAccountStore((state) => state.serverUrl);
  const [mode, setMode] = useState<Mode>('signIn');
  const [serverUrl, setServerUrl] = useState(savedServerUrl);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const { mutate, isPending, error, reset } = useMutation({
    mutationFn: signIn,
  });
  const isNew = mode === 'createAccount';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    mutate({
      serverUrl,
      username,
      password,
      inviteCode: isNew ? inviteCode.trim() : undefined,
    });
  };

  return (
    <form className="flex w-full max-w-md flex-col gap-5" onSubmit={submit}>
      <p className="text-foreground/70 text-sm">{t('signedOutSubtitle')}</p>
      <FilterChips
        items={MODES.map((id) => ({ id, label: t(id) }))}
        selected={mode}
        onChange={(id) => {
          setMode(id as Mode);
          reset();
        }}
      />
      <Input
        label={t('serverUrl')}
        description={t('serverUrlHint')}
        value={serverUrl}
        onChange={(event) => setServerUrl(event.target.value)}
        required
      />
      <Input
        label={t('username')}
        value={username}
        onChange={(event) => setUsername(event.target.value)}
        autoComplete="username"
        required
      />
      <Input
        label={t('password')}
        variant="password"
        description={isNew ? t('passwordHint') : undefined}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        minLength={isNew ? 8 : undefined}
        required
      />
      {isNew && (
        <Input
          label={t('inviteCode')}
          description={t('inviteCodeHint')}
          value={inviteCode}
          onChange={(event) => setInviteCode(event.target.value)}
          required
        />
      )}
      {error && (
        <p role="alert" className="text-accent-red text-sm">
          {describeError(error)}
        </p>
      )}
      <div>
        <Button type="submit" disabled={isPending} data-testid="account-submit">
          {isPending ? t('working') : t(mode)}
        </Button>
      </div>
    </form>
  );
};
