import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import { OVER_LIMIT_KEYS, OrderStatus, TenantState, dateField } from '@lytronix/validators';
import { SmsLogDto } from './sms.dto';
import { shopUsageSchema } from './usage-response.dto';

// ADM-03 (Phase 8 Slice 8.2): the operator's shop page, the figures it opens with and the lists behind them.
const sinceCountSchema = z.object({ since: dateField(), count: z.number().int() });

export const operatorShopFiguresSchema = z.object({
  // PREPAID-PLAN §10.2: the total and, inside it, the prepaid pot; the top-up pot is the rest.
  balance: z.object({
    amount: z.string(),
    prepaid: z.string(),
    frozen: z.boolean(),
    held: z.string(),
  }),
  usage: shopUsageSchema.pick({ cycleStart: true, cycleEnd: true, metrics: true, payPerUse: true }),
  errors: sinceCountSchema,
  failedSms: z.object({
    since: dateField(),
    shop: z.object({ failed: z.number().int(), blocked: z.number().int() }),
    lytro: z.number().int(),
  }),
  failedCourierCalls: sinceCountSchema,
  signIns: z
    .object({
      userId: z.string(),
      name: z.string().nullable(),
      phone: z.string().nullable(),
      isOwner: z.boolean(),
      lastAt: dateField().nullable(),
    })
    .array(),
  paymentsWaiting: z.object({
    lytro: z.object({ count: z.number().int(), amount: z.string() }),
    customers: z.number().int(),
  }),
  orders: z.partialRecord(z.enum(OrderStatus), z.number().int()),
  // OVER-QUOTA-ORDERS-DESIGN §4: the orders locked past the quota, this cycle's unlocks, and what the shop holds past its
  // own plan with the fee for its term.
  overQuota: z.object({
    locked: z.number().int(),
    lockedThisCycle: z.number().int(),
    unlocks: z.object({ count: z.number().int(), amount: z.string() }),
    extra: z
      .object({
        months: z.number().int(),
        lines: z
          .object({ key: z.enum(OVER_LIMIT_KEYS), extra: z.number().int(), amount: z.string() })
          .array(),
        total: z.string(),
      })
      .nullable(),
  }),
});
export class OperatorShopFiguresDto extends createZodDto(operatorShopFiguresSchema) {}

// D8-23: what a kept fault shows the operator: its kind, where and its ID, never a message.
export const shopErrorPageSchema = z.object({
  errors: z
    .object({
      id: z.number().int(),
      requestId: z.string(),
      method: z.string(),
      route: z.string().nullable(),
      status: z.number().int(),
      kind: z.string(),
      createdAt: dateField(),
    })
    .array(),
  // The `before` that asks for the next page; null when this was the last.
  nextBefore: z.number().int().nullable(),
});
export class ShopErrorPageDto extends createZodDto(shopErrorPageSchema) {}

// ADM-03, D8-30: the SMS that didn't go -- the shop's own, without the customer's phone or the words, and Lytro's own.
const shopSmsSchema = SmsLogDto.schema.shape.sms.element.pick({
  id: true,
  kind: true,
  status: true,
  blockedReason: true,
  orderNumber: true,
  units: true,
  createdAt: true,
});

export const shopFailedSmsSchema = z.object({
  shop: shopSmsSchema.array(),
  lytro: z
    .object({
      id: z.number().int(),
      kind: z.string(),
      toPhone: z.string(),
      attempts: z.number().int(),
      lastError: z.string().nullable(),
      createdAt: dateField(),
    })
    .array(),
});
export class ShopFailedSmsDto extends createZodDto(shopFailedSmsSchema) {}

// ADM-04, D8-12 (Slice 8.3): where the extended period now ends, and whether a lapsed shop came back.
export class PlanExtensionDto extends createZodDto(
  z.object({
    periodEnd: dateField(),
    state: z.enum(TenantState),
    restored: z.boolean(),
  }),
) {}

// ADM-04, D8-5 (Slice 8.3): whether the phone the owner gave replaced the account's.
export class OwnerResetDoneDto extends createZodDto(z.object({ phoneChanged: z.boolean() })) {}

// TRUST-FIRST-PAYMENTS TF-D6, TF-D7: whether trust first is on for the shop, the rejection that took it away (its kind,
// amount, TrxID and the note the seller read), and when Lytro last turned it back on.
export class ShopTrustDto extends createZodDto(
  z.object({
    on: z.boolean(),
    rejected: z
      .object({
        id: z.string(),
        kind: z.string(),
        amount: z.string(),
        transactionId: z.string().nullable(),
        note: z.string().nullable(),
        rejectedAt: dateField(),
      })
      .nullable(),
    restoredAt: dateField().nullable(),
  }),
) {}
