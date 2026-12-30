import { Inject, Injectable } from '@nestjs/common';
import {
  OrderRepository,
  ShopLinkRepository,
  SlugRepository,
  TransactionRunner,
  type LastLinkChangeRow,
  type LinkShopRow,
  type SlugHistoryRow,
  type Transaction,
} from '@lytronix/db';
import type {
  LinkHolder,
  NewLinkChange,
  ShopLinkStore,
} from '../../modules/shop-link/ports/shop-link-store';
import { UniqueViolation } from '../../common/errors/unique-violation';
import { DatabaseService } from '../database.service';

/** SHOP-LINK-CHANGE-DESIGN §8: a shop's link changes over ShopLinkRepository, the shop's own context for its writes. */
@Injectable()
export class DrizzleShopLinkStore implements ShopLinkStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(ShopLinkRepository) private readonly links: ShopLinkRepository,
    @Inject(SlugRepository) private readonly slugs: SlugRepository,
    @Inject(OrderRepository) private readonly orders: OrderRepository,
  ) {}

  private get db() {
    return this.database.handle.db;
  }

  inShop<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.transactions.run(this.db, async (tx) => {
      await this.transactions.setTenantContext(tx, tenantId);
      return work(tx);
    });
  }

  lockShop(tx: Transaction, tenantId: string): Promise<LinkShopRow | null> {
    return this.links.lockShop(tx, tenantId);
  }

  lockName(tx: Transaction, slug: string): Promise<void> {
    return this.links.lockName(tx, slug);
  }

  /** A name another shop took a moment before (the unique slug, the final word) becomes UniqueViolation('address'). */
  async setSlug(
    tx: Transaction,
    tenantId: string,
    slug: string,
    shopName: string | null,
  ): Promise<void> {
    try {
      await this.links.setSlug(tx, tenantId, slug, shopName);
    } catch (error) {
      if (this.transactions.isUniqueViolation(error, 'tenants_slug')) {
        throw new UniqueViolation('address');
      }
      throw error;
    }
  }

  setName(tx: Transaction, tenantId: string, shopName: string): Promise<void> {
    return this.links.setName(tx, tenantId, shopName);
  }

  insert(tx: Transaction, change: NewLinkChange): Promise<SlugHistoryRow> {
    return this.links.insert(tx, change);
  }

  end(tx: Transaction, tenantId: string, slug: string, at: Date): Promise<void> {
    return this.links.end(tx, tenantId, slug, at);
  }

  async addWebsite(
    tx: Transaction,
    tenantId: string,
    oldOrigin: string,
    newOrigin: string,
  ): Promise<void> {
    await this.links.addWebsite(tx, tenantId, oldOrigin, newOrigin);
  }

  markReminded(tx: Transaction, id: string, at: Date): Promise<boolean> {
    return this.links.markReminded(tx, id, at);
  }

  markReleased(tx: Transaction, id: string, at: Date): Promise<void> {
    return this.links.markReleased(tx, id, at);
  }

  shop(tenantId: string): Promise<LinkShopRow | null> {
    return this.links.shop(this.db, tenantId);
  }

  working(tenantId: string, now: Date): Promise<SlugHistoryRow[]> {
    return this.links.working(this.db, tenantId, now);
  }

  heldNames(slugs: string[], now: Date): Promise<Map<string, string>> {
    return this.links.heldNames(this.db, slugs, now);
  }

  reserved(slugs: string[]): Promise<Set<string>> {
    return this.slugs.findReserved(this.db, slugs);
  }

  async liveHolder(slug: string): Promise<LinkHolder | null> {
    const row = await this.links.liveHolder(this.db, slug);
    return row ? { tenantId: row.id, shopName: row.shopName, slug: row.slug } : null;
  }

  async holderById(tenantId: string): Promise<LinkHolder | null> {
    const row = await this.links.shop(this.db, tenantId);
    return row ? { tenantId: row.id, shopName: row.shopName, slug: row.slug } : null;
  }

  waitUntil(tenantId: string): Promise<Date | null> {
    return this.links.waitUntil(this.db, tenantId);
  }

  lastChange(tenantId: string): Promise<LastLinkChangeRow | null> {
    return this.links.lastChange(this.db, tenantId);
  }

  formerHolders(slug: string): Promise<string[]> {
    return this.links.formerHolders(this.db, slug);
  }

  async hasTrackingId(tenantId: string, trackingId: string): Promise<boolean> {
    const order = await this.transactions.run(this.db, (tx) =>
      this.orders.findByTrackingId(tx, tenantId, trackingId),
    );
    return order !== null;
  }

  dueReminders(now: Date, before: Date): Promise<SlugHistoryRow[]> {
    return this.links.dueReminders(this.db, now, before);
  }

  dueReleases(now: Date): Promise<SlugHistoryRow[]> {
    return this.links.dueReleases(this.db, now);
  }
}
