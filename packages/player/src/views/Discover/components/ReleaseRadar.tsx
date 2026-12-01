import { useNavigate } from '@tanstack/react-router';
import { Disc3 } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork } from '@nuclearplayer/model';

import { RADAR_WINDOW_DAYS } from '../../../services/discover/releaseRadar';
import type { TasteProfile } from '../../../services/discover/tasteProfile';
import { useReleaseRadar } from '../hooks/useDiscover';
import { SectionHeader } from './SectionHeader';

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
    <section data-testid="discover-radar" className="mb-8 w-full">
      <SectionHeader
        title={t('radar.title')}
        subtitle={t('radar.subtitle', { days: RADAR_WINDOW_DAYS })}
      />
      <div className="flex [scrollbar-width:thin] gap-3 overflow-x-auto pb-2">
        {releases.map(({ album, artistName, releasedAt, providerId }) => {
          const cover = pickArtwork(album.artwork, 'cover', 200)?.url;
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
              className="group flex w-28 shrink-0 cursor-pointer flex-col gap-1 text-left"
            >
              <span className="bg-muted mb-1 flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg transition-opacity group-hover:opacity-80">
                {cover ? (
                  <img
                    src={cover}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                ) : (
                  <Disc3 size={28} className="text-foreground/25" />
                )}
              </span>
              <span
                data-testid="radar-release-title"
                className="text-foreground truncate text-xs font-semibold"
              >
                {album.title}
              </span>
              <span className="text-foreground/60 truncate text-[11px]">
                {artistName}
              </span>
              <span className="text-foreground/45 text-[11px]">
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
