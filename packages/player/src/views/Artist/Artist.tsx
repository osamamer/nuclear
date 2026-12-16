import { useParams } from '@tanstack/react-router';
import { FC } from 'react';

import { ScrollableArea } from '@nuclearplayer/ui';

import { ArtistAbout } from './components/ArtistAbout';
import { ArtistBioHeader } from './components/ArtistBioHeader';
import { ArtistEssentialAlbums } from './components/ArtistEssentialAlbums';
import { ArtistLikedTracks } from './components/ArtistLikedTracks';
import { ArtistPlaylistsGrid } from './components/ArtistPlaylistsGrid';
import { ArtistPopularTracks } from './components/ArtistPopularTracks';
import { ArtistSimilarArtists } from './components/ArtistSimilarArtists';
import { ArtistSocialHeader } from './components/ArtistSocialHeader';
import { useArtistCapabilities } from './hooks/useArtistCapabilities';

type ArtistProps = Record<string, never>;

export const Artist: FC<ArtistProps> = () => {
  const { providerId, artistId } = useParams({
    from: '/artist/$providerId/$artistId',
  });
  const capabilities = useArtistCapabilities(providerId);
  const hasBio = capabilities.has('artistBio');
  const widgetProps = { providerId, artistId };

  return (
    <ScrollableArea
      key={`${providerId}/${artistId}`}
      className="surface-background"
      data-testid="artist-view"
    >
      {hasBio && <ArtistBioHeader {...widgetProps} />}
      {!hasBio && capabilities.has('artistSocialStats') && (
        <ArtistSocialHeader {...widgetProps} />
      )}
      <div className="flex flex-col gap-10 px-6 pt-2 pb-10">
        {(hasBio || capabilities.has('artistTopTracks')) && (
          <div className="flex flex-col gap-8 lg:flex-row">
            {capabilities.has('artistTopTracks') && (
              <div className="min-w-0 flex-1">
                <ArtistPopularTracks {...widgetProps} />
              </div>
            )}
            {hasBio && <ArtistAbout {...widgetProps} />}
          </div>
        )}
        <ArtistLikedTracks {...widgetProps} />
        {capabilities.has('artistAlbums') && (
          <ArtistEssentialAlbums {...widgetProps} />
        )}
        {capabilities.has('artistRelatedArtists') && (
          <ArtistSimilarArtists {...widgetProps} />
        )}
        {capabilities.has('artistPlaylists') && (
          <ArtistPlaylistsGrid {...widgetProps} />
        )}
      </div>
    </ScrollableArea>
  );
};
