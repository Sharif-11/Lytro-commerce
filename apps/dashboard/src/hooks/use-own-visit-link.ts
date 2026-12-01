import { useQuery } from '@tanstack/react-query';
import { OPEN_MARKER_PARAM } from '@lytronix/validators';
import { tenantSession } from '@/session/tenant-session';

// The marker is good for 10 minutes; asked again every 5, so a link on screen always carries a live one.
const MARKER_REFRESH_MS = 5 * 60_000;

/**
 * VISIT-COUNTER-PLAN §4: a link that opens the shop from the dashboard carries a one-time marker, so the seller's own
 * visit isn't counted where the parent-domain marker doesn't reach (a shop's own domain). The storefront takes it out of
 * the address bar at once. Share and copy never carry it -- only the links the seller opens. Without a marker yet, the
 * link is plain.
 */
export function useOwnVisitLink(url: string | null): string | null {
  const marker = useQuery({
    queryKey: ['me', 'open-marker'],
    queryFn: () => tenantSession.client.get<{ marker: string }>('/me/open-marker'),
    staleTime: MARKER_REFRESH_MS,
    refetchInterval: MARKER_REFRESH_MS,
    retry: false,
  });
  const token = marker.data?.marker;
  if (url === null || !token) return url;
  try {
    const link = new URL(url);
    link.searchParams.set(OPEN_MARKER_PARAM, token);
    return link.toString();
  } catch {
    return url;
  }
}
