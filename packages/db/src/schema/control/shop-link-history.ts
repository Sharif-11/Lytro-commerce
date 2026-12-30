import { sql } from 'drizzle-orm';
import { SLUG_MAX_LENGTH } from '@lytronix/validators';
import { check, index, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { control, createdAt } from '../shared';
import { tenants } from './tenancy';

/** SLC-11: a change to a new link, or taking back one of the shop's own old links while it still works. */
export const SHOP_LINK_CHANGE_KINDS = ['change', 'take_back'] as const;
export type ShopLinkChangeKind = (typeof SHOP_LINK_CHANGE_KINDS)[number];

/** SLC-16: who changed the link -- the shop's owner (from the dashboard or the app), or an operator in the console. */
export const SHOP_LINK_CHANGERS = ['owner', 'operator'] as const;
export type ShopLinkChanger = (typeof SHOP_LINK_CHANGERS)[number];

// SHOP-LINK-CHANGE-DESIGN §8 (approved by the owner 2026-12-29): one row for each time a shop's link changed -- the link
// it left (`slug`) and the one it moved to. The link left keeps working for the shop until `works_until` (the change's
// Dhaka day + the hold setting at the change, SLC-3, SLC-5): it leads to the shop's current address, and only this shop
// may take it back (SLC-4, SLC-11), which ends the row (`ended_at`). From `works_until` on it stops, and any shop may
// take the name. An owner's change fixes when the next one may be made (`wait_until`, SLC-6); a take-back and a console
// change neither use the wait nor start it (SLC-11, SLC-16). Rows are kept after the link stops: a tracking or payment
// link sent with the old link finds its shop by them (SLC-14). The reminder (SLC-12) and the purge at the old link's
// last day (SLC-21) are marked once each.
export const tenantSlugHistory = control.table(
  'tenant_slug_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    slug: varchar('slug', { length: SLUG_MAX_LENGTH }).notNull(),
    toSlug: varchar('to_slug', { length: SLUG_MAX_LENGTH }).notNull(),
    kind: text('kind').$type<ShopLinkChangeKind>().notNull(),
    changedByKind: text('changed_by_kind').$type<ShopLinkChanger>().notNull(),
    // The owner's subscriber, or the operator.
    changedById: uuid('changed_by_id'),
    // SLC-16: the operator's reason; null for the owner's own change.
    reason: text('reason'),
    changedAt: timestamp('changed_at', { withTimezone: true }).notNull(),
    worksUntil: timestamp('works_until', { withTimezone: true }).notNull(),
    waitUntil: timestamp('wait_until', { withTimezone: true }),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    remindedAt: timestamp('reminded_at', { withTimezone: true }),
    releasedAt: timestamp('released_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index('tenant_slug_history_slug_idx').on(t.slug, t.worksUntil),
    index('tenant_slug_history_tenant_idx').on(t.tenantId, t.changedAt),
    index('tenant_slug_history_working_idx')
      .on(t.worksUntil)
      .where(sql`${t.endedAt} IS NULL`),
    check(
      'tenant_slug_history_kind_check',
      sql`${t.kind} in (${sql.raw(SHOP_LINK_CHANGE_KINDS.map((kind) => `'${kind}'`).join(','))})`,
    ),
    check(
      'tenant_slug_history_changed_by_kind_check',
      sql`${t.changedByKind} in (${sql.raw(SHOP_LINK_CHANGERS.map((by) => `'${by}'`).join(','))})`,
    ),
  ],
);

export type SelectTenantSlugHistory = typeof tenantSlugHistory.$inferSelect;
export type InsertTenantSlugHistory = typeof tenantSlugHistory.$inferInsert;
