import { Disc3, EllipsisVertical, ListEnd, Play } from 'lucide-react';
import { FC, ReactNode } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork, Track } from '@nuclearplayer/model';
import {
  ArtistLinks,
  Button,
  InlineLink,
  openNearestTrackContextMenu,
} from '@nuclearplayer/ui';

import { ConnectedTrackContextMenu } from '../../../components/ConnectedTrackContextMenu';
import { useQueueActions } from '../../../hooks/useQueueActions';
import { useSongNavigation } from '../../../hooks/useSongNavigation';
import { playbackManager } from '../../../services/playback';
import { SectionHeader } from './SectionHeader';

export type DeckEntry = {
  id: string;
  track: Track;
  note?: string;
};

type TrackRowProps = {
  entry: DeckEntry;
  onPlay: () => void;
};

const TrackRow: FC<TrackRowProps> = ({ entry, onPlay }) => {
  const { t } = useTranslation('discovery');
  const { track, note } = entry;
  const { openSong, openArtist } = useSongNavigation();
  const artwork = pickArtwork(track.artwork, 'cover', 96)?.url;

  return (
    <div
      data-testid="discover-track-card"
      onClick={onPlay}
      onContextMenu={openNearestTrackContextMenu}
      className="group hover:bg-foreground/5 flex min-w-0 cursor-pointer items-center gap-3 rounded-lg p-1.5 pr-1 transition-colors"
    >
      <button
        type="button"
        data-testid="discover-track-play"
        aria-label={t('page.playTrack', { title: track.title })}
        onClick={(event) => {
          event.stopPropagation();
          onPlay();
        }}
        className="bg-muted relative size-11 shrink-0 cursor-pointer overflow-hidden rounded-md"
      >
        {artwork ? (
          <img
            src={artwork}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <span className="flex size-full items-center justify-center">
            <Disc3 size={18} className="text-foreground/30" />
          </span>
        )}
        <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
          <Play size={16} fill="currentColor" />
        </span>
      </button>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="text-foreground truncate text-sm font-semibold">
          <InlineLink
            data-testid="discover-track-title"
            onClick={() => openSong(track)}
          >
            {track.title}
          </InlineLink>
        </div>
        <span className="text-foreground/60 block truncate text-xs">
          <ArtistLinks artists={track.artists} onArtistClick={openArtist} />
          {note && (
            <>
              <span className="text-foreground/30"> · </span>
              <span data-testid="discover-track-note">{note}</span>
            </>
          )}
        </span>
      </div>
      <ConnectedTrackContextMenu track={track}>
        <Button
          size="icon-sm"
          variant="text"
          data-testid="discover-track-menu"
          aria-label={t('page.trackOptions')}
          className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
        >
          <EllipsisVertical size={16} />
        </Button>
      </ConnectedTrackContextMenu>
    </div>
  );
};

type TrackDeckProps = {
  title: string;
  subtitle?: ReactNode;
  entries: DeckEntry[];
  actions?: ReactNode;
  'data-testid'?: string;
};

export const TrackDeck: FC<TrackDeckProps> = ({
  title,
  subtitle,
  entries,
  actions,
  'data-testid': dataTestId,
}) => {
  const { t } = useTranslation('discovery');
  const queueActions = useQueueActions();
  const tracks = entries.map((entry) => entry.track);

  return (
    <section data-testid={dataTestId} className="mb-8 w-full">
      <SectionHeader
        title={title}
        subtitle={subtitle}
        actions={
          <>
            {actions}
            <Button
              size="sm"
              variant="text"
              data-testid="deck-queue-all"
              disabled={tracks.length === 0}
              onClick={() => queueActions.addToQueue(tracks)}
            >
              <ListEnd size={15} className="mr-1.5" />
              {t('page.queueAll')}
            </Button>
            <Button
              size="sm"
              data-testid="deck-play-all"
              disabled={tracks.length === 0}
              onClick={() => playbackManager.playTracks(tracks)}
            >
              <Play size={14} className="mr-1.5" />
              {t('page.playAll')}
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2 xl:grid-cols-3">
        {entries.map((entry, index) => (
          <TrackRow
            key={entry.id}
            entry={entry}
            onPlay={() => playbackManager.playTracks(tracks, undefined, index)}
          />
        ))}
      </div>
    </section>
  );
};
