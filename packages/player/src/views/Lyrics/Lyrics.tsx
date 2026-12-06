import { CSSProperties, FC } from 'react';

import { pickArtwork } from '@nuclearplayer/model';

import { useArtworkColor } from '../../hooks/useArtworkColor';
import { useCurrentQueueItem } from '../../hooks/useCurrentQueueItem';
import { artworkTint } from '../../utils/artworkColor';
import { LyricsForTrack } from './components/LyricsForTrack';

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
        } as CSSProperties)
      }
    >
      <LyricsForTrack key={currentItem?.id} currentItem={currentItem} />
    </div>
  );
};
