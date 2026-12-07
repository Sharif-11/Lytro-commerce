import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import { BillingPaymentState, TutorialsHead, dateField } from '@lytronix/validators';

// BAL-03, BIL-04: submitted payments the operator is still checking.
const beingCheckedSchema = z.object({ count: z.number(), amount: z.string() });

// TENANT-DASHBOARD-DESIGN §7.1: each part is null when the caller may not see it (STF-11).
export const homeViewSchema = z.object({
  products: z.object({ total: z.number(), active: z.number() }).nullable(),
  stock: z
    .object({ low: z.number(), out: z.number(), expiringBatches: z.number(), short: z.number() })
    .nullable(),
  // Slice 4.8b: Home's order figures.
  orders: z
    .object({
      toConfirm: z.number(),
      callsDue: z.number(),
      toShip: z.number(),
      today: z.number(),
      yesterday: z.number(),
      monthSales: z.string(),
    })
    .nullable(),
  balance: z
    .object({
      amount: z.string(),
      low: z.boolean(),
      freeSms: z.object({ used: z.number(), limit: z.number().nullable() }),
    })
    .nullable(),
  topUpsBeingChecked: beingCheckedSchema.nullable(),
  paymentsBeingChecked: beingCheckedSchema.nullable(),
  paymentsToVerify: z.number().int().nullable(),
  // BIL-19: the rejected or lapsed payment to act on, if any.
  paymentNeedingYou: z
    .object({
      id: z.string(),
      kind: z.string(),
      amount: z.string(),
      state: z.enum(BillingPaymentState),
      // TRUST-FIRST-PAYMENTS: it was on before its check, so its rejection put the shop back.
      trusted: z.boolean(),
    })
    .nullable(),
  staffWithoutPassword: z.number().nullable(),
  fastSpendAlertedAt: dateField().nullable(),
  // SUP-01: the owner's set-up checklist, as far as the server can tell it.
  checklist: z
    .object({
      deliveryCharges: z.object({
        area: z.object({ en: z.string(), bn: z.string() }),
        inside: z.string(),
        outside: z.string(),
      }),
      firstProduct: z.boolean(),
      logo: z.boolean(),
      linkShared: z.boolean(),
      wallet: z.boolean(),
      smsEvents: z.boolean(),
      listenerPhone: z.boolean(),
      apiKey: z.boolean(),
      whatsapp: z.boolean(),
      whatsappOffer: z.string().max(30).nullable(),
      ownerPhone: z.boolean(),
    })
    .nullable(),
  // §7.49a: the set-up card's videos, for the owner.
  tutorialsHead: z.enum(TutorialsHead).nullable(),
});
export class HomeViewDto extends createZodDto(homeViewSchema) {}
