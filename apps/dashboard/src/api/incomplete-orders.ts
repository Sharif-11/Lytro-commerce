import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { IncompleteOrderList, IncompleteOrderView } from '@lytronix/validators';
import { tenantSession } from '@/session/tenant-session';
import { HOME_QUERY_KEY } from './home';
import { ORDERS_QUERY_KEY } from './orders';

// MORE-ORDERS-PLAN MO-4 (the owner, 2026-12-07): অসম্পূর্ণ অর্ডার. Under the orders' list key, so an order made from one
// (or any order from the same phone) brings the list up to date with the rest.
const INCOMPLETE_LIST_KEY = [...ORDERS_QUERY_KEY, 'list', 'incomplete'] as const;
const incompleteKey = (id: string) => [...ORDERS_QUERY_KEY, 'incomplete', id] as const;

/** GET /orders/incomplete: one per phone, newest first. */
export function useIncompleteOrders(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: INCOMPLETE_LIST_KEY,
    queryFn: () => tenantSession.client.get<IncompleteOrderList>('/orders/incomplete'),
    enabled: options?.enabled ?? true,
  });
}

/** GET /orders/incomplete/:id. */
export function useIncompleteOrder(id: string | null) {
  return useQuery({
    queryKey: incompleteKey(id ?? ''),
    queryFn: () => tenantSession.client.get<IncompleteOrderView>(`/orders/incomplete/${id ?? ''}`),
    enabled: id !== null,
  });
}

/** DELETE /orders/incomplete/:id (বাদ দিন). */
export function useDismissIncomplete() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      tenantSession.client.request<{ ok: true }>(`/orders/incomplete/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: INCOMPLETE_LIST_KEY });
      void queryClient.invalidateQueries({ queryKey: HOME_QUERY_KEY });
    },
  });
}
