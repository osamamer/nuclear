import shuffle from 'lodash-es/shuffle';
import { Play, Plus, Shuffle } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import type { Track } from '@nuclearplayer/model';
import { Button, Tooltip } from '@nuclearplayer/ui';

import { useQueueActions } from '../hooks/useQueueActions';
import { playbackManager } from '../services/playback';

type DetailActionsProps = {
  tracks: Track[];
};

export const DetailActions: FC<DetailActionsProps> = ({ tracks }) => {
  const { t } = useTranslation('trackTable');
  const queueActions = useQueueActions();
  const isDisabled = tracks.length === 0;

  return (
    <>
      <Tooltip content={t('playAll')} side="bottom">
        <Button
          size="flexible"
          className="surface-primary hover:bg-primary size-14 justify-center rounded-full transition-transform hover:scale-105"
          data-testid="play-all-button"
          aria-label={t('playAll')}
          disabled={isDisabled}
          onClick={() => playbackManager.playTracks(tracks)}
        >
          <Play size={22} fill="currentColor" />
        </Button>
      </Tooltip>
      <Tooltip content={t('shuffleAll')} side="bottom">
        <Button
          size="icon"
          variant="text"
          className="rounded-full"
          data-testid="shuffle-all-button"
          aria-label={t('shuffleAll')}
          disabled={isDisabled}
          onClick={() => playbackManager.playTracks(shuffle(tracks))}
        >
          <Shuffle size={20} />
        </Button>
      </Tooltip>
      <Tooltip content={t('addAllToQueue')} side="bottom">
        <Button
          size="icon"
          variant="text"
          className="rounded-full"
          data-testid="add-all-to-queue-button"
          aria-label={t('addAllToQueue')}
          disabled={isDisabled}
          onClick={() => queueActions.addToQueue(tracks)}
        >
          <Plus size={22} />
        </Button>
      </Tooltip>
    </>
  );
};
