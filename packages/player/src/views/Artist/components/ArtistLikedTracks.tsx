import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';

import { ConnectedTrackTable } from '../../../components/ConnectedTrackTable';
import { useArtistBio } from '../hooks/useArtistBio';
import { useArtistCapabilities } from '../hooks/useArtistCapabilities';
import { useArtistLikedTracks } from '../hooks/useArtistLikedTracks';

type ArtistLikedTracksProps = {
  providerId: string;
  artistId: string;
};

export const ArtistLikedTracks: FC<ArtistLikedTracksProps> = ({
  providerId,
  artistId,
}) => {
  const { t } = useTranslation('artist');
  const capabilities = useArtistCapabilities(providerId);
  const { data: bio } = useArtistBio(providerId, artistId);
  const artistName = capabilities.has('artistBio') ? bio?.name : undefined;
  const tracks = useArtistLikedTracks(providerId, artistId, artistName);

  if (tracks.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col" data-testid="artist-liked-tracks">
      <h2 className="mb-3 text-2xl font-bold tracking-tight">
        {t('likedTracks')}
      </h2>
      <ConnectedTrackTable
        tracks={tracks}
        features={{
          header: false,
          filterable: false,
          playAll: true,
          addAllToQueue: true,
        }}
        display={{
          displayThumbnail: true,
          displayDuration: tracks.some((track) => track.durationMs != null),
          displayQueueControls: true,
        }}
      />
    </div>
  );
};
