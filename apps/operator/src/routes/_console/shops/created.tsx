import { createFileRoute } from '@tanstack/react-router';
import { CreatedShops } from '@/views/created-shops';

// OPERATOR-CREATED-SHOPS-PLAN (the sketch's `cs-list`, admin.lytro.app/shops/created): the shops Lytro created for a seller.
export const Route = createFileRoute('/_console/shops/created')({
  component: CreatedShops,
});
