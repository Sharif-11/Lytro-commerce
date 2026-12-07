import { boolean, index, jsonb, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type {
  DeliveryChoice,
  DraftPageKind,
  IncompleteLine,
  VisitChannel,
} from '@lytronix/validators';
import { createdAt, tenant } from '../shared';

// MORE-ORDERS-PLAN MO-4 (the owner, 2026-12-07): অসম্পূর্ণ অর্ডার. A shopper typed a valid phone on the shop's order form
// and placed no order: the form as they left it, kept so the seller can call. One row per shopper visit, updated as they
// type; seen by the seller once 10 minutes pass with no order from the phone; deleted when an order from the same phone
// is made at the shop, when the seller dismisses it, or 7 days after its last change (PR 2 decision 1). Its lines are the
// shop's catalogue's names and prices when the draft was kept, never what the browser said.
export const incompleteOrders = tenant.table(
  'incomplete_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull(),
    // The browser's random key for the visit: one draft per visit, updated in place.
    visitKey: uuid('visit_key').notNull(),
    // The Bangladeshi mobile in its local form (01XXXXXXXXX), as every order phone is kept.
    phone: text('phone').notNull(),
    name: text('name'),
    delivery: text('delivery').$type<DeliveryChoice>(),
    address: text('address'),
    lines: jsonb('lines').$type<IncompleteLine[]>().notNull().default([]),
    pageKind: text('page_kind').$type<DraftPageKind>().notNull(),
    channel: text('channel').$type<VisitChannel>().notNull(),
    confirmTapped: boolean('confirm_tapped').notNull().default(false),
    // The order made from it with "অর্ডার বানান": kept, out of the list, until the purge, so the console counts it.
    convertedOrderId: uuid('converted_order_id'),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('incomplete_orders_visit_key_idx').on(t.tenantId, t.visitKey),
    index('incomplete_orders_phone_idx').on(t.tenantId, t.phone),
    index('incomplete_orders_updated_idx').on(t.tenantId, t.updatedAt),
  ],
);

export type IncompleteOrderRow = typeof incompleteOrders.$inferSelect;
