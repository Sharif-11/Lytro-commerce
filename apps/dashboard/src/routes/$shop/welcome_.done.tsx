import { createFileRoute } from '@tanstack/react-router';
import { WelcomeShop } from '@/views/welcome/welcome-shop';

// ONBOARDING-FLOW-DESIGN §7.6: the tour's third step, the shop again with its logo, then the product form.
export const Route = createFileRoute('/$shop/welcome_/done')({
  staticData: { bare: true },
  component: () => <WelcomeShop logo />,
});
