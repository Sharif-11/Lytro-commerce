import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { SetupEnter } from '@/views/setup-enter';

// OPERATOR-CREATED-SHOPS-PLAN CS-3: the console's "শপ সাজান" opens this with a one-time code, good for 60 seconds.
const searchSchema = z.object({
  code: z.string().catch(''),
});

export const Route = createFileRoute('/auth/setup')({
  validateSearch: searchSchema,
  component: SetupEnter,
});
