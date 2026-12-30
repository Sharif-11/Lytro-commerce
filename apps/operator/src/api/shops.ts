import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdjustBalanceInput,
  DeleteShopDataInput,
  ExtendPlanInput,
  NewShopCapInput,
  OperatorShopLink,
  OperatorShopLinkChangeInput,
  OperatorShopLinkCheck,
  OperatorShopRenameInput,
  OwnerResetInput,
  SalesBucket,
  SetPlanLimitOverrideInput,
  RestoreTrustInput,
  SuspendTenantInput,
  TenantSort,
  TenantState,
  UndoReasonInput,
  VisitFilter,
} from '@lytronix/validators';
import { OPEN_MARKER_PARAM } from '@lytronix/validators';
import { operatorSession } from '@/session/operator-session';
import type {
  CredentialUsePage,
  LedgerEntry,
  OperatorShop,
  PlanLimitOverride,
  QueuedPayment,
  ShopAddons,
  ShopTrust,
  TenantSummaryPage,
} from '@/types/operator';
import type {
  PlanExtension,
  ShopErrorPage,
  ShopFailedSmsLists,
  ShopFigures,
  ShopSales,
  ShopVisits,
} from '@/types/shop-figures';
import type { CourierKeyUsePage } from '@/types/couriers';
import type { AuditPage } from '@/types/records';

// api/plans.ts's assignment refreshes these too.
export const SHOPS_QUERY_KEY = ['operator', 'tenants'] as const;
const PAGE_SIZE = 20;

const shopKey = (id: string) => [...SHOPS_QUERY_KEY, 'one', id] as const;

/** ADM-02, D8-7: what the list is narrowed to and in which order; each page keeps its own keyset. */
export interface ShopFilters {
  state?: TenantState;
  planId?: string;
  sort?: TenantSort;
  /** VISIT-COUNTER-PLAN VC-10: shops with visits in the last 7 days, or without. */
  visits?: VisitFilter;
}

/** GET /operator/tenants is cursor-paginated (never OFFSET); each query or filter change starts a fresh list. */
export function useSearchShops(query: string, filters: ShopFilters = {}) {
  return useInfiniteQuery({
    queryKey: [...SHOPS_QUERY_KEY, 'search', query, filters],
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams();
      if (query) params.set('query', query);
      if (filters.state) params.set('state', filters.state);
      if (filters.planId) params.set('planId', filters.planId);
      if (filters.sort) params.set('sort', filters.sort);
      if (filters.visits) params.set('visits', filters.visits);
      params.set('limit', String(PAGE_SIZE));
      if (pageParam) params.set('cursor', pageParam);
      return operatorSession.client.get<TenantSummaryPage>(
        `/operator/tenants?${params.toString()}`,
      );
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}

/** One shop's page: its plan's version, who suspended it and why, its payment page, the new-shop cap. */
export function useShop(id: string, enabled = true) {
  return useQuery({
    queryKey: shopKey(id),
    queryFn: () => operatorSession.client.get<OperatorShop>(`/operator/tenants/${id}`),
    enabled: enabled && id !== '',
  });
}

/** VISIT-COUNTER-PLAN VC-10: its storefront's last 14 days of visits, today's live. */
export function useShopVisits(id: string) {
  return useQuery({
    queryKey: [...shopKey(id), 'visits'],
    queryFn: () => operatorSession.client.get<ShopVisits>(`/operator/tenants/${id}/visits`),
  });
}

// The marker is good for 10 minutes; asked again every 5, so the link on screen always carries a live one.
const MARKER_REFRESH_MS = 5 * 60_000;

/**
 * VISIT-COUNTER-PLAN §4: the link that opens the shop carries a one-time marker, so the operator's visit isn't counted
 * on a shop's own domain, which the console's parent-domain marker doesn't reach. Plain until the marker is there.
 */
export function useShopOpenLink(id: string, url: string): string {
  const marker = useQuery({
    queryKey: [...shopKey(id), 'open-marker'],
    queryFn: () =>
      operatorSession.client.get<{ marker: string }>(`/operator/tenants/${id}/open-marker`),
    staleTime: MARKER_REFRESH_MS,
    refetchInterval: MARKER_REFRESH_MS,
    retry: false,
  });
  const token = marker.data?.marker;
  if (!token) return url;
  const link = new URL(url);
  link.searchParams.set(OPEN_MARKER_PARAM, token);
  return link.toString();
}

/** Its running add-ons and packs, and each limit as its plan, override and add-ons make it. */
export function useShopAddons(id: string) {
  return useQuery({
    queryKey: [...shopKey(id), 'addons'],
    queryFn: () => operatorSession.client.get<ShopAddons>(`/operator/tenants/${id}/addons`),
  });
}

/** SEC-11: its stored gateway keys' uses, newest first, never the keys. */
export function useCredentialUses(id: string, page: number, limit: number) {
  return useQuery({
    queryKey: [...shopKey(id), 'credential-uses', page, limit],
    queryFn: () =>
      operatorSession.client.get<CredentialUsePage>(
        `/operator/tenants/${id}/gateway-credential-uses?page=${String(page)}&limit=${String(limit)}`,
      ),
  });
}

/**
 * SEC-11 (Slice 9.7's export, its button Slice 9.9's): every use of a shop's stored courier, gateway and Meta keys over
 * whole Dhaka days, both included, as the server's CSV, named as the server names it.
 */
export async function credentialUsesCsv(
  id: string,
  dateFrom: string,
  dateTo: string,
): Promise<{ name: string; file: Blob }> {
  const file = await operatorSession.client.file(
    `/operator/tenants/${id}/credential-uses.csv?dateFrom=${dateFrom}&dateTo=${dateTo}`,
  );
  return { name: `credential-uses-${dateFrom}-to-${dateTo}.csv`, file };
}

function useShopWrite<Input extends { shopId: string }, Answer>(
  write: (input: Input) => Promise<Answer>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SHOPS_QUERY_KEY });
    },
  });
}

/** LIF-24: suspension for cause, with the reason the seller will be shown. */
export function useSuspendShop() {
  return useShopWrite(({ shopId, ...input }: SuspendTenantInput & { shopId: string }) =>
    operatorSession.client.post<{ ok: true }>(`/operator/tenants/${shopId}/suspend`, input),
  );
}

/** LIF-24: the suspension lifted, with the reason that goes on both logs. */
export function useRestoreShop() {
  return useShopWrite(({ shopId, ...input }: UndoReasonInput & { shopId: string }) =>
    operatorSession.client.post<{ ok: true }>(`/operator/tenants/${shopId}/restore`, input),
  );
}

/** BAL-12: a correction on a shop's balance, positive or negative, always with a reason. */
export function useAdjustBalance() {
  return useShopWrite(({ shopId, ...input }: AdjustBalanceInput & { shopId: string }) =>
    operatorSession.client.post<LedgerEntry>(`/operator/tenants/${shopId}/balance-adjust`, input),
  );
}

/** TVR-03: the payment page alone, apart from suspending the whole shop. */
export function useSuspendPage() {
  return useShopWrite(({ shopId, ...input }: SuspendTenantInput & { shopId: string }) =>
    operatorSession.client.post<{ ok: true }>(
      `/operator/tenants/${shopId}/payment-page/suspend`,
      input,
    ),
  );
}

export function useRestorePage() {
  return useShopWrite(({ shopId, ...input }: UndoReasonInput & { shopId: string }) =>
    operatorSession.client.post<{ ok: true }>(
      `/operator/tenants/${shopId}/payment-page/restore`,
      input,
    ),
  );
}

/** TVR-04: on, off, or null for what the shop's kind says; with the reason. */
export function useSetNewShopCap() {
  return useShopWrite(({ shopId, ...input }: NewShopCapInput & { shopId: string }) =>
    operatorSession.client.post<{ ok: true }>(`/operator/tenants/${shopId}/new-shop-cap`, input),
  );
}

/** PLN-11: the limit overrides a shop carries over its plan. */
export function useLimitOverrides(id: string) {
  return useQuery({
    queryKey: [...shopKey(id), 'limit-overrides'],
    queryFn: () =>
      operatorSession.client.get<PlanLimitOverride[]>(`/operator/tenants/${id}/limit-overrides`),
  });
}

export function useSetLimitOverride() {
  return useShopWrite(({ shopId, ...input }: SetPlanLimitOverrideInput & { shopId: string }) =>
    operatorSession.client.post<PlanLimitOverride>(
      `/operator/tenants/${shopId}/limit-overrides`,
      input,
    ),
  );
}

/** The DELETE carries its reason in the body, as the dashboard's push unsubscribe carries its endpoint. */
export function useRemoveLimitOverride() {
  return useShopWrite(
    ({ shopId, limitKey, ...input }: UndoReasonInput & { shopId: string; limitKey: string }) =>
      operatorSession.client.request<{ ok: true }>(
        `/operator/tenants/${shopId}/limit-overrides/${limitKey}`,
        { method: 'DELETE', body: JSON.stringify(input) },
      ),
  );
}

/** ADM-03 (Slice 8.2): the figures the shop page opens with, read inside the shop. */
export function useShopFigures(id: string) {
  return useQuery({
    queryKey: [...shopKey(id), 'figures'],
    queryFn: () => operatorSession.client.get<ShopFigures>(`/operator/tenants/${id}/figures`),
  });
}

/** D8-23, D8-25: the shop's kept server faults, newest first, a page at a time; loaded when its card is opened. */
export function useShopErrors(id: string) {
  return useInfiniteQuery({
    queryKey: [...shopKey(id), 'errors'],
    queryFn: ({ pageParam }) =>
      operatorSession.client.get<ShopErrorPage>(
        `/operator/tenants/${id}/errors${pageParam === undefined ? '' : `?before=${String(pageParam)}`}`,
      ),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (lastPage) => lastPage.nextBefore ?? undefined,
  });
}

/** D8-30: the SMS that didn't go, the shop's own and Lytro's own to it. */
export function useShopFailedSms(id: string) {
  return useQuery({
    queryKey: [...shopKey(id), 'failed-sms'],
    queryFn: () =>
      operatorSession.client.get<ShopFailedSmsLists>(`/operator/tenants/${id}/failed-sms`),
  });
}

/** D8-26: the courier calls that failed or the courier refused, from the courier key log. */
export function useShopFailedCourierCalls(id: string) {
  return useQuery({
    queryKey: [...shopKey(id), 'failed-courier-calls'],
    queryFn: () =>
      operatorSession.client.get<CourierKeyUsePage>(
        `/operator/tenants/${id}/courier-credential-uses?failed=true&page=1&limit=20`,
      ),
  });
}

/** D8-28: the shop's payments to Lytro waiting in the queue. */
export function useShopPaymentsWaiting(id: string) {
  return useQuery({
    queryKey: [...shopKey(id), 'payments-waiting'],
    queryFn: () =>
      operatorSession.client.get<QueuedPayment[]>(`/operator/tenants/${id}/payments-waiting`),
  });
}

/** STA-01: the shop's own sales in a period, as its Sales page reads them, split by week or month. */
export function useShopSales(
  id: string,
  period: { dateFrom: string; dateTo: string; bucket: SalesBucket },
) {
  return useQuery({
    queryKey: [...shopKey(id), 'sales', period],
    queryFn: () => {
      const params = new URLSearchParams(period);
      return operatorSession.client.get<ShopSales>(
        `/operator/tenants/${id}/sales?${params.toString()}`,
      );
    },
  });
}

/** ADM-08: the last few platform audit entries on this shop. */
export function useShopAudit(id: string, limit: number) {
  return useQuery({
    queryKey: [...shopKey(id), 'audit', limit],
    queryFn: () =>
      operatorSession.client.get<AuditPage>(
        `/operator/audit?tenantId=${id}&limit=${String(limit)}`,
      ),
  });
}

/** TRUST-FIRST-PAYMENTS TF-D6: whether the shop's plan and add-on payments turn on at their TrxID. */
export function useShopTrust(id: string) {
  return useQuery({
    queryKey: [...shopKey(id), 'trust-first'],
    queryFn: () => operatorSession.client.get<ShopTrust>(`/operator/tenants/${id}/trust-first`),
  });
}

/** TF-D7: trust first turned back on for the shop, with a reason for the platform audit. */
export function useRestoreTrust() {
  return useShopWrite(({ shopId, ...input }: RestoreTrustInput & { shopId: string }) =>
    operatorSession.client.post<ShopTrust>(
      `/operator/tenants/${shopId}/trust-first/restore`,
      input,
    ),
  );
}

/** ADM-04, D8-12: whole days added to the period, free, with a reason. */
export function useExtendPlan() {
  return useShopWrite(({ shopId, ...input }: ExtendPlanInput & { shopId: string }) =>
    operatorSession.client.post<PlanExtension>(`/operator/tenants/${shopId}/extend`, input),
  );
}

/** ADM-04, D8-5: the owner signed out everywhere and a reset code sent to the phone they gave. */
export function useOwnerReset() {
  return useShopWrite(({ shopId, ...input }: OwnerResetInput & { shopId: string }) =>
    operatorSession.client.post<{ phoneChanged: boolean }>(
      `/operator/tenants/${shopId}/owner-reset`,
      input,
    ),
  );
}

/** ADM-13, D8-13: the shop offline at once and its data deleted, its address typed to confirm. */
export function useDeleteShopData() {
  return useShopWrite(({ shopId, ...input }: DeleteShopDataInput & { shopId: string }) =>
    operatorSession.client.post<{ ok: true }>(`/operator/tenants/${shopId}/delete-data`, input),
  );
}

/** SHOP-LINK-CHANGE-DESIGN SLC-16: the shop's name and link, its last change and each old link still working. */
export function useShopLink(id: string) {
  return useQuery({
    queryKey: [...shopKey(id), 'link'],
    queryFn: () => operatorSession.client.get<OperatorShopLink>(`/operator/tenants/${id}/link`),
  });
}

/** SLC-7, SLC-16: whether a typed name's link is free, with the shop holding it when taken; no wait applies. */
export function useShopLinkCheck(id: string, typed: string, enabled: boolean) {
  return useQuery({
    queryKey: [...shopKey(id), 'link-check', typed],
    queryFn: () =>
      operatorSession.client.get<OperatorShopLinkCheck>(
        `/operator/tenants/${id}/link/check?address=${encodeURIComponent(typed)}`,
      ),
    enabled,
    staleTime: 0,
  });
}

/** SLC-16: the shop's link changed from the console, by the seller's rules but not their wait, with a reason. */
export function useChangeShopLink() {
  return useShopWrite(({ shopId, ...input }: OperatorShopLinkChangeInput & { shopId: string }) =>
    operatorSession.client.put<OperatorShopLink>(`/operator/tenants/${shopId}/link`, input),
  );
}

/** SLC-16, SLC-19: the shop renamed, the link its new name makes taken along unless `address` is null. */
export function useRenameShop() {
  return useShopWrite(({ shopId, ...input }: OperatorShopRenameInput & { shopId: string }) =>
    operatorSession.client.put<OperatorShopLink>(`/operator/tenants/${shopId}/name`, input),
  );
}
