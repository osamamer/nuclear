import { createFileRoute } from '@tanstack/react-router';

import { DailyMix } from '../../views/DailyMix';

export const Route = createFileRoute('/mix/$mixId')({
  component: DailyMix,
});
