import { sql } from 'drizzle-orm';
import { index, jsonb, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { TenantState } from '@lytronix/validators';
import { control, createdAt } from '../shared';
import { subscribers } from './identity';

/** A shop an account deletion took offline, and the state it was in, so a cancel can bring it back. */
export interface DeletedAccountShop {
  tenantId: string;
  state: TenantState;
}

// PLAY-RELEASE-PLAN §1 (the owner, 2026-12-14/15): an owner asked to delete their account. Its shops went offline at
// once and everything is deleted at `deletes_at`, seven days on, unless the owner cancels before that. One open row per
// account; a cancelled or finished row stays as the record of what happened (the account itself is made anonymous).
export const accountDeletions = control.table(
  'account_deletions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    subscriberId: uuid('subscriber_id')
      .notNull()
      .references(() => subscribers.id),
    shops: jsonb('shops').$type<DeletedAccountShop[]>().notNull().default([]),
    requestedAt: timestamp('requested_at', { withTimezone: true }).notNull(),
    deletesAt: timestamp('deletes_at', { withTimezone: true }).notNull(),
    // The reminder SMS the day before (PLAY-RELEASE-PLAN §1.1 case 1).
    remindedAt: timestamp('reminded_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    doneAt: timestamp('done_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('account_deletions_open_idx')
      .on(t.subscriberId)
      .where(sql`${t.cancelledAt} IS NULL AND ${t.doneAt} IS NULL`),
    index('account_deletions_due_idx')
      .on(t.deletesAt)
      .where(sql`${t.cancelledAt} IS NULL AND ${t.doneAt} IS NULL`),
  ],
);

export type SelectAccountDeletion = typeof accountDeletions.$inferSelect;
