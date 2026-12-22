import { index, timestamp, uuid } from 'drizzle-orm/pg-core';
import { control } from '../shared';
import { tenants } from './tenancy';

/**
 * QUANTITY-DISCOUNT-DESIGN OD-1, OD-2: the offers that start or end by themselves, one row per offer while a time is
 * still ahead of it. Offers live under each shop's row-level security, so the every-minute job reads what is due here,
 * then starts or ends each offer inside its own shop, where the offer's own state is checked again. Written whenever an
 * offer is saved with a time; a start done clears `starts_at`, an end (or delete) removes the row.
 */
export const offerSchedules = control.table(
  'offer_schedules',
  {
    offerId: uuid('offer_id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
  },
  (t) => [
    index('offer_schedules_starts_idx').on(t.startsAt),
    index('offer_schedules_ends_idx').on(t.endsAt),
  ],
);

export type SelectOfferSchedule = typeof offerSchedules.$inferSelect;
