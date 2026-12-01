import { useNavigate } from '@tanstack/react-router';
import { Disc3, Radar } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork } from '@nuclearplayer/model';

import { RADAR_WINDOW_DAYS } from '../../../services/discover/releaseRadar';
import type { TasteProfile } from '../../../services/discover/tasteProfile';
import { useReleaseRadar } from '../hooks/useDiscover';

export const ReleaseRadar: FC<{ profile: TasteProfile | undefined }> = ({
  profile,
}) => {
  const { t, i18n } = useTranslation('discovery');
  const navigate = useNavigate();
  const { data: releases } = useReleaseRadar(profile);

  if (!releases || releases.length === 0) {
    return null;
  }

  return (
    <section data-testid="discover-radar" className="mb-10 w-full">
      <p className="text-primary mb-1 flex items-center gap-2 text-xs font-bold tracking-[0.2em] uppercase">
        <Radar size={14} />
        {t('radar.eyebrow')}
      </p>
      <h2 className="text-foreground text-2xl font-bold tracking-tight">
        {t('radar.title')}
      </h2>
      <p className="text-foreground/60 mt-1 mb-4 text-sm">
        {t('radar.subtitle', { days: RADAR_WINDOW_DAYS })}
      </p>
      <div className="flex [scrollbar-width:thin] gap-4 overflow-x-auto pb-3">
        {releases.map(({ album, artistName, releasedAt, providerId }) => {
          const cover = pickArtwork(album.artwork, 'cover', 300)?.url;
          return (
            <button
              key={album.source.id}
              type="button"
              data-testid="radar-release"
              onClick={() =>
                navigate({
                  to: `/album/${providerId}/${album.source.id}`,
                })
              }
              className="group flex w-40 shrink-0 cursor-pointer flex-col gap-2 text-left"
            >
              <span className="border-border bg-muted shadow-shadow flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border-(length:--border-width) transition-transform group-hover:-translate-y-1">
                {cover ? (
                  <img
                    src={cover}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                ) : (
                  <Disc3 size={40} className="text-foreground/25" />
                )}
              </span>
              <span
                data-testid="radar-release-title"
                className="text-foreground truncate text-sm font-bold"
              >
                {album.title}
              </span>
              <span className="text-foreground/60 -mt-1.5 truncate text-xs">
                {artistName}
              </span>
              <span className="text-primary -mt-1.5 text-xs font-medium">
                {t('radar.released', {
                  when: releasedAt
                    .setLocale(i18n.language.replace('_', '-'))
                    .toRelativeCalendar(),
                })}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
