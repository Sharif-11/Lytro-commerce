import { createFileRoute } from '@tanstack/react-router';
import { WelcomeShop } from '@/views/welcome/welcome-shop';

// ONBOARDING-FLOW-DESIGN §7.6 (the owner, 2026-12-02): shop first. Set-up's last step sends a new shop with its sample
// products here: its own shop, full screen, then the logo (`/welcome/logo`), then the shop with it (`/welcome/done`).
export const Route = createFileRoute('/$shop/welcome')({
  staticData: { bare: true },
  component: () => <WelcomeShop logo={false} />,
});
