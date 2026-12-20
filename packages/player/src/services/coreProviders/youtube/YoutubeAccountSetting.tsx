import { listen } from '@tauri-apps/api/event';
import { FC, useEffect, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import type { CustomWidgetProps } from '@nuclearplayer/plugin-sdk';
import { Button } from '@nuclearplayer/ui';

import { commands } from '../../tauri/bindings';
import { unwrapResult } from '../../tauri/results';

export const YOUTUBE_AUTH_CHANGED_EVENT = 'youtube-auth-changed';

export const YoutubeAccountSetting: FC<CustomWidgetProps> = () => {
  const { t } = useTranslation('preferences');
  const [signedIn, setSignedIn] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    void commands.youtubeIsSignedIn().then(setSignedIn);
    const unlisten = listen<boolean>(YOUTUBE_AUTH_CHANGED_EVENT, (event) =>
      setSignedIn(event.payload),
    );
    return () => {
      void unlisten.then((stop) => stop());
    };
  }, []);

  const signIn = async () => unwrapResult(await commands.youtubeSignIn());
  const signOut = async () => unwrapResult(await commands.youtubeSignOut());

  return (
    <div
      data-testid="youtube-account-setting"
      className="flex items-center justify-between gap-4"
    >
      <div className="flex flex-col gap-1">
        <span className="text-foreground text-sm font-semibold">
          {t('playback.youtubeAccount.title')}
        </span>
        <span className="text-foreground/60 text-sm select-none">
          {signedIn
            ? t('playback.youtubeAccount.signedIn')
            : t('playback.youtubeAccount.description')}
        </span>
      </div>
      {signedIn ? (
        <Button
          data-testid="youtube-sign-out"
          variant="ghost"
          intent="danger"
          onClick={signOut}
        >
          {t('playback.youtubeAccount.signOut')}
        </Button>
      ) : (
        <Button
          data-testid="youtube-sign-in"
          onClick={signIn}
          disabled={signedIn === undefined}
        >
          {t('playback.youtubeAccount.signIn')}
        </Button>
      )}
    </div>
  );
};
