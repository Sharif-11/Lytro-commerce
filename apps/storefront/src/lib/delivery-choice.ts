import { DeliveryChoice } from '@lytronix/validators/enums';
import type { DeliveryEstimate, DeliveryZoneView } from './api/storefront-api';

// ONBOARDING-FLOW-DESIGN §7.2 (the owner, 2026-11-30): a shopper never picks a district and thana. They write their
// address and choose where it goes -- inside the shop's home area or outside it, the shop's home and fallback zones,
// outside by default. The choice is remembered per device, so every product page, the cart and the checkout price
// delivery the same way; a cookie, so the server's first render already shows that charge.
export const DELIVERY_COOKIE = 'lytro-delivery';
const DELIVERY_COOKIE_MAX_AGE = 60 * 60 * 24 * 180;

export function parseDeliveryChoice(value: string | null | undefined): DeliveryChoice | null {
  return value === DeliveryChoice.Inside || value === DeliveryChoice.Outside ? value : null;
}

export function deliveryCookieValue(choice: DeliveryChoice): string {
  return `${DELIVERY_COOKIE}=${choice}; Path=/; Max-Age=${String(DELIVERY_COOKIE_MAX_AGE)}; SameSite=Lax`;
}

/** One row of ডেলিভারি কোথায়: inside or outside, the zone it names, and whether it is off for what is ordered. */
export interface DeliveryOption {
  choice: DeliveryChoice;
  zone: DeliveryZoneView;
  /** DLV-06, DLV-07: the shop doesn't deliver there, or an item doesn't go there. */
  off: boolean;
  /** DLV-07: off because an item doesn't go there, though the shop does. */
  limited: boolean;
}

/**
 * The two rows the form offers, inside first: the home zone and the fallback. A shop's other zones are not offered (the
 * owner, 2026-11-30); a zone the shop doesn't deliver to, or that an item's own zones leave out (DLV-07), is shown off.
 * `limits` are the items' own zones, each a list (empty: wherever the shop delivers).
 */
export function deliveryOptions(
  zones: readonly DeliveryZoneView[],
  limits: readonly (readonly string[])[] = [],
): DeliveryOption[] {
  const rows: DeliveryOption[] = [];
  for (const [choice, kind] of [
    [DeliveryChoice.Inside, 'home'],
    [DeliveryChoice.Outside, 'fallback'],
  ] as const) {
    const zone = zones.find((each) => each.kind === kind);
    if (!zone) continue;
    const limited = limits.some((ids) => ids.length > 0 && !ids.includes(zone.id));
    rows.push({
      choice,
      zone,
      off: zone.noDelivery || limited,
      limited: limited && !zone.noDelivery,
    });
  }
  return rows;
}

/** The choice a form opens on: the remembered one while it is open, else outside, else inside; null with neither. */
export function openingChoice(
  options: readonly DeliveryOption[],
  remembered: DeliveryChoice | null,
): DeliveryChoice | null {
  const open = (choice: DeliveryChoice) =>
    options.some((option) => option.choice === choice && !option.off);
  if (remembered !== null && open(remembered)) return remembered;
  if (open(DeliveryChoice.Outside)) return DeliveryChoice.Outside;
  if (open(DeliveryChoice.Inside)) return DeliveryChoice.Inside;
  return null;
}

/** The delivery a page shows for the choice on it: its charge, its zone, and whether it can't go there. */
export interface DeliveryShown {
  charge: number | null;
  zone: DeliveryZoneView | null;
  undeliverable: boolean;
}

/**
 * The owner, 2026-12-19: a switch between inside and outside shows its own charge at once, before a design is picked or
 * while the server works the new charge out. The server's answer wins as soon as it is for the choice on the page (it
 * can add a weight's charge); until then the chosen zone's own charge stands in.
 */
export function deliveryShown(
  options: readonly DeliveryOption[],
  delivery: DeliveryChoice | null,
  estimate: DeliveryEstimate | null,
  settled: boolean,
): DeliveryShown {
  if (delivery === null) return { charge: null, zone: null, undeliverable: false };
  const option = options.find((each) => each.choice === delivery) ?? null;
  const answered =
    estimate !== null &&
    settled &&
    (option === null || estimate.zone === null || estimate.zone.id === option.zone.id);
  if (answered) {
    return {
      charge:
        estimate.deliverable && estimate.deliveryCharge !== null
          ? Number(estimate.deliveryCharge)
          : null,
      zone: estimate.zone,
      undeliverable: !estimate.deliverable,
    };
  }
  if (option === null) return { charge: null, zone: null, undeliverable: false };
  return {
    // QD-7, OD-7: free wherever it goes, so another area's own charge is free as well.
    charge: option.off ? null : estimate?.freeDelivery === true ? 0 : Number(option.zone.charge),
    zone: option.zone,
    undeliverable: option.off,
  };
}
