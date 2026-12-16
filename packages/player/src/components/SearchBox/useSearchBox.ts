import { useNavigate } from '@tanstack/react-router';
import { openUrl } from '@tauri-apps/plugin-opener';
import { KeyboardEvent, RefObject, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { useTranslation } from '@nuclearplayer/i18n';
import type {
  AlbumRef,
  ArtistRef,
  PlaylistIndexEntry,
  PlaylistRef,
  Track,
} from '@nuclearplayer/model';

import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useNavigateToPlaylist } from '../../hooks/useNavigateToPlaylist';
import { useTrackActions } from '../../hooks/useTrackActions';
import { PlaylistIndexTree } from '../../stores/PlaylistIndexTree';
import { usePlaylistStore } from '../../stores/playlistStore';
import { reportError } from '../../utils/logging';
import { playlistResultUrl } from '../../views/Search/playlistResultUrl';
import { useRecentSearches } from './useRecentSearches';
import { useSearchPopover } from './useSearchPopover';
import { useSearchQuery } from './useSearchQuery';
import {
  MIN_LIVE_QUERY_LENGTH,
  useSearchSuggestions,
} from './useSearchSuggestions';

const LIVE_SEARCH_DELAY_MS = 250;
const LOCAL_PLAYLIST_LIMIT = 4;

export const useSearchBox = () => {
  const { t } = useTranslation('search');
  const { query, setQuery, liveQueryRef } = useSearchQuery();
  const { playNow } = useTrackActions();
  const addRecentSearch = useRecentSearches((state) => state.addRecentSearch);
  const playlistIndex = usePlaylistStore((state) => state.index);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const navigateToPlaylist = useNavigateToPlaylist();
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [suggestionQuery, setSuggestionQuery] = useState('');

  const openPopover = () => {
    setSuggestionQuery('');
    setIsPopoverOpen(true);
  };
  const closePopover = () => {
    setIsPopoverOpen(false);
  };

  const goToSearch = (searchQuery: string) => {
    liveQueryRef.current = undefined;
    addRecentSearch(searchQuery);
    navigate({ to: '/search', search: { q: searchQuery } });
    inputRef.current?.blur();
  };

  const trimmedQuery = query.trim();
  const isTypingLiveQuery =
    suggestionQuery.trim().length >= MIN_LIVE_QUERY_LENGTH;
  const liveQuery = useDebouncedValue(
    isTypingLiveQuery ? trimmedQuery : '',
    LIVE_SEARCH_DELAY_MS,
  );
  const suggestions = useSearchSuggestions(liveQuery, isPopoverOpen);

  const localPlaylists = useMemo(() => {
    const lowered = trimmedQuery.toLowerCase();
    if (lowered.length < MIN_LIVE_QUERY_LENGTH) {
      return [];
    }
    return new PlaylistIndexTree(playlistIndex)
      .playlists()
      .filter((playlist) => playlist.name.toLowerCase().includes(lowered))
      .slice(0, LOCAL_PLAYLIST_LIMIT);
  }, [playlistIndex, trimmedQuery]);

  const openArtist = (artist: ArtistRef) => {
    if (suggestions.providerId) {
      navigate({ to: `/artist/${suggestions.providerId}/${artist.source.id}` });
    }
    inputRef.current?.blur();
  };

  const openAlbum = (album: AlbumRef) => {
    if (suggestions.providerId) {
      navigate({ to: `/album/${suggestions.providerId}/${album.source.id}` });
    }
    inputRef.current?.blur();
  };

  const openLocalPlaylist = (playlist: PlaylistIndexEntry) => {
    navigate({
      to: '/playlists/$playlistId',
      params: { playlistId: playlist.id },
    });
    inputRef.current?.blur();
  };

  const openProviderPlaylist = async (playlist: PlaylistRef) => {
    inputRef.current?.blur();
    const url = playlistResultUrl(playlist.source);
    if (!url) {
      toast.error(t('playlistUnavailable'));
      return;
    }
    try {
      if (!navigateToPlaylist(url)) {
        await openUrl(url);
      }
    } catch (error) {
      reportError('playlists', {
        userMessage: t('playlistUnavailable'),
        error,
      });
    }
  };

  const playTrack = (track: Track) => {
    playNow(track);
    inputRef.current?.blur();
  };

  const popover = useSearchPopover({
    isOpen:
      isPopoverOpen &&
      !(
        isTypingLiveQuery &&
        (suggestions.hasProvider || localPlaylists.length > 0)
      ),
    onSelect: goToSearch,
    query: suggestionQuery,
  });

  const updateQuery = (value: string) => {
    popover.clearHighlight();
    setSuggestionQuery(value);
    setQuery(value);
  };

  const submit = () => {
    if (trimmedQuery.length > 0) {
      goToSearch(trimmedQuery);
    }
  };

  const clear = () => {
    updateQuery('');
    inputRef.current?.focus();
    closePopover();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (popover.handleKeyDown(event)) {
      return;
    }

    if (event.key === 'Enter') {
      submit();
      return;
    }

    if (event.key === 'Escape') {
      if (query.length > 0) {
        updateQuery('');
        return;
      }

      inputRef.current?.blur();
    }
  };

  return {
    query,
    trimmedQuery: isTypingLiveQuery ? trimmedQuery : '',
    setQuery: updateQuery,
    inputRef: inputRef as RefObject<HTMLInputElement>,
    isPopoverOpen,
    openPopover,
    closePopover,
    handleKeyDown,
    clear,
    submit,
    popover,
    suggestions: {
      hasProvider: suggestions.hasProvider,
      isLoading: suggestions.isLoading,
      artists: suggestions.artists,
      tracks: suggestions.tracks,
      albums: suggestions.albums,
      playlists: suggestions.playlists,
      localPlaylists,
      openArtist,
      openAlbum,
      openLocalPlaylist,
      openProviderPlaylist,
      playTrack,
    },
  };
};
