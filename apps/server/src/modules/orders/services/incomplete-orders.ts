import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { IncompleteOrderRow, Transaction } from '@lytronix/db';
import {
  INCOMPLETE_AFTER_MINUTES,
  INCOMPLETE_DRAFTS_PER_PHONE_DAY,
  INCOMPLETE_ORDER_DAYS,
  bdMobileNumber,
  incompleteStopOf,
  type IncompleteLine,
  type IncompleteOrderView,
  type OrderDraftInput,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { DAY_MS, dhakaDate, dhakaDayStart, MINUTE_MS } from '../../../common/time';
import { fromPaisa, toPaisa } from '../../balance/services/money';
import type { LimitStore } from '../../shared/limits/ports/limit-store';
import { LIMIT_STORE } from '../../shared/limits/tokens';
import type { IncompleteOrderStore } from '../ports/incomplete-order-store';
import { INCOMPLETE_ORDER_STORE } from '../tokens';
import { OrderPricing } from './order-pricing';

/**
 * MORE-ORDERS-PLAN MO-4 (the owner, 2026-12-07): অসম্পূর্ণ অর্ডার. The order form as a shopper left it, once they typed a
 * valid phone: kept per visit as they type, shown to the seller 10 minutes after its last change with no order from the
 * phone, one row per phone, newest first; settled by an order from the same phone at the shop, dismissed by the seller,
 * purged 7 days after its last change. Its lines are read from the shop's catalogue, never trusted from the browser, and
 * its phone is shown in full on every plan (PR 2 decision 5). Nothing here ever stops the shopper's form.
 */
@Injectable()
export class IncompleteOrders {
  private readonly logger = new Logger('IncompleteOrders');

  constructor(
    @Inject(INCOMPLETE_ORDER_STORE) private readonly store: IncompleteOrderStore,
    @Inject(OrderPricing) private readonly pricing: OrderPricing,
    @Inject(LIMIT_STORE) private readonly limits: LimitStore,
  ) {}

  /**
   * The visit's draft kept, brought up to date, or taken back when the phone was cleared -- within the shopper's, the
   * address's and the shop's limits (the checkout has no Turnstile); past them the call is simply not kept.
   */
  async keep(
    tenantId: string,
    input: OrderDraftInput,
    shopper: { visitor: string; address: string },
    now: Date,
  ): Promise<void> {
    if (!(await this.admitted(tenantId, shopper, now))) return;
    await this.store.run(tenantId, async (tx) => {
      if (input.phone === null) {
        await this.store.forgetVisit(tx, tenantId, input.visitKey);
        return;
      }
      const phone = bdMobileNumber(input.phone);
      if (phone === null) return;
      // The day's cap counts new drafts only: the visit's own draft is always brought up to date.
      if (!(await this.store.visitKept(tx, tenantId, input.visitKey))) {
        const today = dhakaDayStart(dhakaDate(now));
        const made = await this.store.countForPhoneSince(tx, tenantId, phone, today);
        if (made >= INCOMPLETE_DRAFTS_PER_PHONE_DAY) return;
      }
      await this.store.keep(tx, {
        tenantId,
        visitKey: input.visitKey,
        phone,
        name: blankless(input.name),
        delivery: input.delivery ?? null,
        address: blankless(input.address),
        lines: await this.linesOf(tx, tenantId, input.items),
        pageKind: input.pageKind,
        channel: input.channel,
        confirmTapped: input.confirmTapped === true,
        at: now,
      });
    });
  }

  /** The seller's list: one row per phone, the newest draft of each, newest first. */
  list(tenantId: string, now: Date): Promise<IncompleteOrderView[]> {
    return this.store.run(tenantId, async (tx) => this.visibleWithin(tx, tenantId, now));
  }

  /** How many the seller has to call: Home's row and the Orders chip. */
  async count(tenantId: string, now: Date): Promise<number> {
    return (await this.list(tenantId, now)).length;
  }

  /** One incomplete order; another shop's, a made one, or one not yet past its 10 minutes is not found. */
  async get(tenantId: string, id: string, now: Date): Promise<IncompleteOrderView> {
    return this.store.run(tenantId, async (tx) => {
      const row = await this.store.find(tx, tenantId, id);
      if (row === null || !visible(row, now)) {
        throw new ApiError('not_found', 'IncompleteOrderNotFound', {});
      }
      return viewOf(row);
    });
  }

  /** বাদ দিন: the entry and the rest of its phone's drafts go. */
  async dismiss(tenantId: string, id: string, now: Date): Promise<void> {
    await this.store.run(tenantId, async (tx) => {
      const row = await this.store.find(tx, tenantId, id);
      if (row === null || !visible(row, now) || !(await this.store.dismiss(tx, tenantId, id))) {
        throw new ApiError('not_found', 'IncompleteOrderNotFound', {});
      }
    });
  }

  /**
   * An order from the phone was made at the shop, in the order's own transaction: the entry it was made from (অর্ডার
   * বানান) is marked with it and every other draft of the phone goes. An entry that is not this shop's, or not there,
   * marks nothing; the order is made all the same.
   */
  async settleWithin(
    tx: Transaction,
    tenantId: string,
    phone: string,
    from: { id: string; orderId: string } | null,
  ): Promise<void> {
    const local = bdMobileNumber(phone) ?? phone;
    await this.store.settle(tx, tenantId, local, from);
  }

  /** The console's line: entries made into orders since the time. */
  convertedSince(tenantId: string, since: Date): Promise<number> {
    return this.store.run(tenantId, (tx) => this.store.countConvertedSince(tx, tenantId, since));
  }

  /** PR 2 decision 1: every shop's drafts untouched for 7 days go, shop by shop, one failing never stopping the rest. */
  async purge(now: Date): Promise<number> {
    const before = new Date(now.getTime() - INCOMPLETE_ORDER_DAYS * DAY_MS);
    let removed = 0;
    for (const tenantId of await this.store.listShopIds()) {
      try {
        removed += await this.store.run(tenantId, (tx) =>
          this.store.purgeBefore(tx, tenantId, before),
        );
      } catch (error) {
        this.logger.error(`incomplete orders clean-up failed for ${tenantId}`, error as Error);
      }
    }
    return removed;
  }

  /** MO-4's limits: a shopper's 20 a minute, an address's 120 a minute, a shop's 1,000 an hour; unreachable, let through. */
  private async admitted(
    tenantId: string,
    shopper: { visitor: string; address: string },
    now: Date,
  ): Promise<boolean> {
    try {
      const place = createHash('sha256').update(shopper.address).digest('base64url').slice(0, 22);
      for (const [bucket, limit, windowMs] of [
        [`draft:v:${shopper.visitor}`, DRAFTS_PER_SHOPPER_MINUTE, MINUTE_MS],
        [`draft:a:${place}`, DRAFTS_PER_ADDRESS_MINUTE, MINUTE_MS],
        [`draft:s:${tenantId}`, DRAFTS_PER_SHOP_HOUR, 60 * MINUTE_MS],
      ] as const) {
        if (!(await this.limits.take(bucket, limit, windowMs, now)).allowed) return false;
      }
      return true;
    } catch {
      return true;
    }
  }

  private async visibleWithin(
    tx: Transaction,
    tenantId: string,
    now: Date,
  ): Promise<IncompleteOrderView[]> {
    const rows = await this.store.listVisible(tx, tenantId, windowOf(now));
    const seen = new Set<string>();
    const shown: IncompleteOrderView[] = [];
    for (const row of rows) {
      if (seen.has(row.phone)) continue;
      seen.add(row.phone);
      shown.push(viewOf(row));
    }
    return shown;
  }

  /** The lines as the shop's catalogue names and prices them; a variant it no longer sells is left out. */
  private async linesOf(
    tx: Transaction,
    tenantId: string,
    items: OrderDraftInput['items'],
  ): Promise<IncompleteLine[]> {
    if (items.length === 0) return [];
    const variants = await this.pricing.variantsWithin(
      tx,
      tenantId,
      items.map((item) => item.variantId),
    );
    return items.flatMap((item) => {
      const variant = variants.get(item.variantId);
      if (!variant) return [];
      return [
        {
          variantId: variant.variantId,
          productId: variant.productId,
          productName: variant.productName,
          label: variant.attributes
            .filter((each) => each.variantDefining)
            .map((each) => each.value)
            .join(' · '),
          price: variant.price,
          quantity: item.quantity,
          image: variant.thumbnail?.url ?? null,
        },
      ];
    });
  }
}

// MO-4: the draft call's limits.
export const DRAFTS_PER_SHOPPER_MINUTE = 20;
export const DRAFTS_PER_ADDRESS_MINUTE = 120;
export const DRAFTS_PER_SHOP_HOUR = 1000;

/** The seller's window: past the 10 quiet minutes, within the kept days. */
function windowOf(now: Date): { quietSince: Date; keptSince: Date } {
  return {
    quietSince: new Date(now.getTime() - INCOMPLETE_AFTER_MINUTES * MINUTE_MS),
    keptSince: new Date(now.getTime() - INCOMPLETE_ORDER_DAYS * DAY_MS),
  };
}

function visible(row: IncompleteOrderRow, now: Date): boolean {
  const window = windowOf(now);
  return (
    row.convertedOrderId === null &&
    row.updatedAt.getTime() <= window.quietSince.getTime() &&
    row.updatedAt.getTime() >= window.keptSince.getTime()
  );
}

function viewOf(row: IncompleteOrderRow): IncompleteOrderView {
  const total = row.lines.reduce(
    (sum, line) => sum + toPaisa(line.price) * BigInt(line.quantity),
    0n,
  );
  return {
    id: row.id,
    phone: row.phone,
    name: row.name,
    delivery: row.delivery,
    address: row.address,
    lines: row.lines,
    total: fromPaisa(total),
    pageKind: row.pageKind,
    channel: row.channel,
    stoppedAt: incompleteStopOf({ address: row.address, confirmTapped: row.confirmTapped }),
    updatedAt: row.updatedAt,
  };
}

function blankless(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}
