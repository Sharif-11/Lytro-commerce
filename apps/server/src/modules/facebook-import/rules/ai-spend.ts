import { TenantState } from '@lytronix/validators';

// FACEBOOK-CONNECT-PLAN FC-60 to FC-68 (the owner, 2026-12-02): what an AI read really cost Lytro, and where the seller's
// fixed price per post comes from. Plain functions: the service supplies the shop's figures and writes the result.

/** FC-42: the console's rates. */
export interface AiImportRates {
  usdPerMillionIn: number;
  usdPerMillionOut: number;
  bdtPerUsd: number;
  priceBdt: number;
  monthlyCapUsd: number;
}

/** FC-60: a response's own usage counts. Thinking is billed as output. */
export interface AiUsage {
  promptTokens: number;
  outputTokens: number;
  thinkingTokens: number;
}

/** FC-60: Lytro's real cost of one read, in $ and taka. */
export function costOf(usage: AiUsage, rates: AiImportRates): { usd: number; bdt: number } {
  const usd =
    (usage.promptTokens * rates.usdPerMillionIn +
      (usage.outputTokens + usage.thinkingTokens) * rates.usdPerMillionOut) /
    1_000_000;
  return { usd, bdt: usd * rates.bdtPerUsd };
}

/** The shop's AI figures for this read. */
export interface AiShopFigures {
  state: TenantState;
  // FC-62: the plan's free taka this billing month (null: no allowance), and what it already used.
  monthlyAllowanceBdt: number | null;
  usedThisMonthBdt: number;
  // FC-63: the AI-read posts the plan gives in all (null: no post cap), and those already read.
  postsAllowed: number | null;
  postsRead: number;
  // FC-64: what the balance can pay now.
  balanceBdt: number;
  // FC-65: whether Lytro's monthly $ cap for every shop is reached.
  lytroCapReached: boolean;
  // FC-42: the AI switched on in the console.
  aiOn: boolean;
}

/**
 * FC-61 to FC-68: how the next AI read is paid for, or why there is none -- the trial's post, the plan's free amount,
 * the balance, a pause for a top-up, or the free rules.
 */
export type AiPayment =
  | { kind: 'trial' }
  | { kind: 'allowance'; bdt: number }
  | { kind: 'balance'; bdt: number }
  | { kind: 'pause' }
  | { kind: 'rules'; why: 'off' | 'cap' | 'trial_used' | 'frozen' };

export function paymentFor(shop: AiShopFigures, priceBdt: number): AiPayment {
  if (!shop.aiOn) return { kind: 'rules', why: 'off' };
  if (shop.lytroCapReached) return { kind: 'rules', why: 'cap' };
  if (
    shop.state === TenantState.Locked ||
    shop.state === TenantState.ReadOnly ||
    shop.state === TenantState.Archived
  ) {
    return { kind: 'rules', why: 'frozen' };
  }
  // FC-63: a trial reads its plan's posts with the AI, free; the rest by the rules, free.
  if (shop.state === TenantState.Trial) {
    const allowed = shop.postsAllowed ?? TRIAL_AI_POSTS;
    return shop.postsRead < allowed ? { kind: 'trial' } : { kind: 'rules', why: 'trial_used' };
  }
  if (shop.postsAllowed !== null && shop.postsRead >= shop.postsAllowed) {
    return { kind: 'rules', why: 'trial_used' };
  }
  // FC-68: pay-as-you-go has no allowance.
  const allowance = shop.state === TenantState.PayAsYouGo ? 0 : (shop.monthlyAllowanceBdt ?? 0);
  if (shop.usedThisMonthBdt + priceBdt <= allowance + 1e-9)
    return { kind: 'allowance', bdt: priceBdt };
  if (priceBdt <= 0) return { kind: 'allowance', bdt: 0 };
  return shop.balanceBdt >= priceBdt ? { kind: 'balance', bdt: priceBdt } : { kind: 'pause' };
}

/** FC-63 (the owner, 2026-12-02): a trial reads one post with the AI when its plan names no number of its own. */
export const TRIAL_AI_POSTS = 1;

/** FC-65: the estimate before an import -- the posts left after the free pre-filter, at the price per post. */
export function estimateOf(
  posts: number,
  priceBdt: number,
  freeLeftBdt: number,
): { totalBdt: number; fromFreeBdt: number; fromBalanceBdt: number } {
  const totalBdt = round2(posts * priceBdt);
  const fromFreeBdt = round2(Math.min(totalBdt, Math.max(0, freeLeftBdt)));
  return { totalBdt, fromFreeBdt, fromBalanceBdt: round2(totalBdt - fromFreeBdt) };
}

export const round2 = (value: number) => Math.round(value * 100) / 100;
