import type { ArtistRef, Track } from '@nuclearplayer/model';

import { trackRefToTrack } from '../../utils/trackRefToTrack';
import { metadataHost } from '../metadataHost';

export type RabbitHoleStep = {
  topTracks: Track[];
  related: ArtistRef[];
};

const TOP_TRACK_LIMIT = 5;
const RELATED_LIMIT = 12;

export const exploreArtist = async (
  artist: ArtistRef,
  providerId: string,
): Promise<RabbitHoleStep> => {
  const [topTracks, related] = await Promise.all([
    metadataHost
      .fetchArtistTopTracks(artist.source.id, providerId)
      .catch(() => []),
    metadataHost
      .fetchArtistRelatedArtists(artist.source.id, providerId)
      .catch(() => []),
  ]);
  return {
    topTracks: topTracks.slice(0, TOP_TRACK_LIMIT).map(trackRefToTrack),
    related: related.slice(0, RELATED_LIMIT),
  };
};
