import { useNavigate } from '@tanstack/react-router';
import { UserRound } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork } from '@nuclearplayer/model';

import type { DiscoverArtist } from '../../../services/discover/discoverEngine';
import { SectionHeader } from './SectionHeader';

export const DiscoverArtists: FC<{ artists: DiscoverArtist[] }> = ({
  artists,
}) => {
  const { t } = useTranslation('discovery');
  const navigate = useNavigate();

  if (artists.length === 0) {
    return null;
  }

  return (
    <section data-testid="discover-artists" className="mb-8 w-full">
      <SectionHeader title={t('page.artistsTitle')} />
      <div className="flex [scrollbar-width:thin] gap-3 overflow-x-auto pb-2">
        {artists.map(({ artist, providerId, because }) => {
          const image = pickArtwork(artist.artwork, 'avatar', 200)?.url;
          return (
            <button
              key={`${providerId}-${artist.source.id}`}
              type="button"
              data-testid="discover-artist"
              onClick={() =>
                navigate({
                  to: '/artist/$providerId/$artistId',
                  params: { providerId, artistId: artist.source.id },
                })
              }
              className="group flex w-24 shrink-0 cursor-pointer flex-col items-center gap-1.5 text-center"
            >
              <span className="bg-muted flex size-20 items-center justify-center overflow-hidden rounded-full transition-opacity group-hover:opacity-80">
                {image ? (
                  <img
                    src={image}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                ) : (
                  <UserRound size={28} className="text-foreground/30" />
                )}
              </span>
              <span className="text-foreground w-full truncate text-xs font-semibold">
                {artist.name}
              </span>
              {because.length > 0 && (
                <span className="text-foreground/50 -mt-1 w-full truncate text-[11px]">
                  {t('page.becauseShort', {
                    artists: because.slice(0, 2).join(' & '),
                  })}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
};
