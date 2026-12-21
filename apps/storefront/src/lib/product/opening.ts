import { cookies } from 'next/headers';
import type { DeliveryChoice } from '@lytronix/validators/enums';
import type { DeliveryEstimate, PublicProduct } from '../api/storefront-api';
import {
  DELIVERY_COOKIE,
  deliveryOptions,
  openingChoice,
  parseDeliveryChoice,
} from '../delivery-choice';
import { type OpenShopPage, storefrontApi } from '../storefront';
import { modifierChoicesOf, openingAddOns } from './picks';
import { quantityRule } from './quantity';
import { VariantChoice } from './variant-choice';

/** What a product or landing page opens with, worked out on the server so the first paint is already right: the
    variant a `?v=` link names, whose design's photo it opens on (LND-06), where it goes -- the shopper's remembered
    inside or outside, else outside (ONBOARDING-FLOW-DESIGN §7.2) -- and the delivery charge there (SFT-20). Nothing is
    picked yet (the owner, 2026-12-21), so the charge is asked for the product's cheapest, as the page itself asks until
    everything is picked. A page for Cloudflare's edge (Slice 9.10, D9-32) is the same for every shopper, so it opens
    outside with no link applied, and the browser applies the link and the remembered choice after its first paint
    (`openInBrowser`). */
export async function productOpening(
  page: OpenShopPage,
  product: PublicProduct,
  v: string | string[] | undefined,
): Promise<{
  linkedVariantId: string | null;
  delivery: DeliveryChoice | null;
  estimate: DeliveryEstimate | null;
  openInBrowser: boolean;
}> {
  const openInBrowser = page.shopper.forEdge === true;
  const linkedVariantId = !openInBrowser && typeof v === 'string' && v.length > 0 ? v : null;
  const remembered = openInBrowser
    ? null
    : parseDeliveryChoice((await cookies()).get(DELIVERY_COOKIE)?.value);
  const delivery = openingChoice(
    deliveryOptions(page.info.deliveryZones, [product.deliveryZoneIds]),
    remembered,
  );
  const variant = new VariantChoice(product.options, product.variants).cheapest();
  const groups = product.modifierGroups;
  const estimate = variant
    ? await storefrontApi
        .estimate(page.shop, page.shopper, {
          items: [
            {
              variantId: variant.id,
              quantity: quantityRule(product.stockUnit, product.sharedStock).first,
              // Every add-on group named empty: one left out could take its defaults, which nobody ticked.
              ...(groups.length > 0
                ? { modifiers: modifierChoicesOf(groups, openingAddOns(groups)) }
                : {}),
            },
          ],
          ...(delivery === null ? {} : { deliveryChoice: delivery }),
        })
        .catch(() => null)
    : null;
  return { linkedVariantId, delivery, estimate, openInBrowser };
}
