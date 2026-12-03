import { useLocation } from '@tanstack/react-router';
import { Music } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { EmptyState, ScrollableArea } from '@nuclearplayer/ui';

import { MoreFromArtist } from './components/MoreFromArtist';
import { SongArtistAlbums } from './components/SongArtistAlbums';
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
    <ScrollableArea
      key={`${track.source.provider}/${track.source.id}`}
      className="surface-background"
      data-testid="song-view"
    >
      <SongHeader track={track} />
      <div className="flex flex-col gap-10 px-6 pt-2 pb-10">
        <div className="flex flex-col gap-8 lg:flex-row">
          <div className="min-w-0 flex-1">
            <MoreFromArtist track={track} />
          </div>
          <SongListeningStats track={track} />
        </div>
        <SongArtistAlbums track={track} />
      </div>
    </ScrollableArea>
  );
};
