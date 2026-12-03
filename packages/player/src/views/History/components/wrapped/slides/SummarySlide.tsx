import { ListPlus, Play } from 'lucide-react';
import { FC, useState } from 'react';
import { toast } from 'sonner';

import { useTranslation } from '@nuclearplayer/i18n';
import { Button, InlineLink } from '@nuclearplayer/ui';

import { useSongNavigation } from '../../../../../hooks/useSongNavigation';
import { playbackManager } from '../../../../../services/playback';
import { usePlaylistStore } from '../../../../../stores/playlistStore';
import { reportError } from '../../../../../utils/logging';
import { formatListeningDuration } from '../../../utils/format';
import { topTrackToTrack } from '../../../utils/topTrackToTrack';
import { RankedList } from './RankedList';
import { SlideFrame } from './SlideFrame';
import type { WrappedSlideProps } from './types';

const SHOWN_SONGS = 5;

export const SummarySlide: FC<WrappedSlideProps> = ({ data, periodLabel }) => {
  const { t } = useTranslation('history');
  const { openSong, openArtist } = useSongNavigation();
  const [isSaving, setIsSaving] = useState(false);
  const tracks = data.tracks.map(topTrackToTrack);

  const savePlaylist = async () => {
    setIsSaving(true);
    try {
      const { createPlaylist, addTracks } = usePlaylistStore.getState();
      const playlistId = await createPlaylist(
        t('wrapped.summary.playlistName', { period: periodLabel }),
      );
      await addTracks(playlistId, tracks);
      toast.success(t('wrapped.summary.saved'));
    } catch (error) {
      reportError('playlists', {
        userMessage: t('wrapped.summary.saveFailed'),
        error,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SlideFrame
      title={`${t('wrapped.summary.title')} · ${periodLabel}`}
      artworkUrl={data.artists[0]?.artworkUrl}
    >
      <div className="font-heading text-5xl font-extrabold tracking-tight">
        {formatListeningDuration(data.summary.msPlayed)}
      </div>
      <div className="grid flex-1 gap-6 sm:grid-cols-2">
        <div className="min-w-0">
          <h3 className="mb-1 font-bold">{t('wrapped.summary.topArtists')}</h3>
          <RankedList
            items={data.artists.map((artist) => ({
              id: artist.name,
              name: (
                <InlineLink onClick={() => openArtist(artist)}>
                  {artist.name}
                </InlineLink>
              ),
            }))}
          />
        </div>
        <div className="min-w-0">
          <h3 className="mb-1 font-bold">{t('wrapped.summary.topSongs')}</h3>
          <RankedList
            items={tracks.slice(0, SHOWN_SONGS).map((track, index) => ({
              id: track.source.id,
              name: (
                <InlineLink onClick={() => openSong(track)}>
                  {track.title}
                </InlineLink>
              ),
              onClick: () =>
                playbackManager.playTracks(tracks, undefined, index),
            }))}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => playbackManager.playTracks(tracks)}>
          <Play size={16} className="mr-2" />
          {t('wrapped.summary.play')}
        </Button>
        <Button disabled={isSaving} onClick={savePlaylist}>
          <ListPlus size={16} className="mr-2" />
          {t('wrapped.summary.save')}
        </Button>
      </div>
    </SlideFrame>
  );
};
