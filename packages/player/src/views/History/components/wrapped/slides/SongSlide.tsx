import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import type { Track } from '@nuclearplayer/model';
import { ArtistLinks, InlineLink } from '@nuclearplayer/ui';

import { useQueueActions } from '../../../../../hooks/useQueueActions';
import { useSongNavigation } from '../../../../../hooks/useSongNavigation';
import { formatListeningDuration } from '../../../utils/format';
import { topTrackToTrack } from '../../../utils/topTrackToTrack';
import { HeroRow } from './HeroRow';
import { RankedList } from './RankedList';
import { SlideFrame } from './SlideFrame';
import type { WrappedSlideProps } from './types';

const SHOWN_SONGS = 5;

export const SongSlide: FC<WrappedSlideProps> = ({ data }) => {
  const { t } = useTranslation('history');
  const { openSong, openArtist } = useSongNavigation();
  const { playNow } = useQueueActions();
  const [top, ...rest] = data.tracks.slice(0, SHOWN_SONGS);
  const topTrack = topTrackToTrack(top);
  const songLink = (track: Track) => (
    <InlineLink onClick={() => openSong(track)}>{track.title}</InlineLink>
  );
  const artistLinks = (track: Track) => (
    <ArtistLinks artists={track.artists} onArtistClick={openArtist} />
  );

  return (
    <SlideFrame title={t('wrapped.song.title')} artworkUrl={top.artworkUrl}>
      <div className="cursor-pointer" onClick={() => playNow(topTrack)}>
        <HeroRow
          artworkUrl={top.artworkUrl}
          name={songLink(topTrack)}
          detail={artistLinks(topTrack)}
          stats={`${formatListeningDuration(top.msPlayed)} · ${t('wrapped.plays', { count: top.plays })}`}
        />
      </div>
      <RankedList
        firstRank={2}
        items={rest.map((entry) => {
          const track = topTrackToTrack(entry);
          return {
            id: track.source.id,
            name: (
              <>
                {songLink(track)}
                <span className="font-normal opacity-70">
                  {' · '}
                  {artistLinks(track)}
                </span>
              </>
            ),
            value: t('wrapped.plays', { count: entry.plays }),
            onClick: () => playNow(track),
          };
        })}
      />
    </SlideFrame>
  );
};
