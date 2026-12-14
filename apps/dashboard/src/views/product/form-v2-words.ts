import { useTranslation } from 'react-i18next';
import type { ItemFactor } from '@/lib/product-form-v2';

// The product form v2's words worked out from its rules (the sketch's `pfw-full`).

/** The items' sum in words: "3 ডিজাইন × 3 সাইজ × 2 রং = 18টি" (the sheet's: "… = 18টি আইটেম"). */
export function useFactorsText(): (
  factors: ItemFactor[],
  items: number,
  key?: 'pfwItemsSum' | 'pfwMatrix',
) => string {
  const { t } = useTranslation('shop');
  return (factors, items, key = 'pfwItemsSum') =>
    t(key, {
      count: items,
      factors: factors
        .map((factor) => t(`pfwFactor_${factor.kind}`, { count: factor.count, name: factor.name }))
        .join(' × '),
    });
}
