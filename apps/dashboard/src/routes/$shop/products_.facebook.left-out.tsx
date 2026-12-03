import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { FacebookLeftOutView } from '@/views/products/facebook-import';

// FACEBOOK-CONNECT-PLAN FC-22, FC-55 (sketch `fc-skipped`): the posts an import left out, with their reasons.
export const Route = createFileRoute('/$shop/products_/facebook/left-out')({
  validateSearch: z.object({ run: z.string().min(1).optional().catch(undefined) }),
  staticData: {
    screen: { hub: 'shop', section: 'products', title: 'secProducts', back: '/$shop/products' },
  },
  component: LeftOutRoute,
});

function LeftOutRoute(): React.JSX.Element {
  const { run } = Route.useSearch();
  return <FacebookLeftOutView runId={run ?? null} />;
}
