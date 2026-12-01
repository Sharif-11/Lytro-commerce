import { boolean, index, integer, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { control, createdAt } from '../shared';
import { operatorAccounts } from './operator';
import { plans } from './plans';
import { tenants } from './tenancy';

// OPERATOR-CREATED-SHOPS-PLAN CS-1 to CS-12 (the owner, 2026-11-30): a real shop Lytro made for a seller from the
// console, set up by Lytro in setup mode and handed over when the seller agrees. One row per such shop; a shop that
// signed up by itself has none. The row stays after the seller's first sign-in, which only stamps it.
export const operatorCreatedShops = control.table(
  'operator_created_shops',
  {
    tenantId: uuid('tenant_id')
      .primaryKey()
      .references(() => tenants.id),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => operatorAccounts.id),
    createdAt: createdAt(),
    // CS-2, CS-12: the plan given and for how many days; the period starts at the seller's first sign-in.
    planId: uuid('plan_id')
      .notNull()
      .references(() => plans.id),
    planDays: integer('plan_days').notNull(),
    // CS-10 and CS-9 (decided, on by default): until the seller's first sign-in.
    ordersPaused: boolean('orders_paused').notNull().default(true),
    hiddenFromSearch: boolean('hidden_from_search').notNull().default(true),
    // CS-6: the seller's first sign-in; from then the shop is theirs and setup mode is closed.
    sellerSignedInAt: timestamp('seller_signed_in_at', { withTimezone: true }),
    // CS-7: when the hand-over sheet last made a temporary password.
    handedOverAt: timestamp('handed_over_at', { withTimezone: true }),
    // CS-11: how often the shop's storefront was opened before the first sign-in.
    linkOpens: integer('link_opens').notNull().default(0),
  },
  (t) => [index('operator_created_shops_created_idx').on(t.createdAt)],
);

// CS-3: the one-time link "শপ সাজান" makes: 60 seconds, burned on first use. Only its SHA-256 is stored (SEC-07).
export const setupLinks = control.table('setup_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: text('token_hash').notNull().unique(),
  tenantId: uuid('tenant_id')
    .notNull()
    .references(() => tenants.id),
  operatorId: uuid('operator_id')
    .notNull()
    .references(() => operatorAccounts.id),
  createdAt: createdAt(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
});

export type SelectOperatorCreatedShop = typeof operatorCreatedShops.$inferSelect;
export type InsertOperatorCreatedShop = typeof operatorCreatedShops.$inferInsert;
export type SelectSetupLink = typeof setupLinks.$inferSelect;
