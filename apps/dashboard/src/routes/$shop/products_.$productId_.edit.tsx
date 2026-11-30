import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { ProductEditor } from '@/views/product';

// TENANT-DASHBOARD-DESIGN §7.4, §7.4c: editing one product, from its page's Edit; Save returns to the page. An archived
// product shows its own page here too (Part 13). §7.50a: the short form; ?full=1 opens the long editor.
export const Route = createFileRoute('/$shop/products_/$productId_/edit')({
  staticData: {
    screen: {
      hub: 'shop',
      section: 'products',
      title: 'secProducts',
      // §7.50a: from 1024 px the header names the short form, as a new product's names it.
      deskTitle: 'shop:oeEditTitle',
      back: '/$shop/products/$productId',
    },
  },
  validateSearch: z.object({ full: z.coerce.number().optional().catch(undefined) }),
  component: EditRoute,
});

function EditRoute(): React.JSX.Element {
  const { productId } = Route.useParams();
  const { full } = Route.useSearch();
  return <ProductEditor key={productId} productId={productId} full={full === 1} />;
}
