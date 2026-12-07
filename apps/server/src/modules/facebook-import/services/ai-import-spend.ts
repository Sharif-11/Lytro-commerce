import { Inject, Injectable } from '@nestjs/common';
import type { SelectFacebookImportRun, Transaction } from '@lytronix/db';
import { LedgerEntryType, limitOf, TenantState, UsageMetric } from '@lytronix/validators';
import { startOfMonthDhaka, usageCycleStart } from '../../../common/time';
import { BalanceService } from '../../balance/services/balance.service';
import type { TenantSummary } from '../../tenancy/types/tenant-summary';
import { UsageWarnings } from '../../usage-warnings/services/usage-warnings';
import type { FacebookImportStore } from '../ports/facebook-import-store';
import { FACEBOOK_IMPORT_STORE } from '../ports/facebook-import-ports';
import {
  type AiPayment,
  type AiUsage,
  costOf,
  paymentFor,
  round2,
  TRIAL_AI_POSTS,
} from '../rules/ai-spend';
import type { AiImportConfig } from './ai-import-settings';

// FC-83: warned at 80% of the plan's free taka, as SMS spend is.
const ALLOWANCE_SHARES = [80] as const;

/** FC-62, FC-63, FC-65: the shop's AI figures for the start sheet. */
export interface AiAllowance {
  // FC-62: the plan's free taka this billing month, and what is left of it (null: no allowance).
  monthlyBdt: number | null;
  freeLeftBdt: number;
  // FC-63: a trial's AI posts, and how many are left.
  trialPosts: number | null;
  trialPostsLeft: number | null;
  payAsYouGo: boolean;
}

/** FC-60, FC-80: one AI read to record. */
export interface AiRead {
  tenantId: string;
  runId: string;
  fbPostId: string;
  model: string;
  usage: AiUsage;
}

/**
 * FACEBOOK-CONNECT-PLAN FC-60 to FC-68 (the owner, 2026-12-02): how each AI read is paid for -- a trial's post, the
 * plan's free taka each billing month, then the shop's balance with the existing `ai` ledger kind -- and what it really
 * cost Lytro, recorded per call. A failed call, a retry and a re-import of a stored answer are free.
 */
@Injectable()
export class AiImportSpend {
  constructor(
    @Inject(FACEBOOK_IMPORT_STORE) private readonly store: FacebookImportStore,
    @Inject(BalanceService) private readonly balance: BalanceService,
    @Inject(UsageWarnings) private readonly warnings: UsageWarnings,
  ) {}

  /** FC-61 to FC-68: how the next AI read is paid for, or why there is none. */
  async paymentFor(
    shop: TenantSummary,
    run: Pick<SelectFacebookImportRun, 'withoutAi'>,
    config: AiImportConfig,
    now: Date,
  ): Promise<AiPayment> {
    if (run.withoutAi) return { kind: 'rules', why: 'off' };
    const capReached = await this.capReached(config, now);
    const balance = await this.balance.current(shop.id);
    const figures = await this.store.run(shop.id, async (tx) => ({
      usedThisMonthBdt: await this.store.allowanceUsedSince(
        tx,
        shop.id,
        usageCycleStart(shop, now),
      ),
      postsRead: await this.store.aiReadCount(tx, shop.id),
    }));
    return paymentFor(
      {
        state: balance.frozen ? TenantState.Locked : shop.state,
        monthlyAllowanceBdt: limitOf(shop.planLimits, 'ai_import_monthly_bdt'),
        usedThisMonthBdt: figures.usedThisMonthBdt,
        postsAllowed: limitOf(shop.planLimits, 'ai_import_posts_total'),
        postsRead: figures.postsRead,
        balanceBdt: Number(balance.amount) - Number(balance.held),
        lytroCapReached: capReached,
        aiOn: config.enabled,
      },
      config.priceBdt,
    );
  }

  /** FC-65: whether every shop's AI reads this month have reached Lytro's own $ cap. */
  async capReached(config: AiImportConfig, now: Date): Promise<boolean> {
    if (config.monthlyCapUsd <= 0) return true;
    const spent = await this.store.runControl((tx) =>
      this.store.spentUsdSince(tx, startOfMonthDhaka(now)),
    );
    return spent >= config.monthlyCapUsd;
  }

  /** FC-65: Lytro's own spend this month, for the console. */
  spentThisMonthUsd(now: Date): Promise<number> {
    return this.store.runControl((tx) => this.store.spentUsdSince(tx, startOfMonthDhaka(now)));
  }

  /** FC-20, FC-62, FC-63: the shop's free AI, for the start sheet. */
  async allowance(shop: TenantSummary, now: Date): Promise<AiAllowance> {
    const payAsYouGo = shop.state === TenantState.PayAsYouGo;
    const monthly = payAsYouGo ? null : limitOf(shop.planLimits, 'ai_import_monthly_bdt');
    const { used, read } = await this.store.run(shop.id, async (tx) => ({
      used: await this.store.allowanceUsedSince(tx, shop.id, usageCycleStart(shop, now)),
      read: await this.store.aiReadCount(tx, shop.id),
    }));
    const trial = shop.state === TenantState.Trial;
    const trialPosts = trial
      ? (limitOf(shop.planLimits, 'ai_import_posts_total') ?? TRIAL_AI_POSTS)
      : null;
    return {
      monthlyBdt: trial ? null : monthly,
      freeLeftBdt: trial || monthly === null ? 0 : round2(Math.max(0, monthly - used)),
      trialPosts,
      trialPostsLeft: trialPosts === null ? null : Math.max(0, trialPosts - read),
      payAsYouGo,
    };
  }

  /**
   * FC-60, FC-61, FC-64, FC-66, FC-81: an AI read that answered, charged as decided and recorded with its real cost, in
   * one transaction with the shop's balance. A post already charged in this import is never charged again (a retry:
   * `free_retry`). The balance running out since the decision throws InsufficientBalance, and nothing is kept.
   */
  async chargeRead(
    shop: TenantSummary,
    read: AiRead,
    payment: Extract<AiPayment, { kind: 'trial' | 'allowance' | 'balance' }>,
    config: AiImportConfig,
    now: Date,
  ): Promise<void> {
    const cost = costOf(read.usage, config);
    await this.balance.runStandalone(read.tenantId, async (tx) => {
      const already = await this.store.chargedCallExists(tx, read.runId, read.fbPostId);
      if (already) {
        await this.record(tx, read, cost, config, 0, 'free_retry', null);
        return;
      }
      if (payment.kind === 'balance' && payment.bdt > 0) {
        const entry = await this.balance.charge(tx, {
          tenantId: read.tenantId,
          type: LedgerEntryType.Ai,
          units: '1',
          rateUsed: payment.bdt.toFixed(2),
          overdraftFloor: '0',
          reference: { kind: 'facebook_import', runId: read.runId, postId: read.fbPostId },
        });
        await this.record(tx, read, cost, config, payment.bdt, 'balance', entry.id);
        return;
      }
      const charged = payment.kind === 'allowance' ? payment.bdt : 0;
      await this.record(tx, read, cost, config, charged, payment.kind, null);
      // FC-83: the plan's free taka is a usage metric, warned at 80% like SMS spend.
      if (payment.kind === 'allowance') {
        await this.warnings.check(tx, {
          tenantId: shop.id,
          metric: UsageMetric.AiImportSpend,
          used: await this.store.allowanceUsedSince(tx, shop.id, usageCycleStart(shop, now)),
          limit: limitOf(shop.planLimits, 'ai_import_monthly_bdt'),
          shares: ALLOWANCE_SHARES,
        });
      }
    });
  }

  /** FC-66: a call that failed after its tries, recorded with no cost to the shop. */
  async recordFailed(read: Omit<AiRead, 'usage'>, config: AiImportConfig): Promise<void> {
    await this.store.run(read.tenantId, (tx) =>
      this.record(
        tx,
        { ...read, usage: { promptTokens: 0, outputTokens: 0, thinkingTokens: 0 } },
        { usd: 0, bdt: 0 },
        config,
        0,
        'failed',
        null,
      ),
    );
  }

  /** FC-66: a stored answer used again after an undo: no call, no charge. */
  async recordReused(read: Omit<AiRead, 'usage'>, config: AiImportConfig): Promise<void> {
    await this.store.run(read.tenantId, (tx) =>
      this.record(
        tx,
        { ...read, usage: { promptTokens: 0, outputTokens: 0, thinkingTokens: 0 } },
        { usd: 0, bdt: 0 },
        config,
        0,
        'reused',
        null,
      ),
    );
  }

  private record(
    tx: Transaction,
    read: AiRead,
    cost: { usd: number; bdt: number },
    config: AiImportConfig,
    chargedBdt: number,
    from: 'allowance' | 'balance' | 'trial' | 'free_retry' | 'reused' | 'failed',
    ledgerEntryId: number | null,
  ): Promise<void> {
    return this.store.insertCall(tx, {
      tenantId: read.tenantId,
      runId: read.runId,
      fbPostId: read.fbPostId,
      model: read.model,
      promptTokens: read.usage.promptTokens,
      outputTokens: read.usage.outputTokens,
      thinkingTokens: read.usage.thinkingTokens,
      costUsd: cost.usd.toFixed(8),
      usdRateBdt: config.bdtPerUsd.toFixed(4),
      costBdt: cost.bdt.toFixed(4),
      chargedBdt: chargedBdt.toFixed(2),
      chargedFrom: from,
      ledgerEntryId,
    });
  }
}
