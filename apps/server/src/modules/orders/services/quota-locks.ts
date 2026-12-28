import { Inject, Injectable } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import {
  AuditAction,
  limitOf,
  OrderAccess,
  OrderLockReason,
  RateKey,
  RECEIVED_ORDER_SOURCES,
  StatusOverride,
  TenantState,
  UsageMetric,
  type OrderSource,
  type PlanLimits,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { usageCycleStart } from '../../../common/time';
import { OverLimitCharges } from '../../balance/services/over-limit-charges';
import { fromPaisa, rateToPaisa, toPaisa } from '../../balance/services/money';
import { CatalogueActivity, type ResolvedActor } from '../../catalogue/services/catalogue-activity';
import { CustomerService } from '../../customers/services/customer.service';
import { UsageWarnings } from '../../usage-warnings/services/usage-warnings';
import type { OrderStore } from '../ports/order-store';
import { ORDER_STORE } from '../tokens';
import type { OrderRecord } from '../types/orders';

/** The shop as its quota is judged: its state, its own limits, and what its usage cycle counts from. */
export interface QuotaShop {
  id: string;
  state: TenantState;
  planLimits: PlanLimits | null;
  periodStart: Date | null;
  createdAt: Date;
}

/** How a received order arrives: open, or locked past the quota (and whether the shop's switch may open it at once). */
export interface QuotaAdmission {
  access: OrderAccess;
  lockReason: OrderLockReason | null;
}

/** OQ-5: a trial's quota is its whole life's orders; a plan's, the month's (the usage cycle). */
function quotaOf(shop: Pick<QuotaShop, 'state' | 'planLimits'>): number | null {
  return shop.state === TenantState.Trial
    ? limitOf(shop.planLimits, 'orders_total')
    : limitOf(shop.planLimits, 'orders_handled_monthly');
}

const RECEIVED: ReadonlySet<OrderSource> = new Set(RECEIVED_ORDER_SOURCES);

/** How an unlock is paid: by the seller's tap, by the shop's switch as the order arrives, or free (a plan, an advance). */
export type UnlockPay = 'credits' | 'auto' | 'free';

/**
 * OVER-QUOTA-ORDERS-DESIGN §3 (approved by the owner 2026-12-22): orders past the plan's quota.
 *
 * - **Arrival (OQ-1, OQ-2, OQ-5, OQ-6):** an order received through Lytro -- storefront, landing page, public key --
 *   counts toward the shop's quota: a plan's orders a month, a trial's whole life. Past it, the order arrives locked
 *   (masked as pay-as-you-go's step 0, `OrderMask`). Counted under the shop's handling lock, so two orders at once can't
 *   both take the last place; warned at 80% and 100% (LIM-01).
 * - **Unlock (OQ-3, OQ-4, OQ-15):** one tap opens everything at once for the unlock rate (1,000 credits), refused short of
 *   credits; a trial's can't be bought (OQ-5). A double tap or two staff at once charge once (the order's row lock).
 * - **The switch (OQ-8):** an order arriving past the quota is unlocked with credits while they last.
 * - **A bigger quota (OQ-7):** the locked orders it has room for open free, oldest first.
 * - **A verified advance (OQ-17):** opens its order free.
 *
 * Every unlock lands in the activity log, with its charge.
 */
@Injectable()
export class QuotaLocks {
  constructor(
    @Inject(ORDER_STORE) private readonly store: OrderStore,
    @Inject(UsageWarnings) private readonly warnings: UsageWarnings,
    @Inject(OverLimitCharges) private readonly charges: OverLimitCharges,
    @Inject(CustomerService) private readonly customers: CustomerService,
    @Inject(CatalogueActivity) private readonly activity: CatalogueActivity,
  ) {}

  /**
   * OQ-1, OQ-2, OQ-5: how an order received from `source` arrives, in the transaction that makes it. Pay-as-you-go keeps
   * its own rule (fair use), so it is never judged here; an order staff type never counts.
   */
  async admitWithin(
    tx: Transaction,
    shop: QuotaShop,
    source: OrderSource,
    now: Date,
  ): Promise<QuotaAdmission> {
    const open = { access: OrderAccess.Open, lockReason: null };
    if (!RECEIVED.has(source) || shop.state === TenantState.PayAsYouGo) return open;
    const quota = quotaOf(shop);
    if (quota === null) return open;
    const trial = shop.state === TenantState.Trial;
    await this.store.lockHandling(tx, shop.id);
    const received = await this.store.countReceived(
      tx,
      shop.id,
      trial ? null : usageCycleStart(shop, now),
    );
    // LIM-01: the one this order makes, warned of with its write.
    await this.warnings.check(tx, {
      tenantId: shop.id,
      metric: trial ? UsageMetric.OrdersTotal : UsageMetric.OrdersMonthly,
      used: received + 1,
      limit: quota,
    });
    return received < quota
      ? open
      : { access: OrderAccess.Locked, lockReason: OrderLockReason.Quota };
  }

  /** OQ-12, OQ-14: the shop's quota, what it has received against it, and how many orders wait locked. */
  async figures(
    shop: QuotaShop,
    now: Date,
  ): Promise<{ quota: number | null; received: number; locked: number; trial: boolean }> {
    const trial = shop.state === TenantState.Trial;
    return this.store.run(shop.id, async (tx) => ({
      quota: quotaOf(shop),
      received: await this.store.countReceived(
        tx,
        shop.id,
        trial ? null : usageCycleStart(shop, now),
      ),
      locked: await this.store.countQuotaLocked(tx, shop.id),
      trial,
    }));
  }

  /**
   * OVER-QUOTA-ORDERS-DESIGN §4 (the operator console): the shop's orders locked past the quota now, and those of them
   * placed in this usage cycle (a trial's whole life).
   */
  async lockedFigures(shop: QuotaShop, now: Date): Promise<{ locked: number; thisCycle: number }> {
    const since = shop.state === TenantState.Trial ? null : usageCycleStart(shop, now);
    return this.store.run(shop.id, async (tx) => ({
      locked: await this.store.countQuotaLocked(tx, shop.id),
      thisCycle: await this.store.countQuotaLocked(tx, shop.id, since),
    }));
  }

  /**
   * OQ-3, OQ-4, OQ-8, OQ-17: opens one order locked past the quota -- name, phone, address, note and every action at
   * once -- and makes its customer as an open order's. `credits` charges the unlock (refused short of it), `auto` charges
   * it only when the credits cover it (else the order stays as it is), `free` charges nothing. An order not locked past
   * the quota is returned as it is, so a second tap charges nothing.
   */
  async unlockWithin(
    tx: Transaction,
    shop: Pick<QuotaShop, 'id' | 'state'>,
    order: OrderRecord,
    who: ResolvedActor,
    pay: UnlockPay,
    now: Date,
  ): Promise<OrderRecord> {
    if (order.access !== OrderAccess.Locked || order.lockReason !== OrderLockReason.Quota) {
      return order;
    }
    if (order.statusOverride === StatusOverride.Cancelled) {
      throw new ApiError('conflict', 'OrderIsCancelled', {});
    }
    // OQ-5: a trial's orders open only with a plan.
    if (pay !== 'free' && shop.state === TenantState.Trial) {
      throw new ApiError('conflict', 'TrialOrderLocked', {});
    }
    const reference = {
      kind: 'quota_unlock' as const,
      orderId: order.id,
      orderNumber: order.orderNumber,
    };
    let charged: string | null = null;
    if (pay === 'auto') {
      if (!(await this.charges.coversWithin(tx, shop.id, await this.charges.priceOf(reference)))) {
        return order;
      }
    }
    if (pay !== 'free') {
      charged = (await this.charges.chargeWithin(tx, shop.id, reference))?.amount ?? null;
    }
    const customerId =
      order.customerId ??
      (order.customerPhone !== null && order.customerErasedAt === null
        ? await this.customers.claimWithin(tx, shop.id, order.customerPhone)
        : null);
    const opened = await this.store.updateOrder(tx, shop.id, order.id, {
      access: OrderAccess.Open,
      phoneShownAt: now,
      phoneShownBy: who.id,
      customerId,
    });
    await this.customers.recountWithin(tx, shop.id, [customerId]);
    await this.activity.record(
      tx,
      shop.id,
      who,
      AuditAction.OrderUnlocked,
      { type: 'order', id: order.id },
      {
        orderNumber: order.orderNumber,
        step: 'quota',
        charged: charged === null ? null : fromPaisa(-toPaisa(charged)),
        pay,
      },
    );
    return opened;
  }

  /**
   * OQ-12: every order locked past the quota, opened together for the credits the seller saw -- one ledger line an order.
   * Refused, with nothing charged, when the credits fall short or the total grew since (an order arrived meanwhile).
   */
  async unlockAllWithin(
    tx: Transaction,
    shop: Pick<QuotaShop, 'id' | 'state'>,
    who: ResolvedActor,
    seenCredits: number,
    now: Date,
  ): Promise<{ unlocked: string[]; charged: string }> {
    if (shop.state === TenantState.Trial) throw new ApiError('conflict', 'TrialOrderLocked', {});
    const ids = await this.store.quotaLockedIds(tx, shop.id, null);
    // A rate is kept to four decimals (`10.0000`): read as a rate, rounded to the paisa as each charge is.
    const each = rateToPaisa(await this.charges.rate(RateKey.QuotaUnlock));
    const total = fromPaisa(each * BigInt(ids.length));
    if (toPaisa(total) > BigInt(seenCredits)) {
      throw new ApiError('conflict', 'OverLimitAmountChanged', { credits: Number(toPaisa(total)) });
    }
    await this.charges.requireWithin(tx, shop.id, total);
    for (const id of ids) {
      const order = await this.store.findOrder(tx, shop.id, id, true);
      if (order) await this.unlockWithin(tx, shop, order, who, 'credits', now);
    }
    return { unlocked: ids, charged: total };
  }

  /**
   * OQ-7: a plan whose quota is bigger than the one the orders were locked under opens the locked orders it has room for,
   * oldest first, free: room = the new quota less the orders received this cycle and not locked. Unlimited opens them all.
   * How many it opened.
   */
  async openWithinQuotaWithin(
    tx: Transaction,
    shop: QuotaShop,
    who: ResolvedActor,
    now: Date,
  ): Promise<number> {
    const quota = quotaOf(shop);
    let room: number | null = null;
    if (quota !== null) {
      const open = await this.store.countReceived(tx, shop.id, usageCycleStart(shop, now), true);
      room = Math.max(0, quota - open);
      if (room === 0) return 0;
    }
    const ids = await this.store.quotaLockedIds(tx, shop.id, room);
    for (const id of ids) {
      const order = await this.store.findOrder(tx, shop.id, id, true);
      if (order) await this.unlockWithin(tx, shop, order, who, 'free', now);
    }
    return ids.length;
  }
}

/**
 * OQ-7: whether a plan change gives the shop a bigger quota than its locked orders were locked under: from a trial to any
 * plan, or to a plan with more orders a month (unlimited is more than any).
 */
export function quotaGrows(
  before: { state: TenantState; planLimits: PlanLimits | null },
  after: { planLimits: PlanLimits | null },
): boolean {
  const next = limitOf(after.planLimits, 'orders_handled_monthly');
  if (before.state === TenantState.Trial) return true;
  const was = limitOf(before.planLimits, 'orders_handled_monthly');
  if (was === null) return false;
  return next === null || next > was;
}
