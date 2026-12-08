import { createFileRoute } from '@tanstack/react-router';
import { Permission } from '@lytronix/validators';
import { NewOrderView } from '@/views/orders/order-editor';

// TENANT-DASHBOARD-DESIGN §7.31: New order, from the list's New order, an empty list and the + menu; entering orders
// needs orders:manage. MO-4: `from`, the incomplete order it is filled from (অর্ডার বানান).
export interface NewOrderSearch {
  from?: string;
}

export const Route = createFileRoute('/$shop/orders_/new')({
  validateSearch: (search: Record<string, unknown>): NewOrderSearch =>
    typeof search.from === 'string' && search.from !== '' ? { from: search.from } : {},
  staticData: {
    screen: {
      hub: 'orders',
      section: 'orders',
      title: 'pOrder',
      back: '/$shop/orders',
      needs: [Permission.OrdersManage],
    },
  },
  component: NewOrderRoute,
});

function NewOrderRoute(): React.JSX.Element {
  const { from } = Route.useSearch();
  // Keyed by it, so a second অর্ডার বানান starts a fresh form.
  return <NewOrderView key={from ?? ''} from={from} />;
}
