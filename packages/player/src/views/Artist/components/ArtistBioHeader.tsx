import isEmpty from 'lodash-es/isEmpty';
import { UserRound } from 'lucide-react';
import { FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { pickArtwork } from '@nuclearplayer/model';
import { DetailHero } from '@nuclearplayer/ui';

import { ConnectedFavoriteButton } from '../../../components/ConnectedFavoriteButton';
import { useImageViewerLabels } from '../../../hooks/useImageViewerLabels';
import { useArtistBio } from '../hooks/useArtistBio';
import { useArtistCapabilities } from '../hooks/useArtistCapabilities';
import { ArtistPlayActions } from './ArtistPlayActions';
import { ArtistSocialStats } from './ArtistSocialStats';

type ArtistBioHeaderProps = {
  providerId: string;
  artistId: string;
};

export const ArtistBioHeader: FC<ArtistBioHeaderProps> = ({
  providerId,
  artistId,
}) => {
  const imageViewerLabels = useImageViewerLabels();
  const { t } = useTranslation('artist');
  const capabilities = useArtistCapabilities(providerId);
  const {
    data: artist,
    isLoading,
    isError,
  } = useArtistBio(providerId, artistId);

  if (isLoading) {
    return (
      <DetailHero.Skeleton shape="round" data-testid="artist-header-skeleton" />
    );
  }

  if (isError) {
    return (
      <div className="text-accent-red p-6">
        {t('errors.failedToLoadDetails')}
      </div>
    );
  }

  if (!artist) {
    return null;
  }

  return (
    <DetailHero
      data-testid="artist-header"
      shape="round"
      eyebrow={t('title')}
      title={artist.name}
      artworkUrl={pickArtwork(artist.artwork, 'avatar', 600)?.url}
      fullArtworkUrl={pickArtwork(artist.artwork, 'avatar', 1600)?.url}
      imageViewerLabels={imageViewerLabels}
      artworkAlt={`${artist.name} avatar`}
      backdropUrl={pickArtwork(artist.artwork, 'cover', 300)?.url}
      placeholder={<UserRound size={72} className="text-foreground/30" />}
      meta={
        <>
          {artist.disambiguation && (
            <span className="text-foreground/70 text-sm">
              {artist.disambiguation}
            </span>
          )}
          {capabilities.has('artistSocialStats') && (
            <ArtistSocialStats providerId={providerId} artistId={artistId} />
          )}
          {(artist.onTour || !isEmpty(artist.tags)) && (
            <div className="flex flex-wrap gap-2">
              {artist.onTour && (
                <span className="surface-primary rounded-full px-3 py-1 text-xs font-bold">
                  {t('onTour')}
                </span>
              )}
              {artist.tags?.map((tag) => (
                <span
                  key={tag}
                  className="bg-foreground/10 rounded-full px-3 py-1 text-xs font-semibold"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </>
      }
      actions={
        <>
          {capabilities.has('artistTopTracks') && (
            <ArtistPlayActions providerId={providerId} artistId={artistId} />
          )}
          <ConnectedFavoriteButton
            type="artist"
            source={{ provider: providerId, id: artistId }}
            data={{ name: artist.name, artwork: artist.artwork }}
            className="rounded-full"
            data-testid="artist-favorite-button"
          />
        </>
      }
    />
  );
};
