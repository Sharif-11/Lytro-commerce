import { createFileRoute } from '@tanstack/react-router';
import { IncompleteOrdersScreen } from '@/views/orders/incomplete-orders';

// MORE-ORDERS-PLAN MO-4 (`mo2-one`): one incomplete order, on its own on a phone and beside the list from 1024 px.
export const Route = createFileRoute('/$shop/orders_/incomplete_/$incompleteId')({
  staticData: {
    screen: {
      hub: 'orders',
      section: 'orders',
      title: 'hubOrders',
      back: '/$shop/orders/incomplete',
    },
  },
  component: IncompleteOneRoute,
});

function IncompleteOneRoute(): React.JSX.Element {
  const { incompleteId } = Route.useParams();
  return <IncompleteOrdersScreen incompleteId={incompleteId} made={undefined} />;
}
