import { createFileRoute } from '@tanstack/react-router';
import { IncompleteOrdersScreen } from '@/views/orders/incomplete-orders';

export interface IncompleteSearch {
  /** The order number just made from one (`mo2-made`). */
  made?: string;
}

// MORE-ORDERS-PLAN MO-4 (`mo2-incomplete`): অসম্পূর্ণ অর্ডার, the shoppers who gave a phone and never placed the order;
// the list reads with orders:read.
export const Route = createFileRoute('/$shop/orders_/incomplete')({
  validateSearch: (search: Record<string, unknown>): IncompleteSearch =>
    typeof search.made === 'string' && search.made !== '' ? { made: search.made } : {},
  staticData: {
    screen: { hub: 'orders', section: 'orders', title: 'hubOrders', back: '/$shop/orders' },
  },
  component: IncompleteRoute,
});

function IncompleteRoute(): React.JSX.Element {
  return <IncompleteOrdersScreen incompleteId={null} made={Route.useSearch().made} />;
}
