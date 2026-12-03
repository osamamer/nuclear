import { ShuffleIcon, SparklesIcon } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import type { Track } from '@nuclearplayer/model';
import { Button, Tooltip } from '@nuclearplayer/ui';

import { startSmartShuffle } from '../services/discover/smartShuffle';

type SmartShuffleButtonProps = {
  tracks: Track[];
  playlistId?: string;
};

export const SmartShuffleButton: FC<SmartShuffleButtonProps> = ({
  tracks,
  playlistId,
}) => {
  const { t } = useTranslation('playlists');

  return (
    <Tooltip content={t('smartShuffle')} side="bottom">
      <Button
        variant="text"
        size="icon"
        className="relative rounded-full"
        disabled={tracks.length === 0}
        onClick={() => void startSmartShuffle(tracks, playlistId)}
        aria-label={t('smartShuffle')}
        data-testid="smart-shuffle-button"
      >
        <ShuffleIcon size={18} />
        <SparklesIcon
          size={10}
          className="text-primary absolute top-1.5 right-1.5"
          fill="currentColor"
        />
      </Button>
    </Tooltip>
  );
};
