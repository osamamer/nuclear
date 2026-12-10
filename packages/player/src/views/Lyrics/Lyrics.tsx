import { CSSProperties, FC } from 'react';

import { pickArtwork } from '@nuclearplayer/model';

import { useArtworkColor } from '../../hooks/useArtworkColor';
import { useCurrentQueueItem } from '../../hooks/useCurrentQueueItem';
import { artworkTint } from '../../utils/artworkColor';
import { LyricsForTrack } from './components/LyricsForTrack';

const NEUTRAL_CONTROLS = {
  '--color-muted': 'rgb(0 0 0 / 0.22)',
  '--color-muted-foreground': 'rgb(255 255 255 / 0.78)',
  '--color-border': 'rgb(255 255 255 / 0.14)',
  '--muted': 'rgb(0 0 0 / 0.22)',
  '--muted-gradient': 'none',
  '--muted-foreground': 'rgb(255 255 255 / 0.85)',
  '--popover': 'rgb(15 15 20 / 0.72)',
  '--popover-gradient': 'none',
  '--popover-foreground': 'rgb(255 255 255 / 0.92)',
  '--input': 'rgb(0 0 0 / 0.22)',
  '--input-gradient': 'none',
  '--input-foreground': 'rgb(255 255 255 / 0.9)',
};

export const Lyrics: FC = () => {
  const currentItem = useCurrentQueueItem();
  const coverUrl = pickArtwork(currentItem?.track.artwork, 'cover', 300)?.url;
  const songHue = useArtworkColor(coverUrl);

  return (
    <div
      data-testid="lyrics-view"
      className="flex h-full flex-col transition-[background-image] duration-500"
      style={
        songHue &&
        ({
          backgroundImage: `linear-gradient(to bottom, ${artworkTint(songHue, 45, 0.55)}, ${artworkTint(songHue, 35, 0.3)})`,
          '--color-primary': artworkTint(songHue, 78, 1),
          '--color-primary-foreground': artworkTint(songHue, 15, 1),
          ...NEUTRAL_CONTROLS,
        } as CSSProperties)
      }
    >
      <LyricsForTrack key={currentItem?.id} currentItem={currentItem} />
    </div>
  );
};
