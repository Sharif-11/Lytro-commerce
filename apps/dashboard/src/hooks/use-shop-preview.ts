import { useSamplePreviewLink } from '@/api/samples';
import { useOwnVisitLink } from '@/hooks/use-own-visit-link';
import { useShopAddress } from '@/hooks/use-shop-address';
import { samplePreviewHref } from '@/lib/sample-preview';
import { useShell } from '@/shell/shell-context';

/**
 * Where "শপটা দেখুন" opens the shop (ONBOARDING-FLOW-DESIGN §7.2, the link card and Home's own-shop card), in a new tab:
 * while the shop still shows its sample products, the seller's own signed preview of it (only they see the samples,
 * and a preview counts no visit); otherwise, and while that link is on its way, the shop itself, carrying the marker
 * that keeps the seller's own visit out of the count (VISIT-COUNTER-PLAN §4). Every button that opens the shop for its
 * seller reads it here.
 */
export function useShopPreview(): { href: string } {
  const { url } = useShopAddress();
  const { slug, tenant } = useShell();
  const samples = tenant.sampleProducts === true;
  const link = useSamplePreviewLink(slug, samples);
  const own = useOwnVisitLink(url) ?? url;
  return { href: samples && link.data ? samplePreviewHref(url, link.data.token) : own };
}
