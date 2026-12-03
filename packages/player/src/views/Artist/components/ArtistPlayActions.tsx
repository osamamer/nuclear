import { FC } from 'react';

import { DetailActions } from '../../../components/DetailActions';
import { useArtistTopTracks } from '../../../queries/artistTopTracks';

type ArtistPlayActionsProps = {
  providerId: string;
  artistId: string;
};

export const ArtistPlayActions: FC<ArtistPlayActionsProps> = ({
  providerId,
  artistId,
}) => {
  const { data: tracks } = useArtistTopTracks(providerId, artistId);

  return <DetailActions tracks={tracks ?? []} />;
};
