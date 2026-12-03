import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import type { Track } from '@nuclearplayer/model';
import type { MetadataProvider } from '@nuclearplayer/plugin-sdk';

import { ConnectedTrackTable } from '../../../components/ConnectedTrackTable';
import { useProviders } from '../../../hooks/useProviders';
import { artistTopTracksQuery } from '../../../queries/artistTopTracks';
import { findArtistSource } from '../../../services/artistSource';
import { keyOfTrack } from '../../../services/discover/trackKeys';
import { providersHost } from '../../../services/providersHost';
import { useProvidersStore } from '../../../stores/providersStore';

type MoreFromArtistProps = {
  track: Track;
};

export const MoreFromArtist: FC<MoreFromArtistProps> = ({ track }) => {
  const { t } = useTranslation('song');
  const artist = track.artists[0];
  const activeMetadata = useProvidersStore((state) => state.active.metadata);
  const providers = useProviders('metadata');
  const { data: source } = useQuery({
    queryKey: [
      'song',
      'artistSource',
      artist.name,
      artist.source?.provider,
      artist.source?.id,
      activeMetadata,
      providers.length,
    ],
    queryFn: async () => (await findArtistSource(artist)) ?? null,
  });
  const hasTopTracks = Boolean(
    source &&
    providersHost
      .get<MetadataProvider>(source.provider, 'metadata')
      ?.artistMetadataCapabilities?.includes('artistTopTracks'),
  );
  const { data: topTracks } = useQuery({
    ...artistTopTracksQuery(source?.provider ?? '', source?.id ?? ''),
    enabled: hasTopTracks,
  });
  const others = (topTracks ?? []).filter(
    (candidate) => keyOfTrack(candidate) !== keyOfTrack(track),
  );

  if (others.length === 0) {
    return null;
  }

  return (
    <section data-testid="song-more-from-artist" className="flex flex-col">
      <h2 className="mb-2 text-lg font-semibold">
        {t('moreFrom', { artist: artist.name })}
      </h2>
      <ConnectedTrackTable
        showSpotifyStreams
        tracks={others}
        features={{ filterable: false, playAll: true, addAllToQueue: true }}
        display={{ displayDuration: false }}
      />
    </section>
  );
};
