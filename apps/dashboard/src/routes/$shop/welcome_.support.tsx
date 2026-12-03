import { createFileRoute } from '@tanstack/react-router';
import { WelcomeSupport } from '@/views/welcome/welcome-support';

// ONBOARDING-FLOW-DESIGN §7.8: the tour's last small step, Lytro's support number, before the product form.
export const Route = createFileRoute('/$shop/welcome_/support')({
  staticData: { bare: true },
  component: WelcomeSupport,
});
