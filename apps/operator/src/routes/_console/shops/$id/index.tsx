import { createFileRoute } from '@tanstack/react-router';
import { Shop } from '@/views/shop';

export interface ShopSearch {
  /** OPERATOR-CREATED-SHOPS-PLAN: the created shops' list opens the page on its deletion (ADM-13), deleted by hand only. */
  open?: 'delete';
}

export const Route = createFileRoute('/_console/shops/$id/')({
  validateSearch: (search: Record<string, unknown>): ShopSearch =>
    search.open === 'delete' ? { open: 'delete' } : {},
  component: Shop,
});
