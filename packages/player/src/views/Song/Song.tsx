import { useLocation } from '@tanstack/react-router';
import { Music } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { EmptyState, ScrollableArea } from '@nuclearplayer/ui';

import { MoreFromArtist } from './components/MoreFromArtist';
import { SongHeader } from './components/SongHeader';
import { SongListeningStats } from './components/SongListeningStats';

export const Song: FC = () => {
  const { t } = useTranslation('song');
  const track = useLocation({ select: (location) => location.state.song });

  if (!track) {
    return (
      <EmptyState
        icon={<Music size={48} />}
        title={t('unavailable')}
        description={t('unavailableDescription')}
        className="h-full"
      />
    );
  }

  return (
    <ScrollableArea className="surface-background" data-testid="song-view">
      <div className="flex flex-col gap-6 p-6">
        <SongHeader track={track} />
        <SongListeningStats track={track} />
        {track.artists.length > 0 && <MoreFromArtist track={track} />}
      </div>
    </ScrollableArea>
  );
};
