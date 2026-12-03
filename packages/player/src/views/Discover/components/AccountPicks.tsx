import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, UserRound } from 'lucide-react';
import { FC, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import type { Track } from '@nuclearplayer/model';
import { Button, FilterChips, Skeleton } from '@nuclearplayer/ui';

import type {
  AccountSuggestions,
  SuggestedTrack,
} from '../../../apis/syncServerApi';
import { useSongNavigation } from '../../../hooks/useSongNavigation';
import { bareTrack, keyOfTrack } from '../../../services/discover/trackKeys';
import { accountApi } from '../../../services/sync/accountService';
import {
  artistPreferenceId,
  trackPreferenceId,
  useAccountStore,
} from '../../../stores/accountStore';
import { SectionHeader } from './SectionHeader';
import { TrackDeck } from './TrackDeck';

const STALE_MS = 30 * 60 * 1000;
const VISIBLE_TRACKS = 15;
const MADE_FOR_YOU = 'made-for-you';

const toTrack = (suggestion: SuggestedTrack): Track => ({
  ...bareTrack(
    suggestion.artists[0] ?? '',
    suggestion.title,
    suggestion.artworkUrl,
  ),
  artists: suggestion.artists.map((name) => ({ name, roles: [] })),
  durationMs: suggestion.durationMs ?? undefined,
  album: suggestion.albumTitle
    ? {
        title: suggestion.albumTitle,
        source: { provider: 'discover', id: suggestion.albumTitle },
      }
    : undefined,
});

const useAccountSuggestions = () => {
  const userId = useAccountStore((state) => state.session?.userId);
  const hasSynced = useAccountStore((state) => state.lastSyncedAt !== null);
  const queryClient = useQueryClient();
  const queryKey = ['account', 'suggestions', userId];
  const [isRefreshing, setIsRefreshing] = useState(false);

  const query = useQuery({
    queryKey,
    queryFn: () => accountApi().suggestions(false),
    enabled: Boolean(userId) && hasSynced,
    staleTime: STALE_MS,
    retry: false,
  });

  const refresh = async () => {
    setIsRefreshing(true);
    try {
      queryClient.setQueryData(queryKey, await accountApi().suggestions(true));
    } catch {
      await query.refetch();
    } finally {
      setIsRefreshing(false);
    }
  };

  return { ...query, refresh, isRefreshing };
};

const NewArtists: FC<{ artists: AccountSuggestions['newArtists'] }> = ({
  artists,
}) => {
  const { t } = useTranslation('discovery');
  const { openArtist } = useSongNavigation();
  const preferences = useAccountStore((state) => state.preferences);
  const visible = artists.filter(
    ({ name }) => preferences[artistPreferenceId(name)]?.preference !== 'never',
  );

  if (visible.length === 0) {
    return null;
  }

  return (
    <section data-testid="account-new-artists" className="mb-8 w-full">
      <SectionHeader title={t('account.newArtists')} />
      <div className="flex [scrollbar-width:thin] gap-3 overflow-x-auto pb-2">
        {visible.map(({ name, imageUrl, because }) => (
          <button
            key={name}
            type="button"
            data-testid="account-new-artist"
            onClick={() => void openArtist({ name })}
            className="group flex w-24 shrink-0 cursor-pointer flex-col items-center gap-1.5 text-center"
          >
            <span className="bg-muted flex size-20 items-center justify-center overflow-hidden rounded-full transition-opacity group-hover:opacity-80">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover"
                />
              ) : (
                <UserRound size={28} className="text-foreground/30" />
              )}
            </span>
            <span className="text-foreground w-full truncate text-xs font-semibold">
              {name}
            </span>
            <span className="text-foreground/50 -mt-1 w-full truncate text-[11px]">
              {t('page.becauseShort', {
                artists: because.slice(0, 2).join(' & '),
              })}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
};

export const AccountPicks: FC = () => {
  const { t } = useTranslation('discovery');
  const isSignedIn = useAccountStore((state) => state.session !== null);
  const preferences = useAccountStore((state) => state.preferences);
  const { data, isLoading, isError, refresh, isRefreshing } =
    useAccountSuggestions();
  const [selected, setSelected] = useState(MADE_FOR_YOU);

  if (!isSignedIn) {
    return null;
  }

  const isWanted = ({ artists, title }: SuggestedTrack) =>
    artists.every(
      (artist) =>
        !preferences[trackPreferenceId(artist, title)] &&
        preferences[artistPreferenceId(artist)]?.preference !== 'never',
    );
  const shelves = [
    {
      id: MADE_FOR_YOU,
      label: t('account.madeForYou'),
      tracks: data?.madeForYou ?? [],
    },
    ...(data?.becauseYouListen ?? []).map((shelf) => ({
      id: shelf.artist,
      label: t('account.becauseYouListen', { artist: shelf.artist }),
      tracks: shelf.tracks,
    })),
  ];
  const shelf = shelves.find(({ id }) => id === selected) ?? shelves[0];
  const tracks = shelf.tracks.filter(isWanted).slice(0, VISIBLE_TRACKS);
  const emptyMessage = isError
    ? t('account.unavailable')
    : data && !data.isCatalogAvailable
      ? t('account.catalogUnavailable')
      : t('account.empty');

  return (
    <div data-testid="account-picks" className="w-full">
      {shelves.length > 1 && (
        <FilterChips
          className="mb-3"
          items={shelves.map(({ id, label }) => ({ id, label }))}
          selected={shelf.id}
          onChange={setSelected}
        />
      )}
      <TrackDeck
        data-testid="account-picks-deck"
        title={shelf.label}
        subtitle={t('account.subtitle')}
        entries={tracks.map((suggestion) => {
          const track = toTrack(suggestion);
          return {
            id: keyOfTrack(track),
            track,
            note:
              suggestion.because.length > 0
                ? t('page.because', {
                    artists: suggestion.because.slice(0, 2).join(' & '),
                  })
                : undefined,
          };
        })}
        actions={
          <Button
            size="sm"
            variant="text"
            data-testid="account-picks-refresh"
            disabled={isRefreshing || isLoading}
            onClick={() => void refresh()}
          >
            <RefreshCw
              size={15}
              className={isRefreshing ? 'mr-1.5 animate-spin' : 'mr-1.5'}
            />
            {t('account.refresh')}
          </Button>
        }
      />
      {isLoading && <Skeleton className="-mt-6 mb-8 h-14 rounded-lg" />}
      {!isLoading && tracks.length === 0 && (
        <p className="text-foreground/60 -mt-6 mb-8 text-sm">{emptyMessage}</p>
      )}
      <NewArtists artists={data?.newArtists ?? []} />
    </div>
  );
};
