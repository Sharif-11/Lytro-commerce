import { createFileRoute } from '@tanstack/react-router';
import { FacebookPricesView } from '@/views/products/facebook-import';

// FACEBOOK-CONNECT-PLAN FC-27 (sketch `fc-price`, `fc-price-two`, `fc-price-photo`): the drafts an import left, one at
// a time, each given its price.
export const Route = createFileRoute('/$shop/products_/facebook/prices')({
  staticData: {
    screen: { hub: 'shop', section: 'products', title: 'secProducts', back: '/$shop/products' },
  },
  component: FacebookPricesView,
});
