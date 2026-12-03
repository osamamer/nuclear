import { useTranslation } from '@nuclearplayer/i18n';

import { SyncServerError } from '../../apis/syncServerApi';
import { errorMessage } from '../../utils/errorMessage';

const TRANSLATED_CODES = [
  'unreachable',
  'not_sync_server',
  'invalid_credentials',
  'invalid_invite',
  'username_taken',
  'too_many_attempts',
  'wrong_password',
  'signed_out',
  'invalid_request',
] as const;

export const useAccountError = () => {
  const { t } = useTranslation('account');
  return (error: unknown): string => {
    const code = TRANSLATED_CODES.find(
      (candidate) =>
        error instanceof SyncServerError && error.code === candidate,
    );
    return code
      ? t(`errors.${code}`)
      : t('errors.other', { message: errorMessage(error) });
  };
};
