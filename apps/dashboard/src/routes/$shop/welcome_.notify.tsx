import { createFileRoute } from '@tanstack/react-router';
import { WelcomeNotify } from '@/views/welcome/welcome-notify';

// ONBOARDING-FLOW-DESIGN §7.7, K on an iPhone: the order notifications question, once, in the home-screen app.
export const Route = createFileRoute('/$shop/welcome_/notify')({
  staticData: { bare: true },
  component: WelcomeNotify,
});
