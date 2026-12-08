import { date, index, integer, primaryKey, timestamp, uuid } from 'drizzle-orm/pg-core';
import { control } from '../shared';
import { tenants } from './tenancy';

// VISIT-COUNTER-PLAN VC-5 (the owner, 2026-12-01: "i need to trace seller and whether customer visits the landing page
// for now"): each shop's storefront visits, one row a shop a Dhaka day. Nothing is written per visit: the visits are
// counted in Redis and added here by the hourly flush, so a row holds counts only -- no address, user agent or visitor.
// Kept 90 days; a deleted shop's rows go with it.
export const shopVisitDays = control.table(
  'shop_visit_days',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    // The Asia/Dhaka day.
    day: date('day', { mode: 'string' }).notNull(),
    // Page views, then the same views by the kind of page (VC-2) and by where they came from (VC-3).
    views: integer('views').notNull().default(0),
    viewsHome: integer('views_home').notNull().default(0),
    viewsProduct: integer('views_product').notNull().default(0),
    viewsLanding: integer('views_landing').notNull().default(0),
    viewsCategory: integer('views_category').notNull().default(0),
    viewsOffers: integer('views_offers').notNull().default(0),
    viewsSearch: integer('views_search').notNull().default(0),
    viewsOther: integer('views_other').notNull().default(0),
    fromFacebook: integer('from_facebook').notNull().default(0),
    fromMessenger: integer('from_messenger').notNull().default(0),
    fromInstagram: integer('from_instagram').notNull().default(0),
    fromWhatsapp: integer('from_whatsapp').notNull().default(0),
    fromGoogle: integer('from_google').notNull().default(0),
    fromCopied: integer('from_copied').notNull().default(0),
    fromDirect: integer('from_direct').notNull().default(0),
    fromOther: integer('from_other').notNull().default(0),
    // Different people that day (VC-4), and over the 7 days ending that day, each as Redis's sketch last counted them;
    // never lowered, so a Redis restart can't shrink them.
    people: integer('people').notNull().default(0),
    people7d: integer('people_7d').notNull().default(0),
    // MORE-ORDERS-PLAN MO-6: the steps after a visit, as people that day -- the order form opened, a valid phone given,
    // confirm tapped -- each as Redis's sketch last counted them, never lowered.
    formPeople: integer('form_people').notNull().default(0),
    phonePeople: integer('phone_people').notNull().default(0),
    confirmPeople: integer('confirm_people').notNull().default(0),
    // VC-7: Facebook fetched a page's preview: someone pasted its link into Facebook or Messenger.
    facebookPreviews: integer('facebook_previews').notNull().default(0),
    lastVisitAt: timestamp('last_visit_at', { withTimezone: true }),
    lastPreviewAt: timestamp('last_preview_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.day] }), index('shop_visit_days_day_idx').on(t.day)],
);

// VC-5: a product page's or landing page's views, one row a shop, day and product. The product is the shop's own row,
// read inside the shop when named; a deleted product's views stay until their 90 days end.
export const shopVisitProducts = control.table(
  'shop_visit_products',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    productId: uuid('product_id').notNull(),
    views: integer('views').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.day, t.productId] }),
    index('shop_visit_products_day_idx').on(t.day),
  ],
);
