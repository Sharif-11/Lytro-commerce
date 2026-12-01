import { Inject, Injectable, Logger } from '@nestjs/common';
import type { NewOrderHistory, Transaction } from '@lytronix/db';
import {
  FulfillmentStatus,
  OrderHistoryField,
  QueueName,
  StatusOverride,
} from '@lytronix/validators';
import type { JobQueue } from '../../shared/queue/ports/job-queue';
import { JOB_QUEUE } from '../../shared/queue/tokens';
import type { MetaOrderMatchStore } from '../ports/meta-order-match-store';
import { META_ORDER_MATCH_STORE } from '../tokens';
import type { MetaOrderNews as News, MetaShopJob, ShopperMatch } from '../types/meta-signals';

/** The news a history row tells of, if any: a confirming, a whole delivery, a cancelling. A return tells of none. */
export function newsOfHistory(row: Pick<NewOrderHistory, 'field' | 'newValue'>): News | null {
  if (row.field === OrderHistoryField.Confirmed) return 'confirmed';
  if (
    row.field === OrderHistoryField.FulfillmentStatus &&
    row.newValue === FulfillmentStatus.Delivered
  ) {
    return 'delivered';
  }
  if (row.field === OrderHistoryField.StatusOverride && row.newValue === StatusOverride.Cancelled) {
    return 'cancelled';
  }
  return null;
}

/**
 * MORE-ORDERS-PLAN MO-1, MO-2 (the owner, 2026-12-01): the queue side of a shop's server events about its orders. A
 * shopper's order placed while its shop sent server events keeps what Meta matches its buyer by; each of its later news
 * -- confirmed, delivered, cancelled -- is then claimed once and queued in the transaction where the order changed, so
 * it commits with that change or not at all, and is sent apart from it. A seller's own order keeps nothing, so it tells
 * of nothing. A failure to keep or queue rolls back to a savepoint and is logged: it never fails the order's change.
 */
@Injectable()
export class MetaOrderNews {
  private readonly logger = new Logger('MetaConversions');

  constructor(
    @Inject(META_ORDER_MATCH_STORE) private readonly store: MetaOrderMatchStore,
    @Inject(JOB_QUEUE) private readonly jobs: JobQueue,
  ) {}

  /** MO-1: what the order's buyer is matched by, kept in the order's own transaction. */
  async keepWithin(
    tx: Transaction,
    tenantId: string,
    orderId: string,
    match: ShopperMatch,
  ): Promise<void> {
    await this.safely('the match', () =>
      tx.transaction((point) =>
        this.store.keepWithin(point, {
          tenantId,
          orderId,
          fbp: match.visit.fbp,
          fbc: match.visit.fbc,
          externalId: match.externalId,
          clientIp: match.visit.ip,
          userAgent: match.visit.userAgent,
          pageUrl: match.visit.pageUrl,
        }),
      ),
    );
  }

  /** MO-2: the news the order's new history rows tell of, each queued once. */
  async afterHistoryWithin(
    tx: Transaction,
    tenantId: string,
    rows: readonly Pick<NewOrderHistory, 'orderId' | 'field' | 'newValue'>[],
  ): Promise<void> {
    const now = new Date();
    for (const row of rows) {
      const news = newsOfHistory(row);
      if (news !== null) await this.newsWithin(tx, tenantId, row.orderId, news, now);
    }
  }

  /** MO-2: one news of the order, queued once for an order that kept its match. */
  async newsWithin(
    tx: Transaction,
    tenantId: string,
    orderId: string,
    news: News,
    at: Date,
  ): Promise<void> {
    await this.safely(news, () =>
      tx.transaction(async (point) => {
        if (!(await this.store.claimWithin(point, tenantId, orderId, news, at))) return;
        const job: MetaShopJob = {
          kind: 'news',
          tenantId,
          orderId,
          news,
          eventTime: Math.floor(at.getTime() / 1000),
        };
        await this.jobs.enqueue(point, QueueName.MetaShopEvent, job);
      }),
    );
  }

  private async safely(what: string, work: () => Promise<unknown>): Promise<void> {
    try {
      await work();
    } catch (error) {
      // The database's own words (the cause), not the query the driver wraps them in.
      const reason =
        error instanceof Error
          ? (error.cause instanceof Error ? error.cause : error).message
          : 'error';
      this.logger.warn(`${what} not kept for Meta (${reason})`);
    }
  }
}
