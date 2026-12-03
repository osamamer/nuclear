import { FC, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork } from '@nuclearplayer/model';
import { cn } from '@nuclearplayer/ui';

import { useArtistBio } from '../hooks/useArtistBio';

const LONG_BIO_LENGTH = 260;

type ArtistAboutProps = {
  providerId: string;
  artistId: string;
};

export const ArtistAbout: FC<ArtistAboutProps> = ({ providerId, artistId }) => {
  const { t } = useTranslation('artist');
  const { data: artist } = useArtistBio(providerId, artistId);
  const [isExpanded, setIsExpanded] = useState(false);

  if (!artist?.bio) {
    return null;
  }

  const cover = pickArtwork(artist.artwork, 'cover', 600);

  return (
    <section
      data-testid="artist-about"
      className="border-border surface-card w-full shrink-0 self-start overflow-hidden rounded-lg border-(length:--border-width) lg:w-88"
    >
      {cover && (
        <img
          src={cover.url}
          alt={`${artist.name} cover`}
          loading="lazy"
          className="h-48 w-full object-cover object-[50%_25%]"
        />
      )}
      <div className="flex flex-col items-start gap-2 p-5">
        <h2 className="text-lg font-bold">{t('about')}</h2>
        <p
          dir="auto"
          className={cn(
            'text-card-foreground/70 text-sm leading-relaxed whitespace-pre-line',
            { 'line-clamp-5': !isExpanded },
          )}
        >
          {artist.bio}
        </p>
        {artist.bio.length > LONG_BIO_LENGTH && (
          <button
            type="button"
            aria-expanded={isExpanded}
            className="cursor-pointer text-sm font-semibold hover:underline"
            onClick={() => setIsExpanded((expanded) => !expanded)}
          >
            {t(isExpanded ? 'readLess' : 'readMore')}
          </button>
        )}
      </div>
    </section>
  );
};
