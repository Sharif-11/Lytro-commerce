import { ApiClientError } from '@lytronix/api-client';
import { OrderAccess, OrderLockReason, creditsOf } from '@lytronix/validators';

// OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22): what the screens read past a plan's limits. The figures
// and the rules are the server's and @lytronix/validators' (one definition); here only how a screen reads them.

/** OQ-2: a locked order past the plan's orders a month or a trial's total -- one unlock opens it (OQ-3). */
export function quotaLocked(order: {
  access: OrderAccess;
  lockReason?: OrderLockReason | null;
}): boolean {
  return order.access === OrderAccess.Locked && order.lockReason === OrderLockReason.Quota;
}

/** Whole credits as the taka `credits()` words them (a refusal's figures are credits; the words take taka). */
export function takaOfCredits(count: number): string {
  return (count / 100).toFixed(2);
}

/** Whether these credits (taka) fall short of what a step takes (taka). */
export function shortOf(have: string | number, needs: string | number): boolean {
  return creditsOf(have) < creditsOf(needs);
}

/**
 * A limit's sheet, from the refusal of a save past it (402 `plan_limit_reached`), or from the refusal of a yes that
 * now costs more (409 `conflict`): every figure in whole credits.
 * - `product` (OQ-P1, OQ-P8, OQ-P9): the product past the plan's products (`products` is the plan's, null when this
 *   one is within them) and its photos past the storage (`storageMb`, `storage`), one `total`.
 * - `storage` (OQ-S4): an upload outside a product past the storage.
 * - `seat` (decision 22): a staff member past the plan's seats.
 */
export type LimitSheet =
  | {
      kind: 'product';
      products: number | null;
      product: number;
      storageMb: number;
      storage: number;
      limitMb: number | null;
      total: number;
      balance: number;
    }
  | { kind: 'storage'; limitMb: number | null; mb: number; total: number; balance: number }
  | { kind: 'seat'; total: number; balance: number };

const whole = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** The sheet a refusal asks for, or null when it is another refusal. */
export function limitSheetOf(error: unknown): LimitSheet | null {
  if (!(error instanceof ApiClientError)) return null;
  if (error.code !== 'plan_limit_reached' && error.code !== 'conflict') return null;
  const details = error.details;
  const balance = whole(details.balance);
  if (balance === null) return null;
  const total = whole(details.total);
  if (total !== null) {
    return {
      kind: 'product',
      products: whole(details.products),
      product: whole(details.product) ?? 0,
      storageMb: whole(details.storageMb) ?? 0,
      storage: whole(details.storage) ?? 0,
      limitMb: whole(details.limitMb),
      total,
      balance,
    };
  }
  const credits = whole(details.credits);
  if (credits === null) return null;
  const mb = whole(details.mb);
  if (details.metric === 'storage' || mb !== null) {
    return {
      kind: 'storage',
      limitMb: whole(details.storage_mb),
      mb: mb ?? 0,
      total: credits,
      balance,
    };
  }
  return { kind: 'seat', total: credits, balance };
}

/** The credits the sheet's figures leave short of its total; 0 when they cover it. */
export function sheetShortBy(sheet: LimitSheet): number {
  return Math.max(0, sheet.total - sheet.balance);
}

/** What a charge that fell short says the credits are now, in whole credits (its details carry taka). */
export function balanceAfterShort(error: unknown): number | null {
  if (!(error instanceof ApiClientError) || error.code !== 'quota_exceeded') return null;
  const balance = error.details.balance;
  return typeof balance === 'string' || typeof balance === 'number' ? creditsOf(balance) : null;
}

/** OQ-6, OQ-P6, OQ-15: refused for want of the right to spend the shop's credits (staff without billing). */
export function ownerOnly(error: unknown): boolean {
  return error instanceof ApiClientError && error.code === 'forbidden';
}

/**
 * Which limit an owner-only refusal is about, as the server says (`details.limit`), with the plan's products for a
 * product past them; null when the refusal doesn't say.
 */
export function ownerOnlyLimit(
  error: unknown,
): { limit: 'products' | 'storage' | 'staff'; products: number | null } | null {
  if (!ownerOnly(error)) return null;
  const details = (error as ApiClientError).details;
  const limit = details.limit;
  if (limit !== 'products' && limit !== 'storage' && limit !== 'staff') return null;
  return { limit, products: whole(details.products) };
}

/**
 * The owner, 2026-12-25 (§3a: a trial takes a plan, no credits): a trial past its products, storage or staff seats, as
 * its refusal says (402 `TrialLimitReached`, `details.trial`), with the trial's products or MB for the sheet's title.
 */
export interface TrialLimit {
  limit: 'products' | 'storage' | 'staff';
  products: number | null;
  storageMb: number | null;
}

/** The trial's limit a refusal is about, or null when it is another refusal. */
export function trialLimitOf(error: unknown): TrialLimit | null {
  if (!(error instanceof ApiClientError) || error.code !== 'plan_limit_reached') return null;
  const details = error.details;
  if (details.trial !== true) return null;
  const limit = details.limit;
  if (limit !== 'products' && limit !== 'storage' && limit !== 'staff') return null;
  return { limit, products: whole(details.products), storageMb: whole(details.storage_mb) };
}

/** The trial sheet's title (`oq-p-trial`, `oq-s-trial`, `oq-st-trial`), from the shell's words. */
export function trialSheetTitle(
  trial: TrialLimit,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  if (trial.limit === 'staff') return t('oq.trialSeats');
  if (trial.limit === 'storage') {
    return trial.storageMb === null
      ? t('oq.trialStorageAny')
      : t('oq.trialStorage', { mb: trial.storageMb.toLocaleString('en-US') });
  }
  return trial.products === null
    ? t('oq.trialProductsAny')
    : t('oq.trialProducts', { count: trial.products });
}

/** Credits that fell short at the charge itself (the top-up leads). */
export function creditsFellShort(error: unknown): boolean {
  return error instanceof ApiClientError && error.code === 'quota_exceeded';
}

/** A size in MB as a file's row shows it: one decimal ("21.4 MB"), never in GB (the owner: storage is in MB). */
export function megabytes(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}
