import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  FacebookDraftView,
  FacebookImportEstimateView,
  FacebookImportPageView,
  FacebookImportPeriod,
  FacebookImportRunView,
  FacebookProductMarks,
  FacebookSkippedView,
  FacebookUndoPreview,
  FacebookUndoResult,
} from '@lytronix/validators';
import { tenantSession } from '@/session/tenant-session';
import { PRODUCTS_QUERY_KEY } from './catalogue';

export const FACEBOOK_IMPORT_QUERY_KEY = ['facebook-import'] as const;

// FC-21: while an import runs, its card reads again this often.
const RUNNING_POLL_MS = 3000;

/** FACEBOOK-CONNECT-PLAN FC-20, FC-26: the import card -- the page, the AI's terms, the open or latest import. */
export function useFacebookImport(enabled = true) {
  return useQuery({
    queryKey: FACEBOOK_IMPORT_QUERY_KEY,
    enabled,
    queryFn: () => tenantSession.client.get<FacebookImportPageView>('/facebook-import'),
    refetchInterval: (query) =>
      query.state.data?.current?.status === 'running' ? RUNNING_POLL_MS : false,
  });
}

/** FC-20, FC-65: what an import of this period would bring and cost. */
export function useFacebookImportEstimate(periodDays: FacebookImportPeriod, enabled: boolean) {
  return useQuery({
    queryKey: [...FACEBOOK_IMPORT_QUERY_KEY, 'estimate', periodDays],
    enabled,
    staleTime: 60_000,
    queryFn: () =>
      tenantSession.client.get<FacebookImportEstimateView>(
        `/facebook-import/estimate?periodDays=${String(periodDays)}`,
      ),
  });
}

function useRefresh() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: FACEBOOK_IMPORT_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: PRODUCTS_QUERY_KEY });
  };
}

/** FC-20: start an import. */
export function useStartFacebookImport() {
  const refresh = useRefresh();
  return useMutation({
    // OQ-P3: `overLimit`, the seller's yes on the import's one total past the plan.
    mutationFn: (input: {
      periodDays: FacebookImportPeriod;
      autoPublish: boolean;
      overLimit?: { credits: number };
    }) => tenantSession.client.post<FacebookImportRunView>('/facebook-import', input),
    onSuccess: refresh,
  });
}

/** FC-32, FC-64: "আবার শুরু", or the rest without the AI. */
export function useContinueFacebookImport() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ runId, withoutAi }: { runId: string; withoutAi: boolean }) =>
      tenantSession.client.post<FacebookImportRunView>(
        `/facebook-import/runs/${runId}/${withoutAi ? 'without-ai' : 'resume'}`,
      ),
    onSuccess: refresh,
  });
}

/** FC-26, FC-67: one import, for its summary opened from the balance list. */
export function useFacebookImportRun(runId: string | null) {
  return useQuery({
    queryKey: [...FACEBOOK_IMPORT_QUERY_KEY, 'run', runId],
    enabled: runId !== null,
    queryFn: () =>
      tenantSession.client.get<FacebookImportRunView>(`/facebook-import/runs/${runId ?? ''}`),
  });
}

/** FC-27: the drafts waiting for a price. */
export function useFacebookDrafts() {
  return useQuery({
    queryKey: [...FACEBOOK_IMPORT_QUERY_KEY, 'drafts'],
    queryFn: () => tenantSession.client.get<FacebookDraftView[]>('/facebook-import/drafts'),
  });
}

/** FC-27: a draft given its price and name. */
export function usePriceFacebookDraft() {
  const refresh = useRefresh();
  return useMutation({
    // OQ-P1, OQ-P3: past the plan, the seller's yes on the product's sheet.
    mutationFn: ({
      postId,
      price,
      name,
      overLimit,
    }: {
      postId: string;
      price: number;
      name: string;
      overLimit?: { credits: number };
    }) =>
      tenantSession.client.post<{ productId: string }>(
        `/facebook-import/posts/${encodeURIComponent(postId)}/price`,
        { price, name, ...(overLimit ? { overLimit } : {}) },
      ),
    onSuccess: refresh,
  });
}

/** FC-22: the posts an import left out. */
export function useFacebookSkipped(runId: string | null) {
  return useQuery({
    queryKey: [...FACEBOOK_IMPORT_QUERY_KEY, 'skipped', runId],
    enabled: runId !== null,
    queryFn: () =>
      tenantSession.client.get<FacebookSkippedView[]>(
        `/facebook-import/runs/${runId ?? ''}/skipped`,
      ),
  });
}

/** FC-22: "এটা প্রোডাক্ট". */
export function useBringInFacebookPost() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (postId: string) =>
      tenantSession.client.post<{ ok: true }>(
        `/facebook-import/posts/${encodeURIComponent(postId)}/product`,
      ),
    onSuccess: refresh,
  });
}

/** FC-28: what an undo will do. */
export function useFacebookUndoPreview(runId: string | null) {
  return useQuery({
    queryKey: [...FACEBOOK_IMPORT_QUERY_KEY, 'undo', runId],
    enabled: runId !== null,
    queryFn: () =>
      tenantSession.client.get<FacebookUndoPreview>(`/facebook-import/runs/${runId ?? ''}/undo`),
  });
}

/** FC-28: the undo itself. */
export function useUndoFacebookImport() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (runId: string) =>
      tenantSession.client.post<FacebookUndoResult>(`/facebook-import/runs/${runId}/undo`),
    onSuccess: refresh,
  });
}

/** FC-35: the products that came from the page. */
export function useFacebookProductIds() {
  return useQuery({
    queryKey: [...FACEBOOK_IMPORT_QUERY_KEY, 'products'],
    queryFn: async () =>
      new Set(
        (await tenantSession.client.get<{ productIds: string[] }>('/facebook-import/products'))
          .productIds,
      ),
  });
}

/** FC-37: a product's "AI-এর সাজেশন" fields. */
export function useFacebookProductMarks(productId: string | null) {
  return useQuery({
    queryKey: [...FACEBOOK_IMPORT_QUERY_KEY, 'marks', productId],
    enabled: productId !== null,
    queryFn: () =>
      tenantSession.client.get<FacebookProductMarks>(
        `/facebook-import/products/${productId ?? ''}`,
      ),
  });
}
