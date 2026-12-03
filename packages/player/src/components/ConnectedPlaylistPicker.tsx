import { Heart, Plus } from 'lucide-react';
import { FC, FormEvent, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { useTranslation } from '@nuclearplayer/i18n';
import type { Track } from '@nuclearplayer/model';
import {
  Button,
  Checkbox,
  Dialog,
  Input,
  Loader,
  ScrollableArea,
} from '@nuclearplayer/ui';

import {
  findPlaylistsWithTrack,
  setTrackInPlaylist,
} from '../services/playlistMembership';
import { useFavoritesStore } from '../stores/favoritesStore';
import { PlaylistIndexTree } from '../stores/PlaylistIndexTree';
import { usePlaylistPickerStore } from '../stores/playlistPickerStore';
import { usePlaylistPreferencesStore } from '../stores/playlistPreferencesStore';
import { usePlaylistStore } from '../stores/playlistStore';
import { reportError } from '../utils/logging';

const useEditablePlaylists = () => {
  const index = usePlaylistStore((state) => state.index);
  const lastPlayed = usePlaylistPreferencesStore(
    (state) => state.lastPlayedByPlaylist,
  );
  return useMemo(
    () =>
      new PlaylistIndexTree(index)
        .playlists()
        .filter((playlist) => !playlist.isReadOnly)
        .sort(
          (left, right) =>
            (lastPlayed[right.id] ?? 0) - (lastPlayed[left.id] ?? 0),
        ),
    [index, lastPlayed],
  );
};

type NewPlaylistFormProps = {
  initialName: string;
  onCreate: (name: string) => Promise<void>;
  onCancel: () => void;
};

const NewPlaylistForm: FC<NewPlaylistFormProps> = ({
  initialName,
  onCreate,
  onCancel,
}) => {
  const { t } = useTranslation('playlists');
  const [name, setName] = useState(initialName);
  const [isCreating, setIsCreating] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setIsCreating(true);
    await onCreate(name.trim());
    setIsCreating(false);
  };

  return (
    <form className="flex items-center gap-2" onSubmit={submit}>
      <Input
        autoFocus
        aria-label={t('name')}
        placeholder={t('namePlaceholder')}
        value={name}
        onChange={(event) => setName(event.target.value)}
        data-testid="playlist-picker-new-name"
      />
      <Button variant="text" onClick={onCancel}>
        {t('common:actions.cancel')}
      </Button>
      <Button
        type="submit"
        disabled={!name.trim() || isCreating}
        data-testid="playlist-picker-create"
      >
        {t('picker.create')}
      </Button>
    </form>
  );
};

type PlaylistPickerBodyProps = {
  track: Track;
  onClose: () => void;
};

const PlaylistPickerBody: FC<PlaylistPickerBodyProps> = ({
  track,
  onClose,
}) => {
  const { t } = useTranslation('playlists');
  const playlists = useEditablePlaylists();
  const [savedIn, setSavedIn] = useState<string[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [created, setCreated] = useState<string[]>([]);
  const [searchText, setSearchText] = useState('');
  const [isNaming, setIsNaming] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLiked, setIsLiked] = useState(() =>
    useFavoritesStore.getState().isTrackFavorite(track.source),
  );

  useEffect(() => {
    let isCurrent = true;
    const loadSavedIn = async () => {
      const playlistIds = new PlaylistIndexTree(
        usePlaylistStore.getState().index,
      )
        .playlists()
        .map((playlist) => playlist.id);
      const found = await findPlaylistsWithTrack(playlistIds, track);
      if (isCurrent) {
        setSavedIn(found);
        setSelected(found);
      }
    };
    void loadSavedIn().catch((error: unknown) => {
      void reportError('playlists', { userMessage: t('picker.error'), error });
      onClose();
    });
    return () => {
      isCurrent = false;
    };
  }, [track, onClose, t]);

  const query = searchText.trim().toLowerCase();
  const visiblePlaylists = useMemo(() => {
    const pinned = new Set([...created, ...(savedIn ?? [])]);
    const matching = playlists.filter((playlist) =>
      playlist.name.toLowerCase().includes(query),
    );
    return [
      ...matching.filter((playlist) => pinned.has(playlist.id)),
      ...matching.filter((playlist) => !pinned.has(playlist.id)),
    ];
  }, [playlists, savedIn, created, query]);

  const toggle = (playlistId: string, isSelected: boolean) =>
    setSelected((current) =>
      isSelected
        ? [...current, playlistId]
        : current.filter((id) => id !== playlistId),
    );

  const createPlaylist = async (name: string) => {
    try {
      const playlistId = await usePlaylistStore.getState().createPlaylist(name);
      setCreated((current) => [...current, playlistId]);
      toggle(playlistId, true);
      setSearchText('');
      setIsNaming(false);
    } catch (error) {
      void reportError('playlists', { userMessage: t('picker.error'), error });
    }
  };

  const saveLiked = async () => {
    const favorites = useFavoritesStore.getState();
    const wasLiked = favorites.isTrackFavorite(track.source);
    if (isLiked && !wasLiked) {
      await favorites.addTrack(track);
    }
    if (!isLiked && wasLiked) {
      await favorites.removeTrack(track.source);
    }
  };

  const save = async () => {
    const before = savedIn ?? [];
    const added = selected.filter((id) => !before.includes(id));
    const removed = before.filter((id) => !selected.includes(id));
    setIsSaving(true);
    try {
      await saveLiked();
      for (const playlistId of added) {
        await setTrackInPlaylist(playlistId, track, true);
      }
      for (const playlistId of removed) {
        await setTrackInPlaylist(playlistId, track, false);
      }
    } catch (error) {
      void reportError('playlists', { userMessage: t('picker.error'), error });
      setIsSaving(false);
      return;
    }
    const summary = [
      added.length > 0 && t('picker.added', { count: added.length }),
      removed.length > 0 && t('picker.removed', { count: removed.length }),
    ].filter(Boolean);
    if (summary.length > 0) {
      toast.success(summary.join(' · '));
    }
    onClose();
  };

  return (
    <div data-testid="playlist-picker" className="flex flex-col gap-4">
      <div>
        <Dialog.Title>{t('addToPlaylist')}</Dialog.Title>
        <p className="text-foreground/60 mt-1 truncate text-sm">
          {track.title} ·{' '}
          {track.artists.map((artist) => artist.name).join(', ')}
        </p>
      </div>
      <Input
        autoFocus
        aria-label={t('picker.search')}
        placeholder={t('picker.search')}
        value={searchText}
        onChange={(event) => setSearchText(event.target.value)}
        data-testid="playlist-picker-search"
      />
      {isNaming ? (
        <NewPlaylistForm
          initialName={searchText.trim()}
          onCreate={createPlaylist}
          onCancel={() => setIsNaming(false)}
        />
      ) : (
        <Button
          variant="text"
          className="justify-start gap-3"
          onClick={() => setIsNaming(true)}
          data-testid="playlist-picker-new"
        >
          <Plus size={16} />
          {t('picker.newPlaylist')}
        </Button>
      )}
      <Checkbox
        checked={isLiked}
        onChange={setIsLiked}
        disabled={isSaving}
        aria-label={t('picker.likedSongs')}
        data-testid="playlist-picker-liked"
        className="hover:bg-foreground/10 border-border w-full shrink-0 rounded-md border-(length:--border-width) px-3 py-2"
      >
        <span className="surface-primary flex size-8 shrink-0 items-center justify-center rounded-md">
          <Heart size={16} fill="currentColor" />
        </span>
        <span className="min-w-0 flex-1 text-sm font-semibold">
          {t('picker.likedSongs')}
        </span>
      </Checkbox>
      <ScrollableArea className="h-72">
        {savedIn === null && (
          <div className="m-auto">
            <Loader />
          </div>
        )}
        {savedIn !== null && visiblePlaylists.length === 0 && (
          <p
            className="text-foreground/60 m-auto text-sm"
            data-testid="playlist-picker-empty"
          >
            {query ? t('filterNoResults') : t('picker.empty')}
          </p>
        )}
        {savedIn !== null &&
          visiblePlaylists.map((playlist) => (
            <Checkbox
              key={playlist.id}
              checked={selected.includes(playlist.id)}
              onChange={(isSelected) => toggle(playlist.id, isSelected)}
              disabled={isSaving}
              aria-label={playlist.name}
              className="hover:bg-foreground/10 w-full shrink-0 px-3 py-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">
                  {playlist.name}
                </span>
                <span className="text-foreground/60 block text-xs">
                  {t('picker.songCount', { count: playlist.itemCount })}
                </span>
              </span>
            </Checkbox>
          ))}
      </ScrollableArea>
      <Dialog.Actions>
        <Button variant="text" onClick={onClose}>
          {t('common:actions.cancel')}
        </Button>
        <Button
          onClick={save}
          disabled={savedIn === null || isSaving}
          data-testid="playlist-picker-done"
        >
          {t('picker.done')}
        </Button>
      </Dialog.Actions>
    </div>
  );
};

export const ConnectedPlaylistPicker: FC = () => {
  const track = usePlaylistPickerStore((state) => state.track);
  const close = usePlaylistPickerStore((state) => state.close);

  return (
    <Dialog.Root isOpen={track !== null} onClose={close}>
      {track && <PlaylistPickerBody track={track} onClose={close} />}
    </Dialog.Root>
  );
};
