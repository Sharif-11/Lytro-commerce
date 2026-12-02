import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SamplePreviewLink } from '@lytronix/validators';
import { ME_QUERY_KEY } from '@/api/me';
import { SAMPLE_PREVIEW_REFRESH_MS } from '@/lib/sample-preview';
import { tenantSession } from '@/session/tenant-session';

/** The preview link's read, one per shop (the shop picker can switch shops without a reload). */
export const samplePreviewQueryKey = (slug: string) => ['samples', 'preview', slug] as const;

/**
 * POST /samples/preview (ONBOARDING-FLOW-DESIGN §7.2): the short-lived link that opens the shop's own pages as its
 * seller's preview, with the sample products. Asked for again well before it ends, and when the person comes back to
 * the tab, so the link শপটা দেখুন opens is always good; only while the shop still shows its samples.
 */
export function useSamplePreviewLink(slug: string, enabled: boolean) {
  return useQuery({
    queryKey: samplePreviewQueryKey(slug),
    queryFn: () => tenantSession.client.post<SamplePreviewLink>('/samples/preview'),
    enabled,
    staleTime: SAMPLE_PREVIEW_REFRESH_MS,
    refetchInterval: SAMPLE_PREVIEW_REFRESH_MS,
  });
}

/** DELETE /samples: স্যাম্পল প্রোডাক্ট সরান, for good. /me then says so, and every card and link follows it. */
export function useRemoveSamples(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => tenantSession.client.delete<{ ok: true }>('/samples'),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
      queryClient.removeQueries({ queryKey: samplePreviewQueryKey(slug) });
    },
  });
}
