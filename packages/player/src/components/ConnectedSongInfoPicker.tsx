import { useQuery } from '@tanstack/react-query';
import { Check, Disc3, Search } from 'lucide-react';
import { FC, useState } from 'react';
import { toast } from 'sonner';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork, Track } from '@nuclearplayer/model';
import {
  Button,
  cn,
  Dialog,
  formatTimeMillis,
  Input,
  Loader,
} from '@nuclearplayer/ui';

import { applySongInfo, searchSongInfo } from '../services/songInfo/songInfo';
import { useSongInfoPickerStore } from '../stores/songInfoPickerStore';
import { errorMessage } from '../utils/errorMessage';

const artistsOf = (track: Track) =>
  track.artists.map((artist) => artist.name).join(', ');

const resultKey = (track: Track) =>
  `${track.source.provider}:${track.source.id}`;

type ResultListProps = {
  query: string;
  original: Track;
  selected: Track | null;
  onSelect: (track: Track) => void;
};

const ResultList: FC<ResultListProps> = ({
  query,
  original,
  selected,
  onSelect,
}) => {
  const { t } = useTranslation('track');
  const { data, isLoading, isError } = useQuery({
    queryKey: ['song-info-search', query],
    queryFn: () => searchSongInfo(query),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

  if (isLoading) {
    return (
      <div
        data-testid="song-info-loading"
        className="flex justify-center py-10"
      >
        <Loader />
      </div>
    );
  }

  if (isError) {
    return (
      <p className="text-foreground/60 py-10 text-center text-sm">
        {t('songInfo.error')}
      </p>
    );
  }

  if (!data?.length) {
    return (
      <p
        data-testid="song-info-empty"
        className="text-foreground/60 py-10 text-center text-sm"
      >
        {t('songInfo.empty')}
      </p>
    );
  }

  const originalArtists = artistsOf(original).toLowerCase();

  return (
    <ul
      data-testid="song-info-results"
      className="flex max-h-[26rem] flex-col gap-2 overflow-y-auto pr-1"
    >
      {data.map((result) => {
        const key = resultKey(result);
        const isSelected = selected !== null && resultKey(selected) === key;
        const thumbnail = pickArtwork(result.artwork, 'thumbnail', 64)?.url;
        const artists = artistsOf(result);
        const isOtherArtist = artists.toLowerCase() !== originalArtists;
        return (
          <li key={key}>
            <button
              type="button"
              data-testid="song-info-result"
              onClick={() => onSelect(result)}
              className={cn(
                'border-border hover:bg-foreground/5 flex w-full cursor-pointer items-center gap-3 rounded-md border-(length:--border-width) p-2 text-left transition-colors',
                isSelected && 'border-primary bg-primary/10',
              )}
            >
              <span className="bg-foreground/10 flex size-12 shrink-0 items-center justify-center overflow-hidden rounded">
                {thumbnail ? (
                  <img
                    src={thumbnail}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : (
                  <Disc3 size={20} className="text-foreground/50" />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{result.title}</span>
                <span className="text-foreground/60 truncate text-sm">
                  {[
                    artists,
                    result.album?.title,
                    result.durationMs
                      ? formatTimeMillis(result.durationMs)
                      : undefined,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              {isOtherArtist && (
                <span className="text-accent-orange shrink-0 text-xs font-semibold">
                  {t('songInfo.otherArtist')}
                </span>
              )}
              {isSelected && (
                <Check size={18} className="text-primary shrink-0" />
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
};

const SongInfoPickerBody: FC<{
  track: Track;
  playlistId?: string;
  onClose: () => void;
}> = ({ track, playlistId, onClose }) => {
  const { t } = useTranslation('track');
  const [draft, setDraft] = useState(track.title);
  const [query, setQuery] = useState(track.title);
  const [selected, setSelected] = useState<Track | null>(null);
  const [saving, setSaving] = useState(false);

  const confirm = async () => {
    if (!selected) {
      return;
    }
    setSaving(true);
    try {
      const corrected = await applySongInfo(track, selected, playlistId);
      toast.success(
        t('songInfo.saved', {
          title: corrected.title,
          artist: artistsOf(corrected),
        }),
      );
      onClose();
    } catch (error) {
      toast.error(t('songInfo.saveFailed'), {
        description: errorMessage(error),
      });
      setSaving(false);
    }
  };

  return (
    <div data-testid="song-info-picker" className="flex flex-col gap-4">
      <div>
        <Dialog.Title>{t('songInfo.title')}</Dialog.Title>
        <p className="text-foreground/60 mt-1 truncate text-sm">
          {track.title} · {artistsOf(track)}
        </p>
        <p className="text-foreground/45 mt-1 text-xs">{t('songInfo.hint')}</p>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setSelected(null);
          setQuery(draft);
        }}
      >
        <Input
          data-testid="song-info-query"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t('songInfo.placeholder')}
          aria-label={t('songInfo.placeholder')}
        />
        <Button type="submit" data-testid="song-info-search">
          <Search size={16} />
          {t('songInfo.search')}
        </Button>
      </form>
      <ResultList
        query={query}
        original={track}
        selected={selected}
        onSelect={setSelected}
      />
      <Dialog.Actions>
        <Button variant="text" onClick={onClose}>
          {t('songInfo.cancel')}
        </Button>
        <Button
          data-testid="song-info-apply"
          disabled={!selected || saving}
          onClick={confirm}
        >
          {t('songInfo.apply')}
        </Button>
      </Dialog.Actions>
    </div>
  );
};

export const ConnectedSongInfoPicker: FC = () => {
  const track = useSongInfoPickerStore((state) => state.track);
  const playlistId = useSongInfoPickerStore((state) => state.playlistId);
  const close = useSongInfoPickerStore((state) => state.close);

  return (
    <Dialog.Root isOpen={track !== null} onClose={close} className="max-w-xl">
      {track && (
        <SongInfoPickerBody
          track={track}
          playlistId={playlistId}
          onClose={close}
        />
      )}
    </Dialog.Root>
  );
};
