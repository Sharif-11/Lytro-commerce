import { Inject, Injectable } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import {
  allowanceOf,
  LedgerEntryType,
  limitOf,
  RateKey,
  UsageMetric,
  type KeptOverLimit,
  type OverLimitKey,
  type OverLimitRates,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { TenantSummaries } from '../../tenancy/services/tenant-summaries.service';
import { TenantService } from '../../tenancy/services/tenant.service';
import type { BalanceLedgerStore } from '../ports/balance-ledger-store';
import { BALANCE_LEDGER_STORE } from '../tokens';
import type { LedgerEntry } from '../types/ledger-entry';
import { BalanceService } from './balance.service';
import { RateService } from './rate.service';
import { fromPaisa, rateToPaisa, toPaisa } from './money';

/** What one charge past a plan's limit is for, as its ledger entry names it. */
export type OverLimitCharge =
  | { kind: 'quota_unlock'; orderId: string; orderNumber: string }
  | { kind: 'product'; productId: string }
  | { kind: 'storage'; mb: number; mediaIds: string[]; productId?: string }
  | { kind: 'seat'; staffId: string };

/** The credits the seller holds to spend now -- the balance less what open checkouts hold -- and whether it is frozen. */
export interface CreditsHeld {
  amount: string;
  frozen: boolean;
}

/** The rate each charge is priced at. */
const RATE_OF: Readonly<Record<OverLimitCharge['kind'], RateKey>> = {
  quota_unlock: RateKey.QuotaUnlock,
  product: RateKey.OverLimitProduct,
  storage: RateKey.StoragePerMb,
  seat: RateKey.OverLimitSeat,
};

const TYPE_OF: Readonly<Record<OverLimitCharge['kind'], LedgerEntryType>> = {
  quota_unlock: LedgerEntryType.QuotaUnlock,
  // OQ-P2: a product past the plan is charged through the product fee's entry, its reference saying why.
  product: LedgerEntryType.ProductFee,
  storage: LedgerEntryType.StorageOver,
  seat: LedgerEntryType.SeatOver,
};

/**
 * OVER-QUOTA-ORDERS-DESIGN decision 23 (the owner, 2026-12-23): which credits pay what. The one place it is decided.
 * - A renewal's fee and a move to a smaller plan's fee (RF-1, OQ-D2): the top-up pot only ("renewal can't use the free
 *   credit"); short of it, the whole fee goes into the one payment and the credits stay.
 * - Every charge between renewals on the shop's own plan (an order unlock, a product, an MB, a seat past the limit): any
 *   credits, the plan's first (BalanceService.charge's order) -- the charges' default.
 */
export const PLAN_FEE_POTS: 'topup' | 'any' = 'topup';

/** The ledger reference kind of a product charged past the plan's products, beside pay-as-you-go's own product fee. */
export const OVER_LIMIT_PRODUCT = 'over_limit';

/** The limits past which a trial is offered a plan only (§3a). */
export type TrialLimit = 'products' | 'storage' | 'staff';

/** Each trial limit's usage metric, and the field its refusal names the trial's own figure in. */
const TRIAL_LIMITS: Readonly<Record<TrialLimit, { metric: UsageMetric; field: string }>> = {
  products: { metric: UsageMetric.Products, field: 'products' },
  storage: { metric: UsageMetric.Storage, field: 'storage_mb' },
  staff: { metric: UsageMetric.Seats, field: 'seats' },
};

/**
 * OVER-QUOTA-ORDERS-DESIGN §3a (the owner, 2026-12-25): a trial past its products, storage or staff seats is offered a
 * plan only ("প্ল্যান নিন") -- never a credits sheet, and a yes sent anyway is refused too. Whoever asks gets the same
 * answer: taking a plan is the owner's, and the screens say so. `allowed` is the trial's own figure for the limit (its
 * products, MB or seats); no credits figure is ever named.
 */
export function trialLimitReached(limit: TrialLimit, allowed: number | null): ApiError {
  const { metric, field } = TRIAL_LIMITS[limit];
  return new ApiError('plan_limit_reached', 'TrialLimitReached', {
    trial: true,
    limit,
    metric,
    ...(allowed === null ? {} : { [field]: allowed }),
  });
}

/**
 * OVER-QUOTA-ORDERS-DESIGN OQ-4, OQ-P2, OQ-S1, decision 22: what passing a plan's limit costs, each from the shop's
 * credits in the caller's transaction at the rate as it stands (RAT-04), so a save that fails takes its charge with it.
 * Credits short, or frozen, refuse the charge with `quota_exceeded` and nothing is written; a rate the operator set to
 * nothing charges nothing (null).
 */
@Injectable()
export class OverLimitCharges {
  constructor(
    @Inject(BalanceService) private readonly balance: BalanceService,
    @Inject(RateService) private readonly rates: RateService,
    @Inject(BALANCE_LEDGER_STORE) private readonly ledger: BalanceLedgerStore,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(TenantSummaries) private readonly summaries: TenantSummaries,
  ) {}

  /**
   * OQ-D11: the limit a shop is held to under `key` when it adds one more: its limit (its plan's, overrides and add-ons
   * laid on) plus what it keeps past it from a limit the operator lowered -- lowered first to what it holds now (`held`,
   * before the one it adds) and written so, for it never grows: deleting and adding again costs, and the renewal fee
   * counts past it. It is never more than `held`, so the one added past the limit always costs. In the caller's
   * transaction, under the lock the limit's check holds. `limit` is the caller's; what is kept is lowered against the
   * shop's limits read now, never a copy cached from before its plan last changed. Unlimited is null.
   */
  async allowanceWithin(
    tx: Transaction,
    tenantId: string,
    key: OverLimitKey,
    limit: number | null,
    held: number,
  ): Promise<number | null> {
    if (limit === null) return null;
    const kept = (await this.tenants.keptOverLimit(tx, tenantId))[key];
    if (kept === 0) return limit;
    const now = limitOf((await this.summaries.findById(tenantId))?.planLimits ?? null, key);
    if (now === null || held < now) return now;
    const allowance = allowanceOf(now, kept, held) ?? now;
    if (allowance - now < kept) {
      await this.tenants.setKeptOverLimit(tx, tenantId, { [key]: allowance - now });
    }
    return allowance;
  }

  /** OQ-D11: what the shop keeps past its plan's limits now, as last written; nothing kept is 0. */
  keptWithin(tx: Transaction, tenantId: string): Promise<Required<KeptOverLimit>> {
    return this.tenants.keptOverLimit(tx, tenantId);
  }

  /** The four rates as they stand, in taka. */
  async rates4(): Promise<OverLimitRates & { unlock: string }> {
    const [unlock, product, mb, seat] = await Promise.all([
      this.rate(RateKey.QuotaUnlock),
      this.rate(RateKey.OverLimitProduct),
      this.rate(RateKey.StoragePerMb),
      this.rate(RateKey.OverLimitSeat),
    ]);
    return { unlock, product, mb, seat };
  }

  /** A rate as it stands, in taka; a rate never seeded is a deploy fault. */
  async rate(key: RateKey): Promise<string> {
    const rate = await this.rates.current(key);
    if (!rate) throw new Error(`${key} rate is not seeded`);
    return rate.value;
  }

  /** What one charge would be now, in taka: the rate, x its MB for storage. */
  async priceOf(charge: OverLimitCharge): Promise<string> {
    const paisa = rateToPaisa(await this.rate(RATE_OF[charge.kind]));
    return fromPaisa(charge.kind === 'storage' ? paisa * BigInt(charge.mb) : paisa);
  }

  /**
   * Decision 23: the credits a renewal's or a smaller plan's fee may be paid from -- the top-up pot alone, never the plan's
   * own included credits -- held until the transaction ends.
   */
  planFeeCreditsWithin(tx: Transaction, tenantId: string): Promise<CreditsHeld> {
    return PLAN_FEE_POTS === 'topup'
      ? this.balance.topUpHeldWithin(tx, tenantId)
      : this.balance.heldWithin(tx, tenantId);
  }

  /** The credits the shop may spend now, held until the transaction ends. */
  heldWithin(tx: Transaction, tenantId: string): Promise<CreditsHeld> {
    return this.balance.heldWithin(tx, tenantId);
  }

  /** Whether the shop's credits, less what open checkouts hold, cover `amount` taka now; frozen covers nothing. */
  async coversWithin(tx: Transaction, tenantId: string, amount: string): Promise<boolean> {
    const held = await this.balance.heldWithin(tx, tenantId);
    return !held.frozen && toPaisa(held.amount) >= toPaisa(amount);
  }

  /**
   * Refuses unless the credits cover `amount` taka: `quota_exceeded` with what they need and hold, which every limit's
   * sheet shows (the top-up leading, OQ-P1, `oq-low`).
   */
  async requireWithin(tx: Transaction, tenantId: string, amount: string): Promise<void> {
    const held = await this.balance.heldWithin(tx, tenantId);
    if (held.frozen) throw new ApiError('tenant_offline', 'BalanceFrozen', {});
    if (toPaisa(held.amount) < toPaisa(amount)) {
      throw new ApiError('quota_exceeded', 'InsufficientBalance', {
        balance: held.amount,
        needed: amount,
      });
    }
  }

  /**
   * One charge, at the rate as it stands; refused when the credits fall short. Null when the rate is nothing. `capCredits`
   * is the most it may take (OQ-S4: what the seller said yes to).
   */
  async chargeWithin(
    tx: Transaction,
    tenantId: string,
    charge: OverLimitCharge,
    capCredits?: number,
  ): Promise<LedgerEntry | null> {
    const rate = await this.rate(RATE_OF[charge.kind]);
    const price = toPaisa(await this.priceOf(charge));
    const cap = capCredits === undefined ? price : BigInt(capCredits);
    const amount = fromPaisa(price < cap ? price : cap);
    if (toPaisa(amount) === 0n) return null;
    await this.requireWithin(tx, tenantId, amount);
    const { kind, ...named } = charge;
    return this.balance.charge(tx, {
      tenantId,
      type: TYPE_OF[kind],
      amount,
      rateUsed: rate,
      reference:
        kind === 'product' ? { ...named, kind: OVER_LIMIT_PRODUCT, rate } : { ...named, rate },
    });
  }

  /**
   * RF-1, RF-6: one line of a plan's fee for what is held past it, in the activation's transaction, from the credits
   * PLAN_FEE_POTS allows (decision 23: the top-up pot alone). They pay what they hold of it, never below nothing (they
   * were enough when it was quoted; a spend since takes only what is left). Null when nothing is charged.
   */
  async chargePlanLineWithin(
    tx: Transaction,
    tenantId: string,
    line: { key: OverLimitKey; extra: number; amount: string },
    planPaymentId: string,
    months: number,
  ): Promise<LedgerEntry | null> {
    const held = await this.planFeeCreditsWithin(tx, tenantId);
    if (held.frozen) return null;
    const due = toPaisa(line.amount);
    const can = toPaisa(held.amount);
    const paisa = due < can ? due : can;
    if (paisa <= 0n) return null;
    return this.balance.charge(tx, {
      tenantId,
      type: LedgerEntryType.PlanOverLimit,
      amount: fromPaisa(paisa),
      reference: { planPaymentId, key: line.key, extra: line.extra, months },
      topUpOnly: PLAN_FEE_POTS === 'topup',
    });
  }

  /**
   * RF-5: a rejected plan payment gives back every fee line it took (each to the pot it came from) and takes back the
   * credits it bought for the fee -- they never arrived. Runs once: what was given back no longer names the payment.
   */
  async undoPlanPaymentWithin(
    tx: Transaction,
    tenantId: string,
    planPaymentId: string,
  ): Promise<void> {
    for (const entry of await this.ledger.ofPlanPayment(tx, tenantId, planPaymentId)) {
      const paisa = toPaisa(entry.amount);
      if (entry.type === LedgerEntryType.PlanOverLimit && paisa < 0n) {
        await this.balance.credit(tx, {
          tenantId,
          type: LedgerEntryType.Reversal,
          amount: fromPaisa(-paisa),
          reference: { reverses: entry.id, rejectedPlanPayment: planPaymentId },
        });
      } else if (entry.type === LedgerEntryType.TopUp && paisa > 0n) {
        await this.balance.takeBack(tx, {
          tenantId,
          amount: entry.amount,
          reference: { kind: 'over_limit_payment_rejected', rejectedPlanPayment: planPaymentId },
        });
      }
    }
  }
}
