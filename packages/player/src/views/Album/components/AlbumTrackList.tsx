import { FC, useMemo } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { TrackTable } from '@nuclearplayer/ui';

import { ConnectedTrackTable } from '../../../components/ConnectedTrackTable';
import { albumToTracks, useAlbumDetails } from '../../../queries/albumDetails';

type AlbumTrackListProps = {
  providerId: string;
  albumId: string;
};

export const AlbumTrackList: FC<AlbumTrackListProps> = ({
  providerId,
  albumId,
}) => {
  const { t } = useTranslation('album');
  const {
    data: album,
    isLoading,
    isError,
  } = useAlbumDetails(providerId, albumId);

  const tracks = useMemo(
    () =>
      (album ? albumToTracks(album) : []).map((track, index) => ({
        ...track,
        trackNumber: track.trackNumber ?? index + 1,
      })),
    [album],
  );

  if (isLoading) {
    return <TrackTable.Skeleton data-testid="album-tracks-skeleton" />;
  }

  if (isError) {
    return (
      <div className="text-accent-red p-4">
        {t('errors.failedToLoadTracks')}
      </div>
    );
  }

  if (!album) {
    return null;
  }

  const albumHasDuration = tracks.some(
    (track) => track.durationMs != undefined,
  );

  return (
    <ConnectedTrackTable
      showSpotifyStreams
      tracks={tracks}
      features={{ filterable: false }}
      display={{
        displayDuration: albumHasDuration,
        displayPosition: true,
        displayThumbnail: false,
      }}
    />
  );
};
