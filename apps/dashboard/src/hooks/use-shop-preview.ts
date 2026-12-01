import { useSamplePreviewLink } from '@/api/samples';
import { useShopAddress } from '@/hooks/use-shop-address';
import { samplePreviewHref } from '@/lib/sample-preview';
import { useShell } from '@/shell/shell-context';

/**
 * Where "শপটা দেখুন" opens the shop (ONBOARDING-FLOW-DESIGN §7.2, the link card and Home's own-shop card), in a new tab:
 * while the shop still shows its sample products, the seller's own signed preview of it (only they see the samples);
 * otherwise, and while that link is on its way, the shop itself. Every button that opens the shop for its seller reads
 * it here.
 */
export function useShopPreview(): { href: string } {
  const { url } = useShopAddress();
  const { slug, tenant } = useShell();
  const samples = tenant.sampleProducts === true;
  const link = useSamplePreviewLink(slug, samples);
  return { href: samples && link.data ? samplePreviewHref(url, link.data.token) : url };
}
