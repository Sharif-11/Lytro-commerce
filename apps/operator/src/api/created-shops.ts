import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError } from '@lytronix/api-client';
import type { CreatedShopCreateInput } from '@lytronix/validators';
import { operatorSession } from '@/session/operator-session';
import type { CreatedShop, CreatedShopOptions, Handover, SetupLink } from '@/types/created-shops';
import { SHOPS_QUERY_KEY } from './shops';

// OPERATOR-CREATED-SHOPS-PLAN: the shops Lytro creates for a seller, sets up, and hands over.
const CREATED_KEY = ['operator', 'created-shops'] as const;

export function useCreatedShops() {
  return useQuery({
    queryKey: [...CREATED_KEY, 'list'],
    queryFn: async () =>
      (await operatorSession.client.get<{ shops: CreatedShop[] }>('/operator/created-shops')).shops,
  });
}

export function useCreatedShopOptions(enabled: boolean) {
  return useQuery({
    queryKey: [...CREATED_KEY, 'options'],
    enabled,
    queryFn: () =>
      operatorSession.client.get<CreatedShopOptions>('/operator/created-shops/options'),
  });
}

/** The shop page's card: null for a shop its owner signed up for themselves. */
export function useCreatedShop(id: string) {
  return useQuery({
    queryKey: [...CREATED_KEY, 'one', id],
    retry: false,
    queryFn: async (): Promise<CreatedShop | null> => {
      try {
        return await operatorSession.client.get<CreatedShop>(`/operator/created-shops/${id}`);
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 404) return null;
        throw error;
      }
    },
  });
}

export function useCreateShop() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatedShopCreateInput) =>
      operatorSession.client.post<CreatedShop>('/operator/created-shops', input),
    onSuccess: () => {
      void queries.invalidateQueries({ queryKey: CREATED_KEY });
      void queries.invalidateQueries({ queryKey: SHOPS_QUERY_KEY });
    },
  });
}

export function useSetupLink() {
  return useMutation({
    mutationFn: (id: string) =>
      operatorSession.client.post<SetupLink>(`/operator/created-shops/${id}/setup-link`, {}),
  });
}

/** CS-7, CS-13: the temporary password; `phone` only for a shop created without its seller's phone (step 1). */
export function useHandover() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: ({ id, phone }: { id: string; phone?: string }) =>
      operatorSession.client.post<Handover>(
        `/operator/created-shops/${id}/handover`,
        phone === undefined ? {} : { phone },
      ),
    onSuccess: () => {
      void queries.invalidateQueries({ queryKey: CREATED_KEY });
    },
  });
}

/** CS-13 ("বদলান"): the seller's phone changed before their first sign-in; the password already made stays good. */
export function useChangeSellerPhone() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: ({ id, phone }: { id: string; phone: string }) =>
      operatorSession.client.put<CreatedShop>(`/operator/created-shops/${id}/phone`, { phone }),
    onSuccess: () => {
      void queries.invalidateQueries({ queryKey: CREATED_KEY });
      void queries.invalidateQueries({ queryKey: SHOPS_QUERY_KEY });
    },
  });
}
