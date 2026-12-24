import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Permission, type OverQuotaSettingsInput } from '@lytronix/validators';
import { BALANCE_QUERY_KEY, LEDGER_QUERY_KEY } from '@/api/balance';
import { HOME_QUERY_KEY } from '@/api/home';
import { STORAGE_QUERY_KEY } from '@/api/media';
import { USAGE_QUERY_KEY } from '@/api/usage';
import { tenantSession } from '@/session/tenant-session';
import { allows } from '@/shell/hubs';
import { useShell } from '@/shell/shell-context';
import type { MediaDetail } from '@/types/media';
import type { Order } from '@/types/orders';
import type { OverQuotaView, UnlockedOrders } from '@/types/over-quota';
import { useOrderChanged } from './orders';

// OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22): past a plan's limits. Anyone who reads the orders reads
// where the month stands; spending the shop's credits is for whoever may manage its balance (OQ-15), as the server says
// in `canPay`.

export const OVER_QUOTA_QUERY_KEY = ['over-quota'] as const;

/** GET /over-quota (OQ-8, OQ-12, OQ-14): the month's orders, the locked count, the rates, the credits, the switches. */
export function useOverQuota(options: { enabled?: boolean } = {}) {
  const { viewer } = useShell();
  return useQuery({
    queryKey: OVER_QUOTA_QUERY_KEY,
    queryFn: () => tenantSession.client.get<OverQuotaView>('/over-quota'),
    enabled: (options.enabled ?? true) && allows(viewer, [Permission.OrdersRead]),
  });
}

/** After credits were spent: the summary, the credits, the statement, Home and the usage are read again. */
function useSpent(): () => void {
  const queryClient = useQueryClient();
  return () => {
    for (const queryKey of [
      OVER_QUOTA_QUERY_KEY,
      BALANCE_QUERY_KEY,
      LEDGER_QUERY_KEY,
      HOME_QUERY_KEY,
      USAGE_QUERY_KEY,
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
}

/** The credits spent past a limit (a product, a photo, a staff member): read again wherever they show. */
export function useLimitSpent(): () => void {
  const spent = useSpent();
  const queryClient = useQueryClient();
  return () => {
    spent();
    void queryClient.invalidateQueries({ queryKey: STORAGE_QUERY_KEY });
  };
}

/** PUT /over-quota/settings (OQ-8, OQ-S4): the auto-unlock switch and the storage sheet's ask-once switch. */
export function useSetOverQuota() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: OverQuotaSettingsInput) =>
      tenantSession.client.put<OverQuotaView>('/over-quota/settings', body),
    onSuccess: (view) => {
      queryClient.setQueryData(OVER_QUOTA_QUERY_KEY, view);
    },
  });
}

/** POST /orders/:id/unlock (OQ-3, OQ-4): one locked order opened at once for its credits. */
export function useUnlockOrder(id: string) {
  const changed = useOrderChanged(false);
  const spent = useSpent();
  return useMutation({
    mutationFn: () => tenantSession.client.post<Order>(`/orders/${id}/unlock`, {}),
    onSuccess: (order) => {
      changed(order);
      spent();
    },
    // Credits spent elsewhere, or the order opened or cancelled meanwhile: what the card says is read again.
    onError: spent,
  });
}

/** POST /orders/unlock-all (OQ-12): every locked order opened, for the credits the seller saw. */
export function useUnlockAll() {
  const changed = useOrderChanged(false);
  const spent = useSpent();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { credits: number }) =>
      tenantSession.client.post<UnlockedOrders>('/orders/unlock-all', body),
    onSuccess: () => {
      changed();
      spent();
      // Each opened order's own page reads again.
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
    // Credits short, or the total grew with a new locked order (409 OverLimitAmountChanged): the dialog's figures are
    // read again, so a second yes is for what it costs now.
    onError: spent,
  });
}

export const BIGGEST_FILES_QUERY_KEY = ['media', 'biggest'] as const;

/** GET /media/biggest (OQ-D9): the shop's files, the biggest first. */
export function useBiggestFiles() {
  return useQuery({
    queryKey: BIGGEST_FILES_QUERY_KEY,
    queryFn: () => tenantSession.client.get<{ media: MediaDetail[] }>('/media/biggest?limit=20'),
  });
}

/** DELETE /media/:id: a file gone from "বড় ফাইলগুলো"; storage, the list and the fee read again. */
export function useDeleteFile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => tenantSession.client.delete<unknown>(`/media/${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: BIGGEST_FILES_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: STORAGE_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: USAGE_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ['billing'] });
    },
  });
}
