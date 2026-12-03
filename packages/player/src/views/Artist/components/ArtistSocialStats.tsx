import { MapPin } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';

import { useArtistSocialStats } from '../hooks/useArtistSocialStats';

const compactFormatter = new Intl.NumberFormat('en', { notation: 'compact' });

type ArtistSocialStatsProps = {
  providerId: string;
  artistId: string;
};

export const ArtistSocialStats: FC<ArtistSocialStatsProps> = ({
  providerId,
  artistId,
}) => {
  const { t } = useTranslation('artist');
  const { data: stats } = useArtistSocialStats(providerId, artistId);

  if (!stats) {
    return null;
  }

  const location = [stats.city, stats.country].filter(Boolean).join(', ');
  const counts = [
    { labelKey: 'followers', value: stats.followersCount },
    { labelKey: 'followings', value: stats.followingsCount },
    { labelKey: 'tracks', value: stats.trackCount },
    { labelKey: 'playlists', value: stats.playlistCount },
  ].filter(({ value }) => value !== undefined && value > 0);

  return (
    <div className="text-foreground/70 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
      {location && (
        <span className="inline-flex items-center gap-1">
          <MapPin size={14} />
          {location}
        </span>
      )}
      {counts.map(({ labelKey, value }) => (
        <span key={labelKey}>
          <span className="text-foreground font-bold">
            {compactFormatter.format(value ?? 0)}
          </span>{' '}
          {t(labelKey)}
        </span>
      ))}
    </div>
  );
};
