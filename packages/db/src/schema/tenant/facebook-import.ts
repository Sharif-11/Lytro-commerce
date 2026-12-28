import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  FacebookDraftReason,
  FacebookImportRunStatus,
  FacebookPostStatus,
  FacebookSkipReason,
} from '@lytronix/validators';
import { createdAt, tenant } from '../shared';

// FACEBOOK-CONNECT-PLAN FC-20 to FC-37, FC-80 (the owner, 2026-12-02): imports of a shop's own Facebook page posts, and
// one record per post, so nothing is imported twice. Held to their shop by row-level security.

/** FC-21, FC-64: where an import's listing is, and since when it waits for a top-up; the summary counts its posts. */
export interface FacebookImportCounts {
  /**
   * OVER-QUOTA-ORDERS-DESIGN OQ-P3: the credits the seller said yes to on the import's one total past the plan, and what
   * its products have taken of them so far.
   */
  overLimitCredits?: number;
  overLimitSpent?: number;
  listed?: boolean;
  cursor?: string | null;
  pausedAt?: string;
  read?: number;
  live?: number;
  drafts?: number;
  skipped?: number;
  duplicates?: number;
  failed?: number;
  aiRead?: number;
  aiChargedBdt?: string;
  fromAllowanceBdt?: string;
  fromBalanceBdt?: string;
  withoutAi?: number;
}

export const facebookImportRuns = tenant.table(
  'facebook_import_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull(),
    // The staff member who started it, or null for the owner (AUD-02).
    startedBy: uuid('started_by'),
    periodDays: integer('period_days').notNull(),
    autoPublish: boolean('auto_publish').notNull(),
    status: text('status').$type<FacebookImportRunStatus>().notNull(),
    // FC-64, FC-32: why a run waits -- the balance ran out, or storage is ফুল.
    pausedReason: text('paused_reason'),
    // FC-64: "AI ছাড়া বাকিগুলো আনুন" -- the rest of this run is read by the rules, free.
    withoutAi: boolean('without_ai').notNull().default(false),
    counts: jsonb('counts').$type<FacebookImportCounts>().notNull().default({}),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    undoneAt: timestamp('undone_at', { withTimezone: true }),
  },
  (t) => [
    index('facebook_import_runs_tenant_idx').on(t.tenantId, t.startedAt),
    // FC-21: one import at a time per shop.
    uniqueIndex('facebook_import_runs_one_open_idx')
      .on(t.tenantId)
      .where(sql`${t.status} IN ('running', 'paused', 'stopped')`),
    check(
      'facebook_import_runs_status_check',
      sql`${t.status} IN ('running', 'paused', 'stopped', 'done', 'undone')`,
    ),
  ],
);

/** FC-51, FC-70 to FC-76: the AI's answer after Lytro's checks, kept so a re-import reuses it (FC-66). */
export interface FacebookPostAnswer {
  isProduct: boolean;
  notProductReason: string | null;
  name: string | null;
  price: string | null;
  // FC-72: a price read only from a photo, a suggestion; never published by itself.
  photoPrice: string | null;
  // FC-27: two or more prices in the text, offered as chips, never guessed.
  prices: string[];
  sizes: string[];
  // FC-74: each design's name and the photos (by their place, 0-based) showing it; empty: every photo is a design.
  designs: { name: string; photos: number[] }[];
  categoryId: string | null;
  // FC-37: the fields the AI filled, marked "AI-এর সাজেশন" while they still hold its value.
  aiFields: ('name' | 'price' | 'sizes' | 'designs' | 'category')[];
}

export const facebookPosts = tenant.table(
  'facebook_posts',
  {
    tenantId: uuid('tenant_id').notNull(),
    fbPostId: text('fb_post_id').notNull(),
    runId: uuid('run_id'),
    status: text('status').$type<FacebookPostStatus>().notNull(),
    skipReason: text('skip_reason').$type<FacebookSkipReason>(),
    draftReason: text('draft_reason').$type<FacebookDraftReason>(),
    productId: uuid('product_id'),
    postCreatedAt: timestamp('post_created_at', { withTimezone: true }),
    // The post's own words, kept while it waits as a draft (FC-27 quotes them); a product carries them as its description.
    message: text('message'),
    permalink: text('permalink'),
    // FC-31: its photos and video, already in the shop's media library, in the post's order.
    mediaIds: uuid('media_ids')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    videoMediaId: uuid('video_media_id'),
    // FC-23: duplicates by the cleaned text, or half the photos' small fingerprints.
    textHash: text('text_hash'),
    photoFingerprints: text('photo_fingerprints')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    aiResult: jsonb('ai_result').$type<FacebookPostAnswer>(),
    aiModel: text('ai_model'),
    aiReadAt: timestamp('ai_read_at', { withTimezone: true }),
    attempts: integer('attempts').notNull().default(0),
    error: text('error'),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: 'facebook_posts_pkey', columns: [t.tenantId, t.fbPostId] }),
    index('facebook_posts_run_idx').on(t.tenantId, t.runId),
    index('facebook_posts_product_idx').on(t.tenantId, t.productId),
    check(
      'facebook_posts_status_check',
      sql`${t.status} IN ('new', 'reading', 'imported', 'draft', 'skipped', 'duplicate', 'failed')`,
    ),
  ],
);

export type SelectFacebookImportRun = typeof facebookImportRuns.$inferSelect;
export type NewFacebookImportRun = typeof facebookImportRuns.$inferInsert;
export type SelectFacebookPost = typeof facebookPosts.$inferSelect;
export type NewFacebookPost = typeof facebookPosts.$inferInsert;
