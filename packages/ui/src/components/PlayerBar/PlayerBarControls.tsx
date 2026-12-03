import {
  BoomBox,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { FC } from 'react';

import { RepeatMode } from '@nuclearplayer/model';

import { Button } from '..';
import { cn } from '../../utils';
import { Tooltip } from '../Tooltip';

type PlayerBarControlsLabels = {
  shuffleOn?: string;
  shuffleOff?: string;
  smartShuffleOn?: string;
  repeatOff?: string;
  repeatAll?: string;
  repeatOne?: string;
  discoveryOn?: string;
  discoveryOff?: string;
};

const REPEAT_LABEL_KEY: Record<RepeatMode, keyof PlayerBarControlsLabels> = {
  off: 'repeatOff',
  all: 'repeatAll',
  one: 'repeatOne',
};

type PlayerBarControlsProps = {
  isPlaying?: boolean;
  isTrackChangeDisabled?: boolean;
  isShuffleActive?: boolean;
  isSmartShuffleActive?: boolean;
  isDiscoveryActive?: boolean;
  repeatMode?: RepeatMode;
  labels: PlayerBarControlsLabels;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onShuffleToggle: () => void;
  onRepeatToggle: () => void;
  onDiscoveryToggle?: () => void;
  showDiscovery: boolean;
  className?: string;
};

export const PlayerBarControls: FC<PlayerBarControlsProps> = ({
  isPlaying = false,
  isTrackChangeDisabled = false,
  isShuffleActive = false,
  isSmartShuffleActive = false,
  isDiscoveryActive = false,
  repeatMode = 'off',
  labels,
  onPlayPause,
  onNext,
  onPrevious,
  onShuffleToggle,
  onRepeatToggle,
  onDiscoveryToggle,
  showDiscovery,
  className = '',
}) => (
  <div className={cn('flex items-center justify-center gap-2', className)}>
    <Tooltip
      content={
        isSmartShuffleActive
          ? labels?.smartShuffleOn
          : isShuffleActive
            ? labels?.shuffleOn
            : labels?.shuffleOff
      }
      side="top"
    >
      <Button
        size="icon"
        variant={isShuffleActive ? 'default' : 'text'}
        className="relative rounded-full"
        aria-pressed={isShuffleActive}
        data-selected={isShuffleActive || undefined}
        data-smart={isSmartShuffleActive || undefined}
        onClick={onShuffleToggle}
        data-testid="player-shuffle-button"
      >
        <Shuffle size={16} />
        {isSmartShuffleActive && (
          <Sparkles
            size={9}
            className="absolute top-1 right-1"
            fill="currentColor"
            data-testid="player-smart-shuffle-indicator"
          />
        )}
      </Button>
    </Tooltip>
    <Button
      size="icon"
      variant="text"
      className="rounded-full"
      disabled={isTrackChangeDisabled}
      onClick={onPrevious}
    >
      <SkipBack size={16} />
    </Button>
    <Button
      size="icon"
      className="surface-primary rounded-full"
      onClick={onPlayPause}
      data-testid={isPlaying ? 'player-pause-button' : 'player-play-button'}
    >
      {isPlaying ? <Pause size={16} /> : <Play size={16} />}
    </Button>
    <Button
      size="icon"
      variant="text"
      className="rounded-full"
      disabled={isTrackChangeDisabled}
      onClick={onNext}
      data-testid="player-next-button"
    >
      <SkipForward size={16} />
    </Button>
    <Tooltip content={labels?.[REPEAT_LABEL_KEY[repeatMode]]} side="top">
      <Button
        size="icon"
        variant={repeatMode !== 'off' ? 'default' : 'text'}
        className="rounded-full"
        aria-pressed={repeatMode !== 'off'}
        data-selected={repeatMode !== 'off' || undefined}
        onClick={onRepeatToggle}
        data-testid="player-repeat-button"
      >
        {repeatMode === 'one' && <Repeat1 size={16} />}
        {repeatMode !== 'one' && <Repeat size={16} />}
      </Button>
    </Tooltip>
    {showDiscovery && (
      <Tooltip
        content={isDiscoveryActive ? labels?.discoveryOn : labels?.discoveryOff}
        side="top"
      >
        <Button
          size="icon"
          variant={isDiscoveryActive ? 'default' : 'text'}
          className="rounded-full"
          aria-pressed={isDiscoveryActive}
          data-selected={isDiscoveryActive || undefined}
          onClick={onDiscoveryToggle}
          data-testid="player-discovery-button"
        >
          <BoomBox size={16} />
        </Button>
      </Tooltip>
    )}
  </div>
);
