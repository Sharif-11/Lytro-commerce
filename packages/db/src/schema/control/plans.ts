import { sql } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  numeric,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { PlanLimits } from '@lytronix/validators';
import { control, createdAt } from '../shared';

// The name of the free trial plan. Seeded by migration 0003; the tenancy repository finds it by this name.
export const TRIAL_PLAN_NAME = 'Trial';

// TRL-07/PYG-01: the plan a trial converts to at day 30 with no purchase. Not for sale (an operator never
// assigns it as a PLN-17 override; a tenant only ever reaches it via the trial-end conversion) -- found by
// this name the same way the Trial plan is.
export const PAYG_PLAN_NAME = 'Pay-as-you-go';

// DATABASE-SCHEMA §2.3. Prices and billing terms are slice 2's own tables (plan-prices.ts, billing-terms.ts).
// Limits are data, never code.
export const plans = control.table(
  'plans',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    description: text('description'), // PLN-01
    rank: integer('rank').notNull(),
    forSale: boolean('for_sale').notNull().default(true),
    version: integer('version').notNull().default(1),
    limits: jsonb('limits').$type<PlanLimits>().notNull(),
    features: jsonb('features').$type<Record<string, boolean>>().notNull().default({}),
    // PLN-21: the plan the pricing page highlights. A marketing mark, not a plan term: never in plan_versions, and
    // setting it never bumps `version`.
    suggested: boolean('suggested').notNull().default(false),
    // PREPAID-PLAN PP-2 (the owner, 2026-12-07: any plan can have a platform fee and credit): Lytro's fee for one month,
    // whole taka. The monthly credit is the plan's 1-month price less this fee; a term gives that x its months, and a
    // term's discount comes off the fee, never the credit. Null = the fee is the whole price: no credits (every plan
    // before this).
    platformFee: numeric('platform_fee', { precision: 10, scale: 2 }),
    createdAt: createdAt(),
  },
  (t) => [
    // PLN-16: rank is unique among plans offered for sale.
    uniqueIndex('plans_rank_for_sale_idx')
      .on(t.rank)
      .where(sql`${t.forSale}`),
    // PLN-21: at most one plan is suggested.
    uniqueIndex('plans_one_suggested_idx')
      .on(t.suggested)
      .where(sql`${t.suggested}`),
  ],
);

export type SelectPlan = typeof plans.$inferSelect;
export type InsertPlan = typeof plans.$inferInsert;
export type UpdatePlan = Partial<InsertPlan>;

// D2-3: a frozen copy of the plan row, inserted immediately before every update (PLN-02) -- not reconstructed
// from platform_audit_log's free-form summary field, since the editor needs to actually render a past version.
export const planVersions = control.table(
  'plan_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    planId: uuid('plan_id')
      .notNull()
      .references(() => plans.id),
    version: integer('version').notNull(), // the version number this snapshot WAS, before the edit
    name: text('name').notNull(),
    description: text('description'),
    rank: integer('rank').notNull(),
    forSale: boolean('for_sale').notNull(),
    limits: jsonb('limits').$type<PlanLimits>().notNull(),
    features: jsonb('features').$type<Record<string, boolean>>().notNull(),
    platformFee: numeric('platform_fee', { precision: 10, scale: 2 }),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('plan_versions_plan_version_key').on(t.planId, t.version)],
);

export type SelectPlanVersion = typeof planVersions.$inferSelect;
export type InsertPlanVersion = typeof planVersions.$inferInsert;
