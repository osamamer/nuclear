import { createFileRoute } from '@tanstack/react-router';

import { Song } from '../../../views/Song';

export const Route = createFileRoute('/song/$providerId/$trackId')({
  component: Song,
});
