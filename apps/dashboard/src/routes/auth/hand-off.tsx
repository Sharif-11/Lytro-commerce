import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { HandOffEnter } from '@/views/hand-off';

// ONBOARDING-FLOW-DESIGN §7.7: Chrome, opened from Facebook's own browser, lands here with a one-time link (`t`), and
// the shop and place it was for (kept for a sign-in if the link can't be traded).
const searchSchema = z.object({
  t: z.string().catch(''),
  shop: z.string().optional().catch(undefined),
  to: z.enum(['install', 'home']).catch('install'),
});

export const Route = createFileRoute('/auth/hand-off')({
  validateSearch: searchSchema,
  component: HandOffEnter,
});
