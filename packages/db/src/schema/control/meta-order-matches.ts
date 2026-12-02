import { foreignKey, index, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { control } from '../shared';
import { orders } from '../tenant/orders';

// MORE-ORDERS-PLAN MO-1, MO-2 (the owner, 2026-12-01): what Meta matches a shopper's order by -- Meta's own cookies,
// the shopper's hashed mark, their address and browser, and the page -- kept from the moment the order was placed, so
// the order's later news (confirmed, delivered, cancelled) can be told of as the same buyer. One row only for an order
// placed while its shop sent server events; a seller's own order has none. Each news is claimed once (its column), and
// a row goes 45 days after its order, or with it. Lytro's own table, read and written outside any shop's row-level
// security, so the nightly clean-up reaches every shop's rows.
export const metaOrderMatches = control.table(
  'meta_order_matches',
  {
    tenantId: uuid('tenant_id').notNull(),
    orderId: uuid('order_id').notNull(),
    fbp: text('fbp'),
    fbc: text('fbc'),
    /** SHA-256 of the shopper's own mark (`lytro-visitor`), as Meta takes an external ID. */
    externalId: text('external_id'),
    clientIp: text('client_ip'),
    userAgent: text('user_agent'),
    pageUrl: text('page_url'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    confirmedSentAt: timestamp('confirmed_sent_at', { withTimezone: true }),
    deliveredSentAt: timestamp('delivered_sent_at', { withTimezone: true }),
    cancelledSentAt: timestamp('cancelled_sent_at', { withTimezone: true }),
  },
  (t) => [
    primaryKey({ name: 'meta_order_matches_pkey', columns: [t.tenantId, t.orderId] }),
    foreignKey({
      name: 'meta_order_matches_order_fk',
      columns: [t.tenantId, t.orderId],
      foreignColumns: [orders.tenantId, orders.id],
    }).onDelete('cascade'),
    index('meta_order_matches_created_idx').on(t.createdAt),
  ],
);

export type SelectMetaOrderMatch = typeof metaOrderMatches.$inferSelect;
export type NewMetaOrderMatch = typeof metaOrderMatches.$inferInsert;
