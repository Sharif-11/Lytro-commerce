import { useOwnVisitLink } from '@/hooks/use-own-visit-link';
import { useShopAddress } from '@/hooks/use-shop-address';

/**
 * Where "শপটা দেখুন" opens the shop (ONBOARDING-FLOW-DESIGN §7.2, the link card and Home's own-shop card): the shop
 * itself, in a new tab. The sample products (PR B) turn this into the seller's signed preview link; every button that
 * opens the shop for its seller reads it here.
 */
export function useShopPreview(): { href: string } {
  const { url } = useShopAddress();
  // VISIT-COUNTER-PLAN §4: the seller opening their own shop carries the marker, so the visit isn't counted.
  return { href: useOwnVisitLink(url) ?? url };
}
