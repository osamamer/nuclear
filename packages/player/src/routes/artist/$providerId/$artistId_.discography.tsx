import { createFileRoute } from '@tanstack/react-router';

import { ArtistDiscography } from '../../../views/Artist/ArtistDiscography';

export const Route = createFileRoute(
  '/artist/$providerId/$artistId_/discography',
)({
  component: ArtistDiscography,
});
