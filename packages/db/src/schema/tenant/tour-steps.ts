import { foreignKey, primaryKey, text, uuid } from 'drizzle-orm/pg-core';
import type { TourChoice, TourStep } from '@lytronix/validators';
import { createdAt, tenant } from '../shared';
import { users } from './staff';

// ONBOARDING-FLOW-DESIGN §7.11 (the owner, 2026-12-07): the steps of the new shop's tour its owner reached and what they
// chose at each, to see where new sellers stop. Its own table, never the shop's activity log: the seller's Activity
// feed must not fill with these. One row per person, step and choice -- the first time only.
export const tourSteps = tenant.table(
  'tour_steps',
  {
    tenantId: uuid('tenant_id').notNull(),
    userId: uuid('user_id').notNull(),
    step: text('step').$type<TourStep>().notNull(),
    choice: text('choice').$type<TourChoice>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.userId, t.step, t.choice] }),
    foreignKey({
      columns: [t.tenantId, t.userId],
      foreignColumns: [users.tenantId, users.id],
      name: 'tour_steps_user_fk',
    }).onDelete('cascade'),
  ],
);

export type SelectTourStep = typeof tourSteps.$inferSelect;
