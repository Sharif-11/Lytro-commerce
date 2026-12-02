import { createFileRoute } from '@tanstack/react-router';
import { WelcomeLogo } from '@/views/welcome/welcome-logo';

// ONBOARDING-FLOW-DESIGN §7.6: the tour's second step, the shop's logo in place.
export const Route = createFileRoute('/$shop/welcome_/logo')({
  staticData: { bare: true },
  component: WelcomeLogo,
});
