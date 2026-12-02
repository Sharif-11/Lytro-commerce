import { sql } from 'drizzle-orm';
import { check, index, jsonb, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { bytea, control, createdAt } from '../shared';
import { tenants } from './tenancy';

/** FACEBOOK-CONNECT-PLAN FC-5: how far each of the four setup steps got. */
export type MetaConnectStepsRow = Partial<
  Record<'pixel' | 'feed' | 'link' | 'page', 'done' | 'pending' | 'failed' | 'not_allowed'>
>;

// FACEBOOK-CONNECT-PLAN FC-1 to FC-15 (the owner, 2026-12-02): a shop's one connection to its own Facebook page, made
// in Meta's own window (Meta Business Extension). Lytro keeps the asset IDs Meta set up and the business's own key (a
// system-user token, sealed like courier keys, never shown or logged). One per shop; a page in an active connection
// belongs to one shop only (FC-3). Kinds are text with a CHECK, never a database enum.
export const metaConnections = control.table(
  'meta_connections',
  {
    tenantId: uuid('tenant_id')
      .primaryKey()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    // The ID Lytro gives Meta's window for this shop; Meta's install is looked up by it, and uninstalled by it.
    externalBusinessId: text('external_business_id').notNull(),
    businessId: text('business_id'),
    pageId: text('page_id'),
    pageName: text('page_name'),
    pagePictureUrl: text('page_picture_url'),
    pixelId: text('pixel_id'),
    catalogId: text('catalog_id'),
    productFeedId: text('product_feed_id'),
    tokenSealed: bytea('token_sealed'),
    scopes: text('scopes')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    steps: jsonb('steps').$type<MetaConnectStepsRow>().notNull().default({}),
    status: text('status').notNull(),
    endedReason: text('ended_reason'),
    lastError: text('last_error'),
    // FC-15: the app-scoped Facebook user who connected, so Meta's data-deletion request finds their keys.
    fbUserId: text('fb_user_id'),
    connectedBy: uuid('connected_by'),
    connectedAt: timestamp('connected_at', { withTimezone: true }),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      'meta_connections_status_check',
      sql`${t.status} IN ('setting_up', 'active', 'ended', 'disconnected')`,
    ),
    uniqueIndex('meta_connections_page_live_idx')
      .on(t.pageId)
      .where(sql`${t.status} IN ('setting_up', 'active') AND ${t.pageId} IS NOT NULL`),
    index('meta_connections_fb_user_idx').on(t.fbUserId),
  ],
);

// FC-1: one row per opening of Meta's window -- the state Meta hands back, bound to the shop and the person, single
// use and short-lived.
export const metaConnectStates = control.table(
  'meta_connect_states',
  {
    state: text('state').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('meta_connect_states_tenant_idx').on(t.tenantId)],
);

export type SelectMetaConnection = typeof metaConnections.$inferSelect;
export type NewMetaConnection = typeof metaConnections.$inferInsert;
export type SelectMetaConnectState = typeof metaConnectStates.$inferSelect;
