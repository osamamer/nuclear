import { useNavigate } from '@tanstack/react-router';
import {
  ChevronRight,
  ExternalLink,
  ListPlus,
  Play,
  RotateCcw,
  Search,
  UserRound,
} from 'lucide-react';
import { FC, FormEvent, useState } from 'react';
import { toast } from 'sonner';

import { useTranslation } from '@nuclearplayer/i18n';
import { ArtistRef, pickArtwork } from '@nuclearplayer/model';
import { Button, cn, Skeleton } from '@nuclearplayer/ui';

import { useProviders } from '../../../hooks/useProviders';
import {
  activeMetadataProvider,
  supportsRelatedDiscovery,
} from '../../../services/discover/discoverEngine';
import type { TasteProfile } from '../../../services/discover/tasteProfile';
import { normalizeName } from '../../../services/discover/trackKeys';
import { playbackManager } from '../../../services/playback';
import { useDiscoverStore } from '../../../stores/discoverStore';
import { usePlaylistStore } from '../../../stores/playlistStore';
import { useProvidersStore } from '../../../stores/providersStore';
import {
  useRabbitHoleStep,
  useResolveArtist,
  useTrailTracks,
} from '../hooks/useDiscover';
import { SectionHeader } from './SectionHeader';
import { TrackDeck } from './TrackDeck';

const STARTER_COUNT = 10;

const useRelatedProviderId = () => {
  useProviders('metadata');
  useProvidersStore((state) => state.active.metadata);
  const provider = activeMetadataProvider();
  return supportsRelatedDiscovery(provider) ? provider?.id : undefined;
};

const ArtistAvatar: FC<{ artist: ArtistRef }> = ({ artist }) => {
  const image = pickArtwork(artist.artwork, 'avatar', 64)?.url;
  return (
    <span className="bg-muted flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full">
      {image ? (
        <img
          src={image}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <UserRound size={13} className="text-foreground/40" />
      )}
    </span>
  );
};

type StartersProps = {
  providerId: string;
  profile: TasteProfile | undefined;
  discovered: ArtistRef[];
};

const Starters: FC<StartersProps> = ({ providerId, profile, discovered }) => {
  const { t } = useTranslation('discovery');
  const startTrail = useDiscoverStore((state) => state.startTrail);
  const resolver = useResolveArtist(providerId);
  const [query, setQuery] = useState('');
  const [notFound, setNotFound] = useState<string | null>(null);

  const startFromName = async (name: string) => {
    setNotFound(null);
    const artist = await resolver.mutateAsync(name);
    if (artist) {
      startTrail(artist);
    } else {
      setNotFound(name);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (query.trim()) {
      startFromName(query.trim());
    }
  };

  const tasteNames = (profile?.artists ?? [])
    .slice(0, STARTER_COUNT / 2)
    .map((artist) => artist.name);
  const discoveredStarters = discovered.slice(0, STARTER_COUNT / 2);

  return (
    <div className="flex flex-col gap-3">
      {(tasteNames.length > 0 || discoveredStarters.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-foreground/55 mr-1 text-sm">
            {t('dig.startFrom')}
          </span>
          {tasteNames.map((name) => (
            <button
              key={`taste-${name}`}
              type="button"
              data-testid="dig-starter"
              disabled={resolver.isPending}
              onClick={() => startFromName(name)}
              className="bg-foreground/5 hover:bg-foreground/10 text-foreground cursor-pointer rounded-full px-3 py-1 text-sm font-medium transition-colors disabled:opacity-50"
            >
              {name}
            </button>
          ))}
          {discoveredStarters.map((artist) => (
            <button
              key={`found-${artist.source.id}`}
              type="button"
              data-testid="dig-starter"
              onClick={() => startTrail(artist)}
              className="bg-foreground/5 hover:bg-foreground/10 text-foreground cursor-pointer rounded-full px-3 py-1 text-sm font-medium transition-colors"
            >
              {artist.name}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={onSubmit} className="flex max-w-md gap-2">
        <input
          data-testid="dig-search-input"
          aria-label={t('dig.searchPlaceholder')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('dig.searchPlaceholder')}
          className="border-border/60 bg-background text-foreground placeholder:text-foreground/40 focus:border-primary h-9 min-w-0 flex-1 rounded-lg border px-3 text-sm outline-none"
        />
        <Button
          type="submit"
          size="sm"
          data-testid="dig-search-submit"
          aria-label={t('dig.searchSubmit')}
          disabled={!query.trim() || resolver.isPending}
          className="h-9"
        >
          <Search size={16} />
        </Button>
      </form>
      {notFound && (
        <p data-testid="dig-not-found" className="text-accent-red text-sm">
          {t('dig.notFound', { name: notFound })}
        </p>
      )}
    </div>
  );
};

type TrailProps = {
  providerId: string;
  profile: TasteProfile | undefined;
  trail: ArtistRef[];
};

const Trail: FC<TrailProps> = ({ providerId, profile, trail }) => {
  const { t } = useTranslation('discovery');
  const navigate = useNavigate();
  const extendTrail = useDiscoverStore((state) => state.extendTrail);
  const rewindTrail = useDiscoverStore((state) => state.rewindTrail);
  const clearTrail = useDiscoverStore((state) => state.clearTrail);
  const collectTrailTracks = useTrailTracks(providerId);
  const current = trail[trail.length - 1];
  const { data: step, isLoading } = useRabbitHoleStep(providerId, current);
  const visited = new Set(trail.map((artist) => artist.source.id));

  const playTrail = async () => {
    const tracks = await collectTrailTracks(trail);
    if (tracks.length > 0) {
      playbackManager.playTracks(tracks);
    }
  };

  const saveTrail = async () => {
    const tracks = await collectTrailTracks(trail);
    const { createPlaylist, addTracks } = usePlaylistStore.getState();
    const playlistId = await createPlaylist(
      t('dig.trailPlaylistName', {
        from: trail[0].name,
        to: current.name,
      }),
    );
    await addTracks(playlistId, tracks);
    toast.success(t('dig.trailSaved'));
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav
          data-testid="dig-trail"
          className="flex min-w-0 flex-wrap items-center gap-0.5"
        >
          {trail.map((artist, index) => (
            <span
              key={`${artist.source.id}-${index}`}
              className="flex items-center gap-0.5"
            >
              {index > 0 && (
                <ChevronRight size={13} className="text-foreground/30" />
              )}
              <button
                type="button"
                data-testid="dig-crumb"
                aria-current={index === trail.length - 1 ? 'step' : undefined}
                onClick={() => rewindTrail(index)}
                className={cn(
                  'cursor-pointer rounded px-1.5 py-0.5 text-sm transition-colors',
                  index === trail.length - 1
                    ? 'text-foreground font-semibold'
                    : 'text-foreground/55 hover:text-foreground',
                )}
              >
                {artist.name}
              </button>
            </span>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            size="sm"
            variant="text"
            data-testid="dig-restart"
            onClick={clearTrail}
          >
            <RotateCcw size={14} className="mr-1.5" />
            {t('dig.restart')}
          </Button>
          <Button
            size="sm"
            variant="text"
            data-testid="dig-save-trail"
            onClick={saveTrail}
          >
            <ListPlus size={15} className="mr-1.5" />
            {t('dig.saveTrail')}
          </Button>
          <Button
            size="sm"
            variant="text"
            data-testid="dig-play-trail"
            onClick={playTrail}
          >
            <Play size={14} className="mr-1.5" />
            {t('dig.playTrail')}
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-14 rounded-lg" />
          ))}
        </div>
      )}

      {step && step.topTracks.length > 0 && (
        <TrackDeck
          data-testid="dig-tracks"
          title={t('dig.topTracks', { artist: current.name })}
          entries={step.topTracks.map((track, index) => ({
            id: `dig-${index}-${track.source.id}`,
            track,
          }))}
          actions={
            <Button
              size="sm"
              variant="text"
              data-testid="dig-open-artist"
              onClick={() =>
                navigate({
                  to: '/artist/$providerId/$artistId',
                  params: { providerId, artistId: current.source.id },
                })
              }
            >
              <ExternalLink size={14} className="mr-1.5" />
              {t('dig.openArtist')}
            </Button>
          }
        />
      )}

      {step && (
        <div>
          <h3 className="text-foreground/70 mb-2 text-sm font-semibold">
            {t('dig.goDeeper')}
          </h3>
          {step.related.length === 0 ? (
            <p
              data-testid="dig-dead-end"
              className="text-foreground/55 text-sm"
            >
              {t('dig.noRelated')}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {step.related.map((artist) => {
                const isVisited = visited.has(artist.source.id);
                const isKnown = profile?.knownArtistKeys.has(
                  normalizeName(artist.name),
                );
                return (
                  <button
                    key={artist.source.id}
                    type="button"
                    data-testid="dig-related"
                    disabled={isVisited}
                    onClick={() => extendTrail(artist)}
                    className="bg-foreground/5 hover:bg-foreground/10 text-foreground flex cursor-pointer items-center gap-2 rounded-full py-1 pr-3 pl-1 text-sm transition-colors disabled:cursor-default disabled:opacity-40"
                  >
                    <ArtistAvatar artist={artist} />
                    <span className="font-medium">{artist.name}</span>
                    {(isVisited || isKnown) && (
                      <span className="text-foreground/45 text-xs">
                        {isVisited ? t('dig.visited') : t('dig.known')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

type RabbitHoleProps = {
  profile: TasteProfile | undefined;
  discovered: ArtistRef[];
};

export const RabbitHole: FC<RabbitHoleProps> = ({ profile, discovered }) => {
  const { t } = useTranslation('discovery');
  const providerId = useRelatedProviderId();
  const trail = useDiscoverStore((state) => state.trail);

  if (!providerId) {
    return null;
  }

  return (
    <section
      data-testid="discover-dig"
      className="border-border/60 mb-8 w-full border-t pt-6"
    >
      <SectionHeader title={t('dig.title')} subtitle={t('dig.subtitle')} />
      {trail.length === 0 ? (
        <Starters
          providerId={providerId}
          profile={profile}
          discovered={discovered}
        />
      ) : (
        <Trail providerId={providerId} profile={profile} trail={trail} />
      )}
    </section>
  );
};
