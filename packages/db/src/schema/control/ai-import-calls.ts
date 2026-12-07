import { sql } from 'drizzle-orm';
import { bigint, check, index, integer, numeric, text, uuid } from 'drizzle-orm/pg-core';
import type { AiImportChargedFrom } from '@lytronix/validators';
import { control, createdAt } from '../shared';
import { tenants } from './tenancy';

// FACEBOOK-CONNECT-PLAN FC-60, FC-65, FC-80 (the owner, 2026-12-02): one row per AI read of a Facebook post -- what it
// really cost Lytro, by the response's own token counts, and what the seller was charged. The spend report (FC-44) and
// Lytro's monthly $ cap (FC-65) read it. Lytro's own table, outside any shop's row-level security.
export const aiImportCalls = control.table(
  'ai_import_calls',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    runId: uuid('run_id'),
    fbPostId: text('fb_post_id').notNull(),
    model: text('model').notNull(),
    promptTokens: integer('prompt_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    thinkingTokens: integer('thinking_tokens').notNull().default(0),
    costUsd: numeric('cost_usd', { precision: 14, scale: 8 }).notNull(),
    usdRateBdt: numeric('usd_rate_bdt', { precision: 10, scale: 4 }).notNull(),
    costBdt: numeric('cost_bdt', { precision: 14, scale: 4 }).notNull(),
    chargedBdt: numeric('charged_bdt', { precision: 12, scale: 2 }).notNull(),
    chargedFrom: text('charged_from').$type<AiImportChargedFrom>().notNull(),
    ledgerEntryId: bigint('ledger_entry_id', { mode: 'number' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('ai_import_calls_created_idx').on(t.createdAt),
    index('ai_import_calls_tenant_idx').on(t.tenantId, t.createdAt),
    check(
      'ai_import_calls_charged_from_check',
      sql`${t.chargedFrom} IN ('allowance', 'balance', 'trial', 'free_retry', 'reused', 'failed')`,
    ),
  ],
);

export type SelectAiImportCall = typeof aiImportCalls.$inferSelect;
export type NewAiImportCall = typeof aiImportCalls.$inferInsert;
