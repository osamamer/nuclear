import { useNavigate, useRouterState } from '@tanstack/react-router';
import { KeyboardEvent, RefObject, useEffect, useRef, useState } from 'react';

import type { ArtistRef, Track } from '@nuclearplayer/model';

import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useTrackActions } from '../../hooks/useTrackActions';
import { useRecentSearches } from './useRecentSearches';
import { useSearchPopover } from './useSearchPopover';
import { useSearchQuery } from './useSearchQuery';
import {
  MIN_LIVE_QUERY_LENGTH,
  useSearchSuggestions,
} from './useSearchSuggestions';

const LIVE_SEARCH_DELAY_MS = 450;

export const useSearchBox = () => {
  const { query, setQuery, urlQuery, liveQueryRef } = useSearchQuery();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const isOnSearchPage = pathname === '/search';
  const isTypingRef = useRef(false);
  const previousPathnameRef = useRef(pathname);
  const { playNow } = useTrackActions();
  const addRecentSearch = useRecentSearches((state) => state.addRecentSearch);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [suggestionQuery, setSuggestionQuery] = useState('');

  const openPopover = () => {
    setSuggestionQuery('');
    setIsPopoverOpen(true);
  };
  const closePopover = () => {
    isTypingRef.current = false;
    setIsPopoverOpen(false);
  };

  useEffect(() => {
    if (previousPathnameRef.current !== pathname && pathname !== '/search') {
      isTypingRef.current = false;
    }
    previousPathnameRef.current = pathname;
  }, [pathname]);

  const goToSearch = (searchQuery: string) => {
    isTypingRef.current = false;
    liveQueryRef.current = undefined;
    addRecentSearch(searchQuery);
    navigate({ to: '/search', search: { q: searchQuery } });
    inputRef.current?.blur();
  };

  const liveQuery = useDebouncedValue(query.trim(), LIVE_SEARCH_DELAY_MS);
  useEffect(() => {
    if (
      !isTypingRef.current ||
      liveQuery.length < MIN_LIVE_QUERY_LENGTH ||
      liveQuery === urlQuery
    ) {
      return;
    }
    liveQueryRef.current = liveQuery;
    navigate({
      to: '/search',
      search: { q: liveQuery },
      replace: isOnSearchPage,
    });
  }, [liveQuery, urlQuery, isOnSearchPage, navigate, liveQueryRef]);

  const suggestions = useSearchSuggestions(liveQuery, isPopoverOpen);
  const openArtist = (artist: ArtistRef) => {
    if (suggestions.providerId) {
      navigate({ to: `/artist/${suggestions.providerId}/${artist.source.id}` });
    }
    inputRef.current?.blur();
  };
  const playTrack = (track: Track) => {
    playNow(track);
    inputRef.current?.blur();
  };

  const popover = useSearchPopover({
    isOpen: isPopoverOpen,
    onSelect: goToSearch,
    query: suggestionQuery,
  });

  const updateQuery = (value: string) => {
    isTypingRef.current = true;
    popover.clearHighlight();
    setSuggestionQuery(value);
    setQuery(value);
  };

  const submit = () => {
    const trimmed = query.trim();
    if (trimmed.length > 0) {
      goToSearch(trimmed);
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
    setQuery: updateQuery,
    inputRef: inputRef as RefObject<HTMLInputElement>,
    isPopoverOpen,
    openPopover,
    closePopover,
    handleKeyDown,
    clear,
    popover,
    suggestions: {
      artists: suggestions.artists,
      tracks: suggestions.tracks,
      openArtist,
      playTrack,
    },
  };
};
