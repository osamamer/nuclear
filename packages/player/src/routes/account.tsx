import { createFileRoute } from '@tanstack/react-router';

import { Account } from '../views/Account';

export const Route = createFileRoute('/account')({
  component: Account,
});
