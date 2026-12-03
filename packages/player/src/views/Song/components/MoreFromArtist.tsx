import { useQuery } from '@tanstack/react-query';
import { FC, useMemo, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import type { Track } from '@nuclearplayer/model';

import { ConnectedTrackTable } from '../../../components/ConnectedTrackTable';
import { artistTopTracksQuery } from '../../../queries/artistTopTracks';
import { keyOfTrack } from '../../../services/discover/trackKeys';
import { useSongArtistSource } from '../hooks/useSongArtistSource';

const COLLAPSED_COUNT = 5;

type MoreFromArtistProps = {
  track: Track;
};

export const MoreFromArtist: FC<MoreFromArtistProps> = ({ track }) => {
  const { t } = useTranslation('song');
  const { t: tArtist } = useTranslation('artist');
  const [isExpanded, setIsExpanded] = useState(false);
  const { artist, source, supports } = useSongArtistSource(track);
  const { data: topTracks } = useQuery({
    ...artistTopTracksQuery(source?.provider ?? '', source?.id ?? ''),
    enabled: supports('artistTopTracks'),
  });
  const others = useMemo(
    () =>
      (topTracks ?? []).filter(
        (candidate) => keyOfTrack(candidate) !== keyOfTrack(track),
      ),
    [topTracks, track],
  );
  const visibleTracks = useMemo(
    () =>
      others
        .slice(0, isExpanded ? undefined : COLLAPSED_COUNT)
        .map((other, index) => ({ ...other, trackNumber: index + 1 })),
    [others, isExpanded],
  );

  if (!artist || others.length === 0) {
    return null;
  }

  return (
    <section data-testid="song-more-from-artist" className="flex flex-col">
      <h2 className="mb-3 text-2xl font-bold tracking-tight">
        {t('popularBy', { artist: artist.name })}
      </h2>
      <ConnectedTrackTable
        showSpotifyStreams
        tracks={visibleTracks}
        features={{ header: false, filterable: false }}
        display={{ displayDuration: false, displayPosition: true }}
      />
      {others.length > COLLAPSED_COUNT && (
        <button
          type="button"
          aria-expanded={isExpanded}
          className="text-foreground/70 hover:text-foreground mt-3 cursor-pointer self-start px-2 text-sm font-semibold transition-colors"
          onClick={() => setIsExpanded((expanded) => !expanded)}
        >
          {tArtist(isExpanded ? 'fewerTracks' : 'moreTracks')}
        </button>
      )}
    </section>
  );
};
