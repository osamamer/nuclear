import { Link } from '@tanstack/react-router';
import isEmpty from 'lodash-es/isEmpty';
import { UserRound } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork } from '@nuclearplayer/model';

import { useArtistRelatedArtists } from '../hooks/useArtistRelatedArtists';
import { ArtistSimilarArtistsSkeleton } from './ArtistSimilarArtistsSkeleton';

const VISIBLE_ARTISTS = 12;

type ArtistSimilarArtistsProps = {
  providerId: string;
  artistId: string;
};

export const ArtistSimilarArtists: FC<ArtistSimilarArtistsProps> = ({
  providerId,
  artistId,
}) => {
  const { t } = useTranslation('artist');
  const {
    data: artists,
    isLoading,
    isError,
  } = useArtistRelatedArtists(providerId, artistId);

  if (isLoading) {
    return <ArtistSimilarArtistsSkeleton />;
  }

  if (isError) {
    return (
      <div className="text-accent-red p-4">
        {t('errors.failedToLoadSimilarArtists')}
      </div>
    );
  }

  return (
    !isEmpty(artists) && (
      <section className="flex flex-col">
        <h2 className="mb-4 text-2xl font-bold tracking-tight">
          {t('similar')}
        </h2>
        <ul className="-mx-3 flex [scrollbar-width:thin] overflow-x-auto pb-2">
          {artists!.slice(0, VISIBLE_ARTISTS).map((artist) => {
            const avatar = pickArtwork(artist.artwork, 'avatar', 300);
            return (
              <li key={artist.source.id} className="w-40 shrink-0">
                <Link
                  to="/artist/$providerId/$artistId"
                  params={{ providerId, artistId: artist.source.id }}
                  className="hover:bg-muted/65 flex flex-col items-center gap-3 rounded-lg p-3 text-center transition-colors"
                >
                  <span className="bg-muted flex size-34 items-center justify-center overflow-hidden rounded-full shadow-lg">
                    {avatar ? (
                      <img
                        src={avatar.url}
                        alt={artist.name}
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    ) : (
                      <UserRound size={44} className="text-foreground/30" />
                    )}
                  </span>
                  <span className="w-full truncate text-sm font-semibold">
                    {artist.name}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    )
  );
};
