import { sql } from 'drizzle-orm';
import { check, index, integer, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { control, createdAt } from '../shared';
import { sessions } from './sessions';

// SELLER-APP-PLAN SA-8 (Slice SA.1): the seller app's push token on each phone, which Firebase Cloud Messaging gave it.
// A phone is its person's, not one shop's: the token rides on the session that signed the app in, and hears every shop
// that person belongs to, each under that shop's own switches. Signing out (or any end of that session) forgets it; a
// session ended some other way is never pushed to. One row per token, so a phone signed in by someone else moves to them.
// Lytro's own rows, like the sessions they hang from: no shop data, so no row-level security (DATABASE-SCHEMA §2).
export const phonePushTokens = control.table(
  'phone_push_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // Firebase's registration token for this install of the app; Firebase may replace it, and the app sends the new one.
    token: text('token').notNull().unique(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    // Android only for now (SA-1); text with a CHECK, never a database enum, so a later kind meets no previous release
    // that can't read it.
    platform: text('platform').notNull().default('android'),
    // The app's version when it last sent the token, as 1.2.3; null when it didn't say.
    appVersion: text('app_version'),
    // Pushes Firebase refused in a row; the token is given up on at PUSH_FAILURES_BEFORE_REMOVAL, as a browser is.
    failures: integer('failures').notNull().default(0),
    lastPushedAt: timestamp('last_pushed_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index('phone_push_tokens_session_idx').on(t.sessionId),
    check('phone_push_tokens_platform_check', sql`${t.platform} IN ('android')`),
  ],
);

export type SelectPhonePushToken = typeof phonePushTokens.$inferSelect;
export type InsertPhonePushToken = typeof phonePushTokens.$inferInsert;
