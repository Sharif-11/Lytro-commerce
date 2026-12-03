import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  MetaConnectFinishInput,
  MetaConnectPageView,
  UpdateAdTrackingInput,
} from '@lytronix/validators';
import { tenantSession } from '@/session/tenant-session';
import type { AdTracking, CatalogFeed } from '@/types/meta';

export const AD_TRACKING_QUERY_KEY = ['ad-tracking'] as const;
export const CATALOG_FEED_QUERY_KEY = ['catalog-feed'] as const;

/** LND-17: the Meta Pixel ID, and whether a Conversions API token is set. */
export function useAdTracking() {
  return useQuery({
    queryKey: AD_TRACKING_QUERY_KEY,
    queryFn: () => tenantSession.client.get<AdTracking>('/ad-tracking'),
  });
}

/** LND-15 to LND-17: the pixel (null disconnects it) and the token (left out keeps it, null removes it). */
export function useSaveAdTracking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateAdTrackingInput) =>
      tenantSession.client.put<AdTracking>('/ad-tracking', input),
    onSuccess: (data) => {
      queryClient.setQueryData(AD_TRACKING_QUERY_KEY, data);
    },
  });
}

/** FED-01: the shop's catalog feed link. */
export function useCatalogFeed() {
  return useQuery({
    queryKey: CATALOG_FEED_QUERY_KEY,
    queryFn: () => tenantSession.client.get<CatalogFeed>('/catalog-feed'),
  });
}

/** FED-05: a new feed link; the old one stops working at once. */
export function useRegenerateFeed() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => tenantSession.client.post<CatalogFeed>('/catalog-feed/regenerate'),
    onSuccess: (data) => {
      queryClient.setQueryData(CATALOG_FEED_QUERY_KEY, data);
    },
  });
}

export const META_CONNECTION_QUERY_KEY = ['meta-connection'] as const;

/** FACEBOOK-CONNECT-PLAN FC-1, FC-8: whether Facebook connect is offered, and the shop's connection. */
export function useMetaConnection() {
  return useQuery({
    queryKey: META_CONNECTION_QUERY_KEY,
    queryFn: () => tenantSession.client.get<MetaConnectPageView>('/meta-connection'),
  });
}

/** FC-1: the address of Meta's window; the browser goes there and comes back to /auth/meta. */
export function useStartMetaConnect() {
  return useMutation({
    mutationFn: () => tenantSession.client.post<{ url: string }>('/meta-connection/start'),
  });
}

/** FC-1 to FC-6: Meta's code and the state handed to the server, which sets everything up. */
export function useFinishMetaConnect() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: MetaConnectFinishInput) =>
      tenantSession.client.post<MetaConnectPageView>('/meta-connection/finish', input),
    onSuccess: (data) => {
      queryClient.setQueryData(META_CONNECTION_QUERY_KEY, data);
      void queryClient.invalidateQueries({ queryKey: AD_TRACKING_QUERY_KEY });
    },
  });
}

/** FC-5: the setup steps not done yet, tried again. */
export function useRetryMetaConnect() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => tenantSession.client.post<MetaConnectPageView>('/meta-connection/retry'),
    onSuccess: (data) => {
      queryClient.setQueryData(META_CONNECTION_QUERY_KEY, data);
    },
  });
}

/** FC-11: Lytro's key deleted; the Pixel ID and the catalogue feed stay. */
export function useDisconnectMeta() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => tenantSession.client.delete<{ ok: true }>('/meta-connection'),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: META_CONNECTION_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: AD_TRACKING_QUERY_KEY });
    },
  });
}
