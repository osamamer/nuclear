import { ComponentProps, FC, Fragment } from 'react';

import type { ArtistCredit } from '@nuclearplayer/model';

import { InlineLink } from './InlineLink';

type ArtistLinksProps = ComponentProps<'span'> & {
  artists: ArtistCredit[];
  onArtistClick?: (artist: ArtistCredit) => void;
};

export const ArtistLinks: FC<ArtistLinksProps> = ({
  artists,
  onArtistClick,
  ...props
}) => (
  <span {...props}>
    {artists.map((artist, index) => (
      <Fragment key={`${index}-${artist.name}`}>
        {index > 0 && ', '}
        <InlineLink
          onClick={onArtistClick ? () => onArtistClick(artist) : undefined}
        >
          {artist.name}
        </InlineLink>
      </Fragment>
    ))}
  </span>
);
