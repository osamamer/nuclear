import { FC, useMemo, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { TrackTable } from '@nuclearplayer/ui';

import { ConnectedTrackTable } from '../../../components/ConnectedTrackTable';
import { useArtistTopTracks } from '../../../queries/artistTopTracks';

const COLLAPSED_COUNT = 5;

type ArtistPopularTracksProps = {
  providerId: string;
  artistId: string;
};

export const ArtistPopularTracks: FC<ArtistPopularTracksProps> = ({
  providerId,
  artistId,
}) => {
  const { t } = useTranslation('artist');
  const [isExpanded, setIsExpanded] = useState(false);
  const {
    data: tracks,
    isLoading,
    isError,
  } = useArtistTopTracks(providerId, artistId);
  const visibleTracks = useMemo(
    () =>
      (tracks ?? [])
        .slice(0, isExpanded ? undefined : COLLAPSED_COUNT)
        .map((track, index) => ({ ...track, trackNumber: index + 1 })),
    [tracks, isExpanded],
  );

  if (isLoading) {
    return (
      <div className="flex flex-col">
        <h2 className="mb-3 text-2xl font-bold tracking-tight">
          {t('popularTracks')}
        </h2>
        <TrackTable.Skeleton
          display={{ displayDuration: false }}
          data-testid="popular-tracks-skeleton"
        />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="text-accent-red p-4">
        {t('errors.failedToLoadPopularTracks')}
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <h2 className="mb-3 text-2xl font-bold tracking-tight">
        {t('popularTracks')}
      </h2>
      <ConnectedTrackTable
        showSpotifyStreams
        tracks={visibleTracks}
        features={{ header: false, filterable: false }}
        display={{ displayDuration: false, displayPosition: true }}
      />
      {tracks && tracks.length > COLLAPSED_COUNT && (
        <button
          type="button"
          data-testid="toggle-popular-tracks"
          aria-expanded={isExpanded}
          className="text-foreground/70 hover:text-foreground mt-3 cursor-pointer self-start px-2 text-sm font-semibold transition-colors"
          onClick={() => setIsExpanded((expanded) => !expanded)}
        >
          {t(isExpanded ? 'fewerTracks' : 'moreTracks')}
        </button>
      )}
    </div>
  );
};
