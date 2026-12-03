import { useParams } from '@tanstack/react-router';
import { FC } from 'react';

import { ScrollableArea } from '@nuclearplayer/ui';

import { AlbumHeader } from './components/AlbumHeader';
import { AlbumTrackList } from './components/AlbumTrackList';
import { MoreByArtist } from './components/MoreByArtist';

type AlbumProps = Record<string, never>;

export const Album: FC<AlbumProps> = () => {
  const { providerId, albumId } = useParams({
    from: '/album/$providerId/$albumId',
  });

  return (
    <ScrollableArea
      key={`${providerId}/${albumId}`}
      className="surface-background"
      data-testid="album-view"
    >
      <AlbumHeader providerId={providerId} albumId={albumId} />
      <div className="flex flex-col gap-10 px-6 pt-2 pb-10">
        <AlbumTrackList providerId={providerId} albumId={albumId} />
        <MoreByArtist providerId={providerId} albumId={albumId} />
      </div>
    </ScrollableArea>
  );
};
