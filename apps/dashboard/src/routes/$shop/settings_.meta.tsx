import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { MetaView } from '@/views/settings/meta';

// FACEBOOK-CONNECT-PLAN FC-1: Meta's window comes back through /auth/meta, which hands its code and state on here.
const searchSchema = z.object({
  fbcode: z.string().max(2048).optional(),
  fbstate: z.string().max(200).optional(),
});

// Settings' Facebook and Meta (§7.27): Facebook connect on top (FACEBOOK-CONNECT-PLAN), then the pixel, the Conversions
// API token and the catalog feed, its back arrow to Settings.
export const Route = createFileRoute('/$shop/settings_/meta')({
  validateSearch: searchSchema,
  staticData: {
    screen: { hub: 'menu', section: 'settings', title: 'adTitle', back: '/$shop/settings' },
  },
  component: MetaView,
});
