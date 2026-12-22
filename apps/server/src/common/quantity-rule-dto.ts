import { z } from 'zod';
import { QuantityRuleKind } from '@lytronix/validators';

// QUANTITY-DISCOUNT-DESIGN QD-12, QD-35: the rule and an order's copy of it as the routes return them (read shapes, so
// kept with the server's DTOs; what a request takes is in packages/validators).

/** QD-35: the rule as every read returns it (dashboard, app, storefront, the public API). */
export const quantityRuleReadSchema = z.object({
  minQuantity: z.int(),
  kind: z.enum(QuantityRuleKind),
  amount: z.int().nullable(),
});

/** QD-12, QD-35: an order's (or an estimate's) copy of a rule, as the routes return it. */
export const orderQuantityRuleSchema = z.object({
  productId: z.string(),
  productName: z.string(),
  minQuantity: z.int(),
  kind: z.enum(QuantityRuleKind),
  amount: z.int().nullable(),
  stockUnit: z.string(),
  pieces: z.string(),
  cut: z.string(),
  met: z.boolean(),
  removed: z.boolean(),
});
