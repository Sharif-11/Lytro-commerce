import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { WelcomeApp } from '@/views/welcome/welcome-app';

// ONBOARDING-FLOW-DESIGN §7.7: the tour's install step, after the shop with its logo; `handed=1` when Chrome opened it
// from Facebook's own browser by a signed-in hand-off.
export const Route = createFileRoute('/$shop/welcome_/app')({
  staticData: { bare: true },
  validateSearch: z.object({
    handed: z.coerce.number().optional().catch(undefined),
  }),
  component: WelcomeApp,
});
