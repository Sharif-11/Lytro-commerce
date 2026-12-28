import { Inject, Injectable } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import {
  ActorType,
  AuditAction,
  AuditResult,
  CreditPot,
  LedgerEntryType,
  LOW_BALANCE_AMOUNT,
  PlatformActorType,
  PlatformAuditAction,
  FieldProblemCode,
} from '@lytronix/validators';
import { ApiError, FieldsError } from '../../../common/api-error';
import { startOfMonthDhaka } from '../../../common/time';
import { AuditService } from '../../audit/services/audit.service';
import { PlatformAuditService } from '../../audit/services/platform-audit.service';
import { TenantService } from '../../tenancy/services/tenant.service';
import type { BalanceLedgerStore, LedgerFilters } from '../ports/balance-ledger-store';
import type { LowBalanceNotifier } from '../ports/low-balance-notifier';
import { BALANCE_LEDGER_STORE, CLOCK, LOW_BALANCE_NOTIFIER } from '../tokens';
import type { BalanceSnapshot, LedgerEntry, LedgerPage } from '../types/ledger-entry';
import { fromPaisa, toPaisa, unitsTimesRate } from './money';

// D2-11: these are the only ledger entries that count as pay-as-you-go "activity" for PYG-21's inactivity clock.
const ACTIVITY_TYPES: ReadonlySet<LedgerEntryType> = new Set([
  LedgerEntryType.OrderFee,
  LedgerEntryType.ProductFee,
  LedgerEntryType.TopUp,
]);

// PYG-02, PYG-16: the fees a pay-as-you-go shop pays -- for an order shipped, for a product created.
const PAY_AS_YOU_GO_FEES: LedgerEntryType[] = [
  LedgerEntryType.OrderFee,
  LedgerEntryType.ProductFee,
];

// BAL-13: low-balance thresholds, in paisa. A charge crosses one when it brings the balance from above it to it or
// below -- reaching exactly 0 counts, since BAL-10 stops most charges there -- never repeated while already past.
const LOW_BALANCE_THRESHOLDS_PAISA: readonly bigint[] = [BigInt(LOW_BALANCE_AMOUNT) * 100n, 0n];

// BAL-14: a CSV covers the whole filtered range, not one page -- capped so one tenant's statement can't
// produce an unbounded response.
const EXPORT_ROW_CAP = 10000;

export interface ChargeInput {
  tenantId: string;
  type: LedgerEntryType;
  reference?: unknown;
  /** SMS-06: how far this specific charge may take the balance negative. Default 0 (BAL-10). */
  overdraftFloor?: string;
  /** Provide either this (a flat amount) or units + rateUsed, never both (BAL-16). */
  amount?: string;
  units?: string;
  rateUsed?: string;
  /**
   * PREPAID-PLAN PP-10: paying for a plan, which only top-up credits may do -- the prepaid pot is left alone and the top-up
   * pot alone must cover it.
   */
  topUpOnly?: boolean;
}

export interface CreditInput {
  tenantId: string;
  type: LedgerEntryType;
  amount: string;
  reference?: unknown;
}

/** PREPAID-PLAN §10.3: the reference of the entry that cancels a shop's prepaid credits. */
export const PREPAID_CANCELLED = 'prepaid_cancelled';
/** PREPAID-PLAN PP-8: the reference kind of a plan payment's prepaid credits. */
export const PLAN_CREDIT = 'plan_credit';

/** Why a shop's prepaid credits were cancelled (PP-13, PP-17, §5.1). */
export type PrepaidCancelReason = 'lapsed' | 'closed' | 'payment_reversed';

/**
 * The balance ledger (BAL-01 to BAL-18): atomic charge/credit, freeze/unfreeze, statement reads, operator
 * adjustments. Every write joins the caller's own transaction (`tx`) when one is given — a charge is never its
 * own transaction apart from whatever business action triggered it (e.g. a courier booking, PYG-02). A method
 * ending in `Standalone` opens its own transaction, for a caller — this module's own controllers, today — that
 * has no transaction open yet.
 */
@Injectable()
export class BalanceService {
  constructor(
    @Inject(BALANCE_LEDGER_STORE) private readonly ledger: BalanceLedgerStore,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(PlatformAuditService) private readonly platformAudit: PlatformAuditService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(LOW_BALANCE_NOTIFIER) private readonly notifier: LowBalanceNotifier,
    @Inject(CLOCK) private readonly clock: () => Date,
  ) {}

  runStandalone<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.ledger.run(tenantId, work);
  }

  /**
   * BAL-02, PREPAID-PLAN PP-11: a charge, from the prepaid pot first and the top-up pot for the rest. A charge that draws on
   * both is two entries in this transaction, the second naming the first as `splitOf`; the caller gets one entry for the
   * whole charge (the first's id, the whole amount), so a reversal naming it gives each part back to its pot.
   */
  async charge(tx: Transaction, input: ChargeInput): Promise<LedgerEntry> {
    const paisa = this.paisaOf(input);
    // BAL-02: an entry is a balance change. Nothing to charge is a caller's mistake, never an empty entry, and a
    // negative charge would be a credit in disguise.
    if (paisa <= 0n) {
      throw new Error('charge amount must be positive');
    }
    const floor = input.overdraftFloor ?? '0';
    if (input.topUpOnly === true) {
      return this.applyDelta(tx, input.tenantId, {
        type: input.type,
        signedAmount: fromPaisa(-paisa),
        reference: input.reference,
        units: input.units,
        rateUsed: input.rateUsed,
        overdraftFloor: floor,
        pot: CreditPot.TopUp,
        topUpOnly: true,
      });
    }
    const balance = await this.tenants.lockBalanceForUpdate(tx, input.tenantId);
    if (!balance) throw new Error('tenant not found');
    const prepaidPaisa = toPaisa(balance.prepaid);
    const fromPrepaid = prepaidPaisa < paisa ? (prepaidPaisa > 0n ? prepaidPaisa : 0n) : paisa;
    const fromTopUp = paisa - fromPrepaid;
    const whole = {
      type: input.type,
      reference: input.reference,
      units: input.units,
      rateUsed: input.rateUsed,
      overdraftFloor: floor,
    };
    if (fromTopUp === 0n) {
      return this.applyDelta(tx, input.tenantId, {
        ...whole,
        signedAmount: fromPaisa(-paisa),
        pot: CreditPot.Prepaid,
      });
    }
    if (fromPrepaid === 0n) {
      return this.applyDelta(tx, input.tenantId, {
        ...whole,
        signedAmount: fromPaisa(-paisa),
        pot: CreditPot.TopUp,
      });
    }
    // The floor is checked once, on the whole charge, before either part is written: a split never half-happens.
    await this.assertCovers(tx, input.tenantId, balance.amount, paisa, floor);
    const first = await this.applyDelta(tx, input.tenantId, {
      ...whole,
      signedAmount: fromPaisa(-fromPrepaid),
      pot: CreditPot.Prepaid,
      overdraftFloor: undefined,
      quiet: true,
    });
    const second = await this.applyDelta(tx, input.tenantId, {
      ...whole,
      signedAmount: fromPaisa(-fromTopUp),
      reference: { ...asObject(input.reference), splitOf: first.id },
      pot: CreditPot.TopUp,
      overdraftFloor: undefined,
      quiet: true,
    });
    await this.checkLowBalanceCrossing(
      tx,
      input.tenantId,
      toPaisa(balance.amount),
      toPaisa(second.balanceAfter),
      second.balanceAfter,
    );
    return {
      ...second,
      id: first.id,
      amount: fromPaisa(-paisa),
      reference: input.reference ?? null,
    };
  }

  /**
   * PREPAID-PLAN PP-8: a plan payment's prepaid credits, given when its money is checked, in the caller's transaction. They
   * go to the prepaid pot, spent first and cancelled if the subscription lapses (PP-13).
   */
  creditPrepaid(
    tx: Transaction,
    input: { tenantId: string; amount: string; planPaymentId: string },
  ): Promise<LedgerEntry> {
    if (toPaisa(input.amount) <= 0n) throw new Error('prepaid credit must be positive');
    return this.applyDelta(tx, input.tenantId, {
      type: LedgerEntryType.TopUp,
      signedAmount: input.amount,
      reference: { kind: PLAN_CREDIT, planPaymentId: input.planPaymentId },
      overdraftFloor: undefined,
      evenIfFrozen: true,
      pot: CreditPot.Prepaid,
    });
  }

  /**
   * PREPAID-PLAN PP-13, PP-17: the shop's prepaid credits left, cancelled in one entry -- at the end of grace, on closing the
   * shop, or when the payment that gave them is reversed (`upTo`, never more than is left). Null when nothing is left.
   */
  async cancelPrepaid(
    tx: Transaction,
    tenantId: string,
    reason: PrepaidCancelReason,
    upTo?: string,
  ): Promise<LedgerEntry | null> {
    const balance = await this.tenants.lockBalanceForUpdate(tx, tenantId);
    if (!balance) throw new Error('tenant not found');
    const left = toPaisa(balance.prepaid);
    const cap = upTo === undefined ? left : toPaisa(upTo);
    const paisa = cap < left ? cap : left;
    if (paisa <= 0n) return null;
    return this.applyDelta(tx, tenantId, {
      type: LedgerEntryType.Adjustment,
      signedAmount: fromPaisa(-paisa),
      reference: { kind: PREPAID_CANCELLED, reason },
      overdraftFloor: undefined,
      evenIfFrozen: true,
      pot: CreditPot.Prepaid,
      quiet: true,
    });
  }

  /** WAL-21 (Slice 5.4b): the balance as it stands, held until the transaction ends, for a charge that may not fit. */
  async heldWithin(
    tx: Transaction,
    tenantId: string,
  ): Promise<{ amount: string; frozen: boolean }> {
    const balance = await this.tenants.lockBalanceForUpdate(tx, tenantId);
    if (!balance) throw new Error('tenant not found');
    const held = toPaisa(await this.ledger.feesHeld(tx, tenantId));
    // WAL-21 (Slice 5.7): what open checkouts hold can't be spent again.
    return { amount: fromPaisa(toPaisa(balance.amount) - held), frozen: balance.frozen };
  }

  /**
   * PREPAID-PLAN PP-10, OVER-QUOTA-ORDERS-DESIGN decision 23: what the top-up pot alone may spend now -- the balance less the
   * prepaid credits and what open checkouts hold -- held until the transaction ends.
   */
  async topUpHeldWithin(
    tx: Transaction,
    tenantId: string,
  ): Promise<{ amount: string; frozen: boolean }> {
    const balance = await this.tenants.lockBalanceForUpdate(tx, tenantId);
    if (!balance) throw new Error('tenant not found');
    const held = toPaisa(await this.ledger.feesHeld(tx, tenantId));
    const free = toPaisa(balance.amount) - toPaisa(balance.prepaid) - held;
    return { amount: fromPaisa(free > 0n ? free : 0n), frozen: balance.frozen };
  }

  chargeStandalone(input: ChargeInput): Promise<LedgerEntry> {
    return this.runStandalone(input.tenantId, (tx) => this.charge(tx, input));
  }

  async credit(tx: Transaction, input: CreditInput): Promise<LedgerEntry> {
    if (toPaisa(input.amount) <= 0n) {
      throw new Error('credit amount must be positive');
    }
    const reverses = reversedEntryId(input);
    if (reverses !== null) return this.reverse(tx, input, reverses);
    return this.applyDelta(tx, input.tenantId, {
      type: input.type,
      signedAmount: input.amount,
      reference: input.reference,
      // A credit never pushes the balance below where it already was, so the floor is irrelevant; pass the
      // most permissive floor so the shared guard never fires.
      overdraftFloor: undefined,
    });
  }

  creditStandalone(input: CreditInput): Promise<LedgerEntry> {
    return this.runStandalone(input.tenantId, (tx) => this.credit(tx, input));
  }

  /**
   * ADM-15, D8-50: a reversed manual top-up comes back off the balance in full, though some is spent and the balance goes
   * below zero, or the shop has lapsed since: the money never arrived. The caller records why.
   */
  takeBack(
    tx: Transaction,
    input: { tenantId: string; amount: string; reference: unknown },
  ): Promise<LedgerEntry> {
    return this.applyDelta(tx, input.tenantId, {
      type: LedgerEntryType.Adjustment,
      signedAmount: fromPaisa(-toPaisa(input.amount)),
      reference: input.reference,
      overdraftFloor: undefined,
      evenIfFrozen: true,
    });
  }

  /**
   * BAL-17: an operator's correction. `amount` is signed; an empty reason is refused before any write. PREPAID-PLAN §5.1: the
   * operator picks the pot, top-up by default, so a goodwill credit stays the seller's; a prepaid pot never goes below zero.
   */
  async adjustStandalone(input: {
    tenantId: string;
    amount: string;
    reason: string;
    operatorId: string;
    pot?: CreditPot;
  }): Promise<LedgerEntry> {
    if (input.reason.trim().length === 0) {
      throw new FieldsError([{ field: 'reason', problem: FieldProblemCode.Required }]);
    }
    const pot = input.pot ?? CreditPot.TopUp;
    const entry = await this.runStandalone(input.tenantId, async (tx) => {
      if (pot === CreditPot.Prepaid) {
        const balance = await this.tenants.lockBalanceForUpdate(tx, input.tenantId);
        if (!balance) throw new Error('tenant not found');
        if (toPaisa(balance.prepaid) + toPaisa(input.amount) < 0n) {
          throw new FieldsError([{ field: 'amount', problem: FieldProblemCode.TooLarge }]);
        }
      }
      const applied = await this.applyDelta(tx, input.tenantId, {
        type: LedgerEntryType.Adjustment,
        signedAmount: input.amount,
        reference: { reason: input.reason, operatorId: input.operatorId },
        // An operator adjustment is itself the authority for crossing BAL-10's floor; it is a correction, not an
        // ordinary spend, and never reversed automatically.
        overdraftFloor: undefined,
        pot,
      });
      // AUD-08, ADM-04: the shop sees the correction in its own activity log as "Platform support", with the
      // reason, in the same transaction as the ledger entry.
      await this.audit.record(tx, {
        tenantId: input.tenantId,
        actorType: ActorType.PlatformSupport,
        actorId: null,
        action: AuditAction.BalanceAdjusted,
        targetType: 'tenant',
        targetId: input.tenantId,
        result: AuditResult.Success,
        summary: { amount: input.amount, reason: input.reason },
      });
      // ADM-08: the platform's own record joins the same transaction, so no adjustment ever stands unrecorded.
      await this.platformAudit.recordWithin(tx, {
        actorType: PlatformActorType.Operator,
        actorId: input.operatorId,
        action: PlatformAuditAction.BalanceAdjusted,
        targetType: 'tenant',
        targetId: input.tenantId,
        result: AuditResult.Success,
        ip: null,
        summary: { amount: input.amount, reason: input.reason, pot },
      });
      return applied;
    });
    return entry;
  }

  /**
   * LIF-20/21, BAL-18: when an owner whose shop was deleted opens a new one, each deleted shop's remaining
   * balance moves into it -- one `carry_over` entry on each side, each naming the other shop, in the caller's own
   * transaction (the new shop's creation). The deleted shop's balance is frozen; this move is the one exception,
   * since it is not a spend, and no low-balance notice fires for a shop that no longer exists. A balance at or
   * below zero stays where it is. The deleted shop's row is locked first, so two new shops opened at once can never
   * both move the same balance; each entry's own insert then locks and moves its shop's balance.
   */
  async carryOverFromDeletedShops(
    tx: Transaction,
    subscriberId: string,
    toTenantId: string,
  ): Promise<void> {
    const sources = await this.tenants.findDeletedShopsOf(tx, subscriberId);
    for (const source of sources) {
      const from = await this.tenants.lockBalanceForUpdate(tx, source.id);
      if (!from || toPaisa(from.amount) <= 0n) continue;
      await this.ledger.insert(tx, {
        tenantId: source.id,
        type: LedgerEntryType.CarryOver,
        amount: fromPaisa(-toPaisa(from.amount)),
        reference: { toTenantId },
      });
      await this.ledger.insert(tx, {
        tenantId: toTenantId,
        type: LedgerEntryType.CarryOver,
        amount: from.amount,
        reference: { fromTenantId: source.id },
      });
    }
  }

  /** BAL-07/09: makes the balance usable again (plan purchase, pay-as-you-go activation). */
  freeze(tx: Transaction, tenantId: string): Promise<void> {
    return this.tenants.setBalanceFrozen(tx, tenantId, true);
  }

  unfreeze(tx: Transaction, tenantId: string): Promise<void> {
    return this.tenants.setBalanceFrozen(tx, tenantId, false);
  }

  /** BAL-01, BAL-08: the current amount and whether it is frozen. */
  async current(tenantId: string): Promise<BalanceSnapshot> {
    return this.runStandalone(tenantId, async (tx) => {
      // A read takes no lock, so a balance page never waits behind a charge, nor holds one up.
      const row = await this.tenants.findBalance(tx, tenantId);
      if (!row) throw new Error('tenant not found');
      return {
        amount: row.amount,
        prepaid: row.prepaid,
        frozen: row.frozen,
        held: await this.ledger.feesHeld(tx, tenantId),
      };
    });
  }

  /**
   * PYG-02, PYG-16: the pay-as-you-go fees -- for orders shipped and products created -- charged since the 1st of this
   * month in Asia/Dhaka, as a positive amount: the pay-as-you-go page's "Fees this month" (Slice 11.5a.2).
   */
  async feesThisMonth(tenantId: string): Promise<string> {
    const since = startOfMonthDhaka(this.clock());
    const total = await this.runStandalone(tenantId, (tx) =>
      this.ledger.sumSince(tx, tenantId, PAY_AS_YOU_GO_FEES, since),
    );
    return fromPaisa(-toPaisa(total));
  }

  /**
   * OVER-QUOTA-ORDERS-DESIGN §4 (the operator console): the order unlocks charged since `since` (OQ-4), how many and
   * what they came to, as a positive amount.
   */
  async unlocksSince(tenantId: string, since: Date): Promise<{ count: number; amount: string }> {
    const tally = await this.runStandalone(tenantId, (tx) =>
      this.ledger.tallySince(tx, tenantId, [LedgerEntryType.QuotaUnlock], since),
    );
    return { count: tally.count, amount: fromPaisa(-toPaisa(tally.amount)) };
  }

  /** BAL-14: the statement, newest first, keyset-paginated. */
  async statement(
    tenantId: string,
    filters: LedgerFilters,
    cursor: number | null,
    limit: number,
  ): Promise<LedgerPage> {
    const rows = await this.runStandalone(tenantId, (tx) =>
      this.ledger.list(tx, tenantId, filters, cursor, limit + 1),
    );
    const hasMore = rows.length > limit;
    const entries = hasMore ? rows.slice(0, limit) : rows;
    const last = entries[entries.length - 1];
    return { entries, nextCursor: hasMore && last ? last.id : null };
  }

  /** BAL-14: the whole filtered range for a CSV export, not one page -- reuses `statement`'s own store read,
   * just with no cursor and a cap generous enough to never silently truncate a real tenant's statement. */
  statementAll(tenantId: string, filters: LedgerFilters): Promise<LedgerEntry[]> {
    return this.runStandalone(tenantId, (tx) =>
      this.ledger.list(tx, tenantId, filters, null, EXPORT_ROW_CAP),
    );
  }

  private paisaOf(input: ChargeInput): bigint {
    if (input.units !== undefined && input.rateUsed !== undefined) {
      if (input.amount !== undefined) {
        throw new Error('provide either amount or units+rateUsed, not both');
      }
      return unitsTimesRate(input.units, input.rateUsed);
    }
    if (input.amount === undefined) throw new Error('provide amount or units+rateUsed');
    return toPaisa(input.amount);
  }

  /**
   * The one place every balance change actually happens (BAL-02, BAL-11): locks the tenant row, checks frozen
   * (BAL-07/08) and the overdraft floor (BAL-10), and writes the ledger entry. The entry's insert is the balance
   * change: the database moves the balance and fills balance_after from the row this lock holds, and refuses any
   * other change to it (migration 0055). Then fires the low-balance notice (BAL-13) if a threshold was crossed
   * downward. `signedAmount` is already signed — negative for a charge, positive for a credit.
   */
  /**
   * PREPAID-PLAN §5.1: a reversal gives each part of the charge back to the pot it came from; a prepaid part whose credits
   * were cancelled since is not given back. A reversal naming no charge of this shop goes to the top-up pot, as before.
   */
  private async reverse(
    tx: Transaction,
    input: CreditInput,
    reverses: number,
  ): Promise<LedgerEntry> {
    const parts = await this.ledger.partsOf(tx, input.tenantId, reverses);
    const prepaidCharged = parts
      .filter((p) => p.pot === CreditPot.Prepaid && toPaisa(p.amount) < 0n)
      .reduce((sum, p) => sum - toPaisa(p.amount), 0n);
    let owed = toPaisa(input.amount);
    let toPrepaid = prepaidCharged < owed ? prepaidCharged : owed;
    if (toPrepaid > 0n && (await this.ledger.prepaidCancelledAfter(tx, input.tenantId, reverses))) {
      owed -= toPrepaid;
      toPrepaid = 0n;
    }
    const toTopUp = owed - toPrepaid;
    const base = { type: input.type, overdraftFloor: undefined };
    let last: LedgerEntry | null = null;
    if (toPrepaid > 0n) {
      last = await this.applyDelta(tx, input.tenantId, {
        ...base,
        signedAmount: fromPaisa(toPrepaid),
        reference: input.reference,
        pot: CreditPot.Prepaid,
      });
    }
    if (toTopUp > 0n) {
      last = await this.applyDelta(tx, input.tenantId, {
        ...base,
        signedAmount: fromPaisa(toTopUp),
        reference:
          last === null ? input.reference : { ...asObject(input.reference), splitOf: last.id },
        pot: CreditPot.TopUp,
      });
    }
    if (last === null) {
      // Everything owed was prepaid credit cancelled meanwhile: nothing comes back, and nothing is written (BAL-02).
      const balance = await this.tenants.lockBalanceForUpdate(tx, input.tenantId);
      if (!balance) throw new Error('tenant not found');
      return {
        id: reverses,
        type: input.type,
        amount: '0.00',
        units: null,
        rateUsed: null,
        reference: input.reference ?? null,
        balanceAfter: balance.amount,
        pot: CreditPot.Prepaid,
        createdAt: this.clock(),
      };
    }
    return last;
  }

  /** BAL-10, WAL-21: the whole charge against the floor, less what open checkouts hold. */
  private async assertCovers(
    tx: Transaction,
    tenantId: string,
    amount: string,
    paisa: bigint,
    floor: string,
  ): Promise<void> {
    const held = toPaisa(await this.ledger.feesHeld(tx, tenantId));
    if (toPaisa(amount) - paisa - held < toPaisa(floor)) {
      throw new ApiError('quota_exceeded', 'InsufficientBalance', { balance: amount });
    }
  }

  private async applyDelta(
    tx: Transaction,
    tenantId: string,
    input: {
      type: LedgerEntryType;
      signedAmount: string;
      reference?: unknown;
      units?: string;
      rateUsed?: string;
      overdraftFloor?: string;
      evenIfFrozen?: boolean;
      /** PREPAID-PLAN §10.3: the pot the entry moves; top-up when left out. */
      pot?: CreditPot;
      /** PP-10: the floor is checked on the top-up pot alone (paying a plan). */
      topUpOnly?: boolean;
      /** A split charge's part, or a cancel: the caller fires the low-balance check once, for the whole. */
      quiet?: boolean;
    },
  ): Promise<LedgerEntry> {
    const balance = await this.tenants.lockBalanceForUpdate(tx, tenantId);
    if (!balance) throw new Error('tenant not found');
    if (balance.frozen && input.evenIfFrozen !== true) {
      throw new ApiError('tenant_offline', 'BalanceFrozen', {});
    }
    const beforePaisa = toPaisa(balance.amount);
    const deltaPaisa = toPaisa(input.signedAmount);
    const spendable =
      input.topUpOnly === true ? beforePaisa - toPaisa(balance.prepaid) : beforePaisa;
    const afterPaisa = spendable + deltaPaisa;
    // WAL-21 (Slice 5.7): what open checkouts hold can't be spent on anything else.
    const held =
      input.overdraftFloor === undefined ? 0n : toPaisa(await this.ledger.feesHeld(tx, tenantId));
    if (input.overdraftFloor !== undefined && afterPaisa - held < toPaisa(input.overdraftFloor)) {
      throw new ApiError('quota_exceeded', 'InsufficientBalance', {
        balance: fromPaisa(spendable),
      });
    }
    const entry = await this.ledger.insert(tx, {
      tenantId,
      type: input.type,
      amount: input.signedAmount,
      units: input.units ?? null,
      rateUsed: input.rateUsed ?? null,
      reference: input.reference ?? null,
      pot: input.pot ?? CreditPot.TopUp,
    });
    if (ACTIVITY_TYPES.has(input.type)) {
      await this.tenants.touchActivity(tx, tenantId, this.clock());
    }
    if (input.quiet === true) return entry;
    await this.checkLowBalanceCrossing(
      tx,
      tenantId,
      beforePaisa,
      toPaisa(entry.balanceAfter),
      entry.balanceAfter,
    );
    return entry;
  }

  private async checkLowBalanceCrossing(
    tx: Transaction,
    tenantId: string,
    beforePaisa: bigint,
    afterPaisa: bigint,
    afterAmount: string,
  ): Promise<void> {
    for (const threshold of LOW_BALANCE_THRESHOLDS_PAISA) {
      if (beforePaisa > threshold && afterPaisa <= threshold) {
        await this.notifier.notifyCrossed(tx, tenantId, threshold, afterAmount);
      }
    }
  }
}

/** A reference as an object to add to; a reference that isn't one is kept under `was`. */
function asObject(reference: unknown): Record<string, unknown> {
  if (reference === null || reference === undefined) return {};
  if (typeof reference === 'object' && !Array.isArray(reference)) {
    return { ...(reference as Record<string, unknown>) };
  }
  return { was: reference };
}

/** PREPAID-PLAN §5.1: the charge a reversal names, when it names one (SMS-08's `reverses`). */
function reversedEntryId(input: CreditInput): number | null {
  if (input.type !== LedgerEntryType.Reversal) return null;
  const reference = input.reference;
  if (reference === null || typeof reference !== 'object') return null;
  const reverses = (reference as { reverses?: unknown }).reverses;
  const id = typeof reverses === 'string' ? Number(reverses) : reverses;
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : null;
}
