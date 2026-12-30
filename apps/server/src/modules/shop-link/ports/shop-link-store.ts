import type { LastLinkChangeRow, LinkShopRow, SlugHistoryRow, Transaction } from '@lytronix/db';
import type { ShopLinkChangeKind, ShopLinkChanger } from '../types/shop-link';

/** One change, as the history keeps it (SHOP-LINK-CHANGE-DESIGN §8). */
export interface NewLinkChange {
  tenantId: string;
  slug: string;
  toSlug: string;
  kind: ShopLinkChangeKind;
  changedByKind: ShopLinkChanger;
  changedById: string | null;
  reason: string | null;
  changedAt: Date;
  worksUntil: Date;
  waitUntil: Date | null;
}

/** The shop a held or taken name belongs to, as the console names it (SLC-16). */
export interface LinkHolder {
  tenantId: string;
  shopName: string;
  slug: string;
}

/**
 * SHOP-LINK-CHANGE-DESIGN §8: a shop's link, its changes and the links it left, over the database. `inShop` opens a
 * transaction in the shop's own context, so the change, its activity entry and the owner's notices commit together.
 */
export interface ShopLinkStore {
  inShop<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T>;
  lockShop(tx: Transaction, tenantId: string): Promise<LinkShopRow | null>;
  lockName(tx: Transaction, slug: string): Promise<void>;
  setSlug(tx: Transaction, tenantId: string, slug: string, shopName: string | null): Promise<void>;
  setName(tx: Transaction, tenantId: string, shopName: string): Promise<void>;
  insert(tx: Transaction, change: NewLinkChange): Promise<SlugHistoryRow>;
  end(tx: Transaction, tenantId: string, slug: string, at: Date): Promise<void>;
  addWebsite(
    tx: Transaction,
    tenantId: string,
    oldOrigin: string,
    newOrigin: string,
  ): Promise<void>;
  markReminded(tx: Transaction, id: string, at: Date): Promise<boolean>;
  markReleased(tx: Transaction, id: string, at: Date): Promise<void>;

  shop(tenantId: string): Promise<LinkShopRow | null>;
  working(tenantId: string, now: Date): Promise<SlugHistoryRow[]>;
  heldNames(slugs: string[], now: Date): Promise<Map<string, string>>;
  reserved(slugs: string[]): Promise<Set<string>>;
  liveHolder(slug: string): Promise<LinkHolder | null>;
  holderById(tenantId: string): Promise<LinkHolder | null>;
  waitUntil(tenantId: string): Promise<Date | null>;
  lastChange(tenantId: string): Promise<LastLinkChangeRow | null>;
  formerHolders(slug: string): Promise<string[]>;
  hasTrackingId(tenantId: string, trackingId: string): Promise<boolean>;
  dueReminders(now: Date, before: Date): Promise<SlugHistoryRow[]>;
  dueReleases(now: Date): Promise<SlugHistoryRow[]>;
}
