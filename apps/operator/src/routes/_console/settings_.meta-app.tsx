import { createFileRoute } from '@tanstack/react-router';
import { MetaAppSettings } from '@/views/settings/meta-app';

// FACEBOOK-CONNECT-PLAN FC-40 (the sketch's `fcc-settings`): who sees Facebook connect, Lytro's Meta app, and its check.
export const Route = createFileRoute('/_console/settings_/meta-app')({
  component: MetaAppSettings,
});
