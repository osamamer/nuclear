import {
  ArrowRight,
  CornerDownLeft,
  Disc3,
  History,
  ListMusic,
  Music,
  Play,
  Trash2,
  UserRound,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FC, MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';

import {
  pickArtwork,
  type AlbumRef,
  type ArtistRef,
  type PlaylistIndexEntry,
  type PlaylistRef,
  type Track,
} from '@nuclearplayer/model';
import { cn, formatTimeMillis, Popover } from '@nuclearplayer/ui';

import { MIN_LIVE_QUERY_LENGTH } from './useSearchSuggestions';

const highlightClasses = 'bg-muted border-border';

type SearchBoxPopoverProps = {
  isOpen: boolean;
  query: string;
  recentSearches: string[];
  highlightedIndex: number;
  onHighlight: (index: number) => void;
  onSelect: (query: string) => void;
  onClearHistory: () => void;
  onSeeAll: () => void;
  hasProvider: boolean;
  isLoading: boolean;
  suggestedArtists: ArtistRef[];
  suggestedTracks: Track[];
  suggestedAlbums: AlbumRef[];
  suggestedPlaylists: PlaylistRef[];
  localPlaylists: PlaylistIndexEntry[];
  onOpenArtist: (artist: ArtistRef) => void;
  onOpenAlbum: (album: AlbumRef) => void;
  onOpenLocalPlaylist: (playlist: PlaylistIndexEntry) => void;
  onOpenProviderPlaylist: (playlist: PlaylistRef) => void;
  onPlayTrack: (track: Track) => void;
};

const keepFocus = (event: MouseEvent) => event.preventDefault();

type TopResult =
  { kind: 'artist'; artist: ArtistRef } | { kind: 'track'; track: Track };

const pickTopResult = (
  query: string,
  artists: ArtistRef[],
  tracks: Track[],
): TopResult | null => {
  const lowered = query.trim().toLowerCase();
  const topArtist = artists[0];
  const topTrack = tracks[0];
  if (topArtist && topTrack) {
    const artistName = topArtist.name.toLowerCase();
    const trackTitle = topTrack.title.toLowerCase();
    if (
      artistName === lowered ||
      (artistName.includes(lowered) && !trackTitle.includes(lowered))
    ) {
      return { kind: 'artist', artist: topArtist };
    }
    return { kind: 'track', track: topTrack };
  }
  if (topArtist) {
    return { kind: 'artist', artist: topArtist };
  }
  if (topTrack) {
    return { kind: 'track', track: topTrack };
  }
  return null;
};

const MiniResultsSkeleton: FC = () => (
  <div
    data-testid="search-box-loading"
    className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-[minmax(0,13.5rem)_minmax(0,1fr)]"
  >
    <div className="bg-muted/50 h-44 animate-pulse rounded-xl" />
    <div className="flex flex-col gap-2">
      {[0, 1, 2, 3].map((slot) => (
        <div key={slot} className="bg-muted/50 h-11 animate-pulse rounded-lg" />
      ))}
    </div>
  </div>
);

export const SearchBoxPopover: FC<SearchBoxPopoverProps> = ({
  isOpen,
  query,
  recentSearches,
  highlightedIndex,
  onHighlight,
  onSelect,
  onClearHistory,
  onSeeAll,
  hasProvider,
  isLoading,
  suggestedArtists,
  suggestedTracks,
  suggestedAlbums,
  suggestedPlaylists,
  localPlaylists,
  onOpenArtist,
  onOpenAlbum,
  onOpenLocalPlaylist,
  onOpenProviderPlaylist,
  onPlayTrack,
}) => {
  const { t } = useTranslation('search');
  const clearIndex = recentSearches.length;
  const hasHistory = recentSearches.length > 0;
  const isLiveSearch =
    query.length >= MIN_LIVE_QUERY_LENGTH &&
    (hasProvider || localPlaylists.length > 0);
  const hasAnyResults =
    suggestedArtists.length > 0 ||
    suggestedTracks.length > 0 ||
    suggestedAlbums.length > 0 ||
    suggestedPlaylists.length > 0 ||
    localPlaylists.length > 0;

  const shouldRender = isOpen && (isLiveSearch || hasHistory);

  const topResult = isLiveSearch
    ? pickTopResult(query, suggestedArtists, suggestedTracks)
    : null;

  return (
    <AnimatePresence>
      {shouldRender && (
        <motion.div
          data-testid="search-box-popover"
          initial={{ opacity: 0, y: -8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.98 }}
          transition={{
            type: 'spring',
            stiffness: 420,
            damping: 22,
            mass: 0.8,
          }}
          className={cn(
            'surface-popover border-border absolute top-full z-50 mt-2 overflow-hidden rounded-xl border-(length:--border-width) shadow-2xl backdrop-blur-xl',
            isLiveSearch
              ? 'left-1/2 w-[min(44rem,calc(100vw-2rem))] -translate-x-1/2'
              : 'right-0 left-0',
          )}
        >
          {isLiveSearch ? (
            <div className="flex max-h-[min(74vh,36rem)] flex-col">
              <div className="flex-1 overflow-y-auto">
                {isLoading ? (
                  <MiniResultsSkeleton />
                ) : !hasAnyResults ? (
                  <div className="text-foreground/60 px-4 py-8 text-center text-sm">
                    {t('noResults')}
                  </div>
                ) : (
                  <div className="flex flex-col gap-5 p-4">
                    {(topResult || suggestedTracks.length > 0) && (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,13.5rem)_minmax(0,1fr)]">
                        {topResult && (
                          <div className="flex flex-col gap-2">
                            <span className="text-foreground/55 text-[11px] font-bold tracking-wider uppercase">
                              {t('topResult')}
                            </span>
                            {topResult.kind === 'artist' ? (
                              <button
                                type="button"
                                data-testid="search-box-top-result"
                                onMouseDown={keepFocus}
                                onClick={() => onOpenArtist(topResult.artist)}
                                className="group/top bg-muted/45 hover:bg-muted/80 border-border/60 relative flex h-full cursor-pointer flex-col justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors"
                              >
                                <div className="bg-muted size-18 overflow-hidden rounded-full shadow-md">
                                  {pickArtwork(
                                    topResult.artist.artwork,
                                    'avatar',
                                    160,
                                  )?.url ? (
                                    <img
                                      src={
                                        pickArtwork(
                                          topResult.artist.artwork,
                                          'avatar',
                                          160,
                                        )?.url
                                      }
                                      alt=""
                                      className="size-full object-cover"
                                    />
                                  ) : (
                                    <div className="flex size-full items-center justify-center">
                                      <UserRound
                                        size={28}
                                        className="text-foreground/40"
                                      />
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="text-foreground truncate text-base font-bold">
                                    {topResult.artist.name}
                                  </div>
                                  <span className="bg-background/80 text-foreground/70 mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold">
                                    {t('resultTypes.artist')}
                                  </span>
                                </div>
                              </button>
                            ) : (
                              <button
                                type="button"
                                data-testid="search-box-top-result"
                                onMouseDown={keepFocus}
                                onClick={() => onPlayTrack(topResult.track)}
                                className="group/top bg-muted/45 hover:bg-muted/80 border-border/60 relative flex h-full cursor-pointer flex-col justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors"
                              >
                                <div className="bg-muted size-18 overflow-hidden rounded-lg shadow-md">
                                  {pickArtwork(
                                    topResult.track.artwork ??
                                      topResult.track.album?.artwork,
                                    'cover',
                                    160,
                                  )?.url ? (
                                    <img
                                      src={
                                        pickArtwork(
                                          topResult.track.artwork ??
                                            topResult.track.album?.artwork,
                                          'cover',
                                          160,
                                        )?.url
                                      }
                                      alt=""
                                      className="size-full object-cover"
                                    />
                                  ) : (
                                    <div className="flex size-full items-center justify-center">
                                      <Music
                                        size={28}
                                        className="text-foreground/40"
                                      />
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0 pr-10">
                                  <div className="text-foreground truncate text-base font-bold">
                                    {topResult.track.title}
                                  </div>
                                  <div className="text-foreground/60 mt-0.5 flex items-center gap-1.5 truncate text-xs">
                                    <span className="bg-background/80 text-foreground/75 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold">
                                      {t('resultTypes.track')}
                                    </span>
                                    <span className="truncate">
                                      {topResult.track.artists
                                        .map(({ name }) => name)
                                        .join(', ')}
                                    </span>
                                  </div>
                                </div>
                                <span className="bg-primary text-primary-foreground absolute right-3 bottom-3 flex size-10 translate-y-1 items-center justify-center rounded-full opacity-90 shadow-lg transition-all group-hover/top:translate-y-0 group-hover/top:scale-105 group-hover/top:opacity-100">
                                  <Play
                                    size={16}
                                    fill="currentColor"
                                    className="ml-0.5"
                                  />
                                </span>
                              </button>
                            )}
                          </div>
                        )}
                        {suggestedTracks.length > 0 && (
                          <div className="flex min-w-0 flex-col gap-2">
                            <span className="text-foreground/55 text-[11px] font-bold tracking-wider uppercase">
                              {t('results.tracks')}
                            </span>
                            <div className="flex flex-col gap-1">
                              {suggestedTracks.map((track) => {
                                const artworkUrl = pickArtwork(
                                  track.artwork ?? track.album?.artwork,
                                  'cover',
                                  80,
                                )?.url;
                                return (
                                  <button
                                    key={`track-${track.source.provider}-${track.source.id}`}
                                    type="button"
                                    data-testid="search-box-suggested-track"
                                    onMouseDown={keepFocus}
                                    onClick={() => onPlayTrack(track)}
                                    className="group/track hover:bg-muted/70 flex w-full cursor-pointer items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors"
                                  >
                                    <div className="bg-muted relative size-10 shrink-0 overflow-hidden rounded-md">
                                      {artworkUrl ? (
                                        <img
                                          src={artworkUrl}
                                          alt=""
                                          className="size-full object-cover"
                                        />
                                      ) : (
                                        <div className="flex size-full items-center justify-center">
                                          <Music
                                            size={16}
                                            className="text-foreground/40"
                                          />
                                        </div>
                                      )}
                                      <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 transition-opacity group-hover/track:opacity-100">
                                        <Play size={14} fill="currentColor" />
                                      </span>
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="text-foreground truncate text-sm font-medium">
                                        {track.title}
                                      </div>
                                      <div className="text-foreground/55 truncate text-xs">
                                        {track.artists
                                          .map(({ name }) => name)
                                          .join(', ')}
                                      </div>
                                    </div>
                                    {track.durationMs !== undefined && (
                                      <span className="text-foreground/45 shrink-0 pr-1 font-mono text-xs">
                                        {formatTimeMillis(track.durationMs)}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {suggestedArtists.length > 0 && (
                      <div className="flex flex-col gap-2">
                        <span className="text-foreground/55 text-[11px] font-bold tracking-wider uppercase">
                          {t('results.artists')}
                        </span>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {suggestedArtists.map((artist) => {
                            const avatarUrl = pickArtwork(
                              artist.artwork,
                              'avatar',
                              160,
                            )?.url;
                            return (
                              <button
                                key={`artist-${artist.source.provider}-${artist.source.id}`}
                                type="button"
                                data-testid="search-box-suggested-artist"
                                onMouseDown={keepFocus}
                                onClick={() => onOpenArtist(artist)}
                                className="hover:bg-muted/70 flex cursor-pointer items-center gap-2.5 rounded-lg p-2 text-left transition-colors"
                              >
                                <div className="bg-muted size-10 shrink-0 overflow-hidden rounded-full">
                                  {avatarUrl ? (
                                    <img
                                      src={avatarUrl}
                                      alt=""
                                      className="size-full object-cover"
                                    />
                                  ) : (
                                    <div className="flex size-full items-center justify-center">
                                      <UserRound
                                        size={16}
                                        className="text-foreground/40"
                                      />
                                    </div>
                                  )}
                                </div>
                                <span className="text-foreground min-w-0 truncate text-xs font-semibold">
                                  {artist.name}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {suggestedAlbums.length > 0 && (
                      <div className="flex flex-col gap-2">
                        <span className="text-foreground/55 text-[11px] font-bold tracking-wider uppercase">
                          {t('results.albums')}
                        </span>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {suggestedAlbums.map((album) => {
                            const coverUrl = pickArtwork(
                              album.artwork,
                              'cover',
                              160,
                            )?.url;
                            return (
                              <button
                                key={`album-${album.source.provider}-${album.source.id}`}
                                type="button"
                                data-testid="search-box-suggested-album"
                                onMouseDown={keepFocus}
                                onClick={() => onOpenAlbum(album)}
                                className="hover:bg-muted/70 flex cursor-pointer items-center gap-2.5 rounded-lg p-2 text-left transition-colors"
                              >
                                <div className="bg-muted size-10 shrink-0 overflow-hidden rounded-md">
                                  {coverUrl ? (
                                    <img
                                      src={coverUrl}
                                      alt=""
                                      className="size-full object-cover"
                                    />
                                  ) : (
                                    <div className="flex size-full items-center justify-center">
                                      <Disc3
                                        size={16}
                                        className="text-foreground/40"
                                      />
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-foreground truncate text-xs font-semibold">
                                    {album.title}
                                  </div>
                                  {album.artists &&
                                    album.artists.length > 0 && (
                                      <div className="text-foreground/55 truncate text-[11px]">
                                        {album.artists
                                          .map(({ name }) => name)
                                          .join(', ')}
                                      </div>
                                    )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {(localPlaylists.length > 0 ||
                      suggestedPlaylists.length > 0) && (
                      <div className="flex flex-col gap-2">
                        <span className="text-foreground/55 text-[11px] font-bold tracking-wider uppercase">
                          {t('results.playlists')}
                        </span>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {localPlaylists.map((playlist) => (
                            <button
                              key={`local-playlist-${playlist.id}`}
                              type="button"
                              data-testid="search-box-suggested-playlist"
                              onMouseDown={keepFocus}
                              onClick={() => onOpenLocalPlaylist(playlist)}
                              className="hover:bg-muted/70 flex cursor-pointer items-center gap-2.5 rounded-lg p-2 text-left transition-colors"
                            >
                              <div className="bg-primary/15 text-primary flex size-10 shrink-0 items-center justify-center rounded-md">
                                <ListMusic size={16} />
                              </div>
                              <span className="text-foreground min-w-0 truncate text-xs font-semibold">
                                {playlist.name}
                              </span>
                            </button>
                          ))}
                          {suggestedPlaylists
                            .slice(0, Math.max(0, 4 - localPlaylists.length))
                            .map((playlist) => {
                              const coverUrl = pickArtwork(
                                playlist.artwork,
                                'cover',
                                160,
                              )?.url;
                              return (
                                <button
                                  key={`playlist-${playlist.source.provider}-${playlist.source.id}`}
                                  type="button"
                                  data-testid="search-box-suggested-playlist"
                                  onMouseDown={keepFocus}
                                  onClick={() =>
                                    void onOpenProviderPlaylist(playlist)
                                  }
                                  className="hover:bg-muted/70 flex cursor-pointer items-center gap-2.5 rounded-lg p-2 text-left transition-colors"
                                >
                                  <div className="bg-muted size-10 shrink-0 overflow-hidden rounded-md">
                                    {coverUrl ? (
                                      <img
                                        src={coverUrl}
                                        alt=""
                                        className="size-full object-cover"
                                      />
                                    ) : (
                                      <div className="flex size-full items-center justify-center">
                                        <ListMusic
                                          size={16}
                                          className="text-foreground/40"
                                        />
                                      </div>
                                    )}
                                  </div>
                                  <span className="text-foreground min-w-0 truncate text-xs font-semibold">
                                    {playlist.name}
                                  </span>
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                data-testid="search-box-see-all"
                onMouseDown={keepFocus}
                onClick={onSeeAll}
                className="border-border/70 bg-muted/40 hover:bg-muted/80 text-foreground flex w-full cursor-pointer items-center justify-between gap-2 border-t px-4 py-2.5 text-xs font-semibold transition-colors"
              >
                <span className="truncate">
                  {t('seeAllResults', { query })}
                </span>
                <span className="text-foreground/55 flex shrink-0 items-center gap-1.5">
                  <kbd className="border-border/80 bg-background inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 font-mono text-[10px]">
                    <CornerDownLeft size={10} />
                    Enter
                  </kbd>
                  <ArrowRight size={14} />
                </span>
              </button>
            </div>
          ) : (
            <Popover.Menu>
              <Popover.Section label={t('recentSearches')}>
                {recentSearches.map((recentSearch, index) => (
                  <Popover.Item
                    key={recentSearch}
                    icon={<History size={16} />}
                    highlight="controlled"
                    data-testid="search-box-recent-search"
                    data-highlighted={index === highlightedIndex}
                    className={cn({
                      [highlightClasses]: index === highlightedIndex,
                    })}
                    onMouseEnter={() => onHighlight(index)}
                    onMouseDown={keepFocus}
                    onClick={() => onSelect(recentSearch)}
                  >
                    {recentSearch}
                  </Popover.Item>
                ))}
              </Popover.Section>
              <Popover.Footer>
                <Popover.Item
                  intent="danger"
                  align="center"
                  highlight="controlled"
                  icon={<Trash2 size={16} />}
                  data-testid="search-box-clear-history"
                  data-highlighted={clearIndex === highlightedIndex}
                  className={cn({
                    [highlightClasses]: clearIndex === highlightedIndex,
                  })}
                  onMouseEnter={() => onHighlight(clearIndex)}
                  onMouseDown={keepFocus}
                  onClick={onClearHistory}
                >
                  {t('clearRecentSearches')}
                </Popover.Item>
              </Popover.Footer>
            </Popover.Menu>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
