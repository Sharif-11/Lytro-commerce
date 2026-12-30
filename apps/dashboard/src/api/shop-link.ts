import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { ShopLinkCheck, ShopLinkView } from '@lytronix/validators';
import { shopOfPath } from '@/session/shop-of-path';
import { tenantSession } from '@/session/tenant-session';
import type { MeResponse } from '@/types/me';
import { ME_QUERY_KEY } from './me';

// SHOP-LINK-CHANGE-DESIGN (approved by the owner 2026-12-29): the shop link card, the live check as a name is typed and
// the change itself.

export const SHOP_LINK_QUERY_KEY = ['shop-link'] as const;
const CHECK_QUERY_KEY = ['shop-link-check'] as const;

const readShopLink = (): Promise<ShopLinkView> =>
  tenantSession.client.get<ShopLinkView>('/shop/link');

/** GET /shop/link (settings:manage, staff too): the link now, whether the viewer is the owner, the wait and old links. */
export function useShopLink(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: SHOP_LINK_QUERY_KEY,
    queryFn: readShopLink,
    enabled: options.enabled ?? true,
  });
}

/** The card read fresh, after a save that took the link along (PATCH /shop-settings answers without the link). */
export function useReadShopLinkNow(): () => Promise<ShopLinkView> {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    const view = await readShopLink();
    queryClient.setQueryData(SHOP_LINK_QUERY_KEY, view);
    return view;
  }, [queryClient]);
}

/**
 * GET /shop/link/check (the owner only): the server's verdict on the link a typed name makes, asked with that link so two
 * spellings of one name share an answer. Only a name that makes a link other than the shop's own is asked about.
 */
export function useShopLinkCheck(slug: string | null) {
  return useQuery({
    queryKey: [...CHECK_QUERY_KEY, slug],
    queryFn: () =>
      tenantSession.client.get<ShopLinkCheck>(
        `/shop/link/check?address=${encodeURIComponent(slug ?? '')}`,
      ),
    enabled: slug !== null,
    staleTime: 30_000,
    retry: false,
  });
}

/** PUT /shop/link (the owner only): the shop's link becomes the one the name makes, or its own old link comes back. */
export function useChangeShopLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (address: string) =>
      tenantSession.client.put<ShopLinkView>('/shop/link', { address }),
    onSuccess: (view) => {
      queryClient.setQueryData(SHOP_LINK_QUERY_KEY, view);
    },
    // A refusal (the wait's 409, a name taken meanwhile on `address`) re-reads the card and asks again.
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: SHOP_LINK_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: CHECK_QUERY_KEY });
    },
  });
}

/**
 * After a change, a take-back or a name saved with its link (SLC-15, TEN-31): the shell takes the shop's new link at once
 * and the page moves to /<new link>/settings/shop in place of the old address; then /me and the card are read again under
 * it. Every verdict asked before is stale (the link left is the shop's own old one now).
 */
export function useFollowShopLink(): (view: ShopLinkView) => Promise<void> {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useCallback(
    async (view: ShopLinkView) => {
      queryClient.setQueryData(SHOP_LINK_QUERY_KEY, view);
      queryClient.removeQueries({ queryKey: CHECK_QUERY_KEY });
      // The shop held is this page's, under its new link: the shell keeps the page while the address follows.
      tenantSession.meStandsFor(shopOfPath(window.location.pathname));
      queryClient.setQueryData<MeResponse>(ME_QUERY_KEY, (me) => {
        const left = me?.tenant?.slug;
        if (!me?.tenant || left === undefined) return me;
        return {
          ...me,
          tenant: { ...me.tenant, slug: view.slug },
          shops: me.shops.map((shop) => (shop.slug === left ? { ...shop, slug: view.slug } : shop)),
        };
      });
      await navigate({ to: '/$shop/settings/shop', params: { shop: view.slug }, replace: true });
      void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: SHOP_LINK_QUERY_KEY });
    },
    [navigate, queryClient],
  );
}
