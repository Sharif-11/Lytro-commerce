import type { Locations, ShopperAddress } from '../api/storefront-api';
import type { Language } from '../i18n/words';

/** A signed-in shopper's saved address as the checkout offers it: its label, and the whole address as one line. */
export interface CheckoutAddress {
  id: string;
  label: string;
  line: string;
  isDefault: boolean;
}

/**
 * ONBOARDING-FLOW-DESIGN §7.2: the checkout has one address box and no district or thana, so a saved address fills it as
 * one line -- its own text, then its thana and district when it was saved with them (CUS-06), in the shopper's language.
 */
export function checkoutAddresses(
  addresses: readonly ShopperAddress[],
  locations: Locations | null,
  language: Language,
): CheckoutAddress[] {
  const named = (place: { nameBn: string; nameEn: string }): string =>
    language === 'bn' ? place.nameBn : place.nameEn;
  return addresses.map((saved) => {
    const zilla =
      saved.location === null
        ? undefined
        : locations?.zillas.find((each) => each.id === saved.location?.zillaId);
    const line = [
      saved.deliveryAddress.trim(),
      saved.location ? named(saved.location) : null,
      zilla ? named(zilla) : null,
    ]
      .filter((part): part is string => part !== null && part !== '')
      .join(', ');
    return { id: saved.id, label: saved.label, line, isDefault: saved.isDefault };
  });
}
