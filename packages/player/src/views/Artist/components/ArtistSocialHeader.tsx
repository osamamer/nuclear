import { UserRound } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork } from '@nuclearplayer/model';
import { DetailHero } from '@nuclearplayer/ui';

import { ConnectedFavoriteButton } from '../../../components/ConnectedFavoriteButton';
import { useImageViewerLabels } from '../../../hooks/useImageViewerLabels';
import { useArtistCapabilities } from '../hooks/useArtistCapabilities';
import { useArtistSocialStats } from '../hooks/useArtistSocialStats';
import { ArtistPlayActions } from './ArtistPlayActions';
import { ArtistSocialStats } from './ArtistSocialStats';

type ArtistSocialHeaderProps = {
  providerId: string;
  artistId: string;
};

export const ArtistSocialHeader: FC<ArtistSocialHeaderProps> = ({
  providerId,
  artistId,
}) => {
  const imageViewerLabels = useImageViewerLabels();
  const { t } = useTranslation('artist');
  const capabilities = useArtistCapabilities(providerId);
  const {
    data: stats,
    isLoading,
    isError,
  } = useArtistSocialStats(providerId, artistId);

  if (isLoading) {
    return (
      <DetailHero.Skeleton
        shape="round"
        data-testid="artist-social-header-skeleton"
      />
    );
  }

  if (isError) {
    return (
      <div className="text-accent-red p-6" data-testid="artist-social-header">
        {t('errors.failedToLoadSocialStats')}
      </div>
    );
  }

  if (!stats) {
    return null;
  }

  return (
    <DetailHero
      data-testid="artist-social-header"
      shape="round"
      eyebrow={t('title')}
      title={stats.name}
      artworkUrl={pickArtwork(stats.artwork, 'avatar', 600)?.url}
      fullArtworkUrl={pickArtwork(stats.artwork, 'avatar', 1600)?.url}
      imageViewerLabels={imageViewerLabels}
      artworkAlt={`${stats.name} avatar`}
      placeholder={<UserRound size={72} className="text-foreground/30" />}
      meta={<ArtistSocialStats providerId={providerId} artistId={artistId} />}
      actions={
        <>
          {capabilities.has('artistTopTracks') && (
            <ArtistPlayActions providerId={providerId} artistId={artistId} />
          )}
          <ConnectedFavoriteButton
            type="artist"
            source={{ provider: providerId, id: artistId }}
            data={{ name: stats.name, artwork: stats.artwork }}
            className="rounded-full"
            data-testid="artist-favorite-button"
          />
        </>
      }
    />
  );
};
