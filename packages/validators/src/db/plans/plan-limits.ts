import { z } from 'zod';
import {
  allowanceOf,
  OVER_LIMIT_KEYS,
  type KeptOverLimit,
  type OverLimitKey,
} from '../../common/over-limit';

// PLN-02, D3: the limits a plan grants, stored as data. Every key is optional because each plan sets its own set;
// the database stores the same shape in `control.plans.limits` and in a shop's plan snapshot.
// PLN-19: each of these (never `activity_retention_days`, a retention period, not a usage cap) is also
// nullable -- `null` means unlimited, `undefined` means "not set, fall back to the consumer's own default",
// a number means capped at that value. Every reader of these fields must branch on `null` explicitly; treating
// it as falsy and falling back to a default would silently turn "unlimited" into "use the default" instead.
const unlimitedInt = () => z.number().int().nonnegative().nullable().optional();

export const planLimitsSchema = z.object({
  products: unlimitedInt(),
  // QTA-01, QTA-04, QTA-05 (2.1): orders handled -- in a trial's whole life, per billing period, and per Asia/Dhaka day.
  // Creating an order is never limited by these (QTA-07).
  orders_total: unlimitedInt(),
  orders_handled_monthly: unlimitedInt(),
  orders_handled_daily: unlimitedInt(),
  // Seats, counting the owner: Trial 1 (owner only), Starter 2 (owner plus one staff member). STF-02.
  staff: unlimitedInt(),
  paired_devices: unlimitedInt(),
  storage_mb: unlimitedInt(),
  // Media bandwidth is no limit (D9-31): public media is served from Cloudflare's cache, uncounted. See
  // RETIRED_LIMIT_KEYS for the `bandwidth_gb` shops' snapshots and overrides may still hold.
  essential_sms_total: unlimitedInt(),
  essential_sms_monthly: unlimitedInt(),
  // RTE-03 (2.1): requests the shop's keys may make in a billing cycle (a month from the period's start; pay-as-you-go
  // from its creation date). A public key has no per-minute figure of its own: one visitor is held by RTE-06, and a
  // shop-wide count would refuse a busy shop's real shoppers (KNOWN-GAPS §82).
  requests_monthly: unlimitedInt(),
  // FACEBOOK-CONNECT-PLAN FC-62, FC-63, FC-83 (the owner, 2026-12-02): the taka of AI import a plan gives free each
  // billing month (paid plans ৳50), and the AI-read posts it gives in all (Trial 1); past them the rules read free.
  ai_import_monthly_bdt: unlimitedInt(),
  ai_import_posts_total: unlimitedInt(),
  // How many days an activity log entry is kept before the retention job purges it (AUD-06). A retention
  // period, not a usage cap -- PLN-19's "unlimited" concept does not apply here, so this stays non-nullable.
  activity_retention_days: z.number().int().positive().optional(),
});

export type PlanLimits = z.infer<typeof planLimitsSchema>;

/** The limits that cap a use (PLN-19): every limit but the activity log's retention period. */
export type UsageLimitKey = Exclude<keyof PlanLimits, 'activity_retention_days'>;

/**
 * PLN-19: what a limit means when a shop's limits do not set it -- a plan an operator made before the limit existed.
 * null is unlimited. The one table every check, the usage page and the purge read, so none has its own fallback.
 */
export const LIMIT_WHEN_UNSET: Readonly<Record<UsageLimitKey, number | null>> = {
  products: null,
  orders_total: null,
  orders_handled_monthly: null,
  orders_handled_daily: null,
  // Seats count the owner, so a shop always has the owner's one (STF-02).
  staff: 1,
  // The trial's one listener device (TRL-03).
  paired_devices: 1,
  storage_mb: null,
  essential_sms_total: null,
  essential_sms_monthly: null,
  // The Trial plan's figure (2.1), until the operator sets the plan's own.
  requests_monthly: 20_000,
  // FC-62: every paid plan's ৳50 a month, until the operator sets a plan's own; FC-63: a trial's one post is the shop
  // state's rule (ai-import-allowance.ts), so a plan without the key gives no post cap of its own.
  ai_import_monthly_bdt: 50,
  ai_import_posts_total: null,
};

/**
 * Limits that no longer exist. Migration 0137 took them out of the plans; a shop's plan snapshot and its overrides
 * may still name them, so composing a shop's limits drops them (D9-31: media bandwidth).
 */
export const RETIRED_LIMIT_KEYS: ReadonlySet<string> = new Set(['bandwidth_gb']);

/** A shop's stored limits without the retired ones, or the same object when it names none. */
function withoutRetired(limits: PlanLimits | null): PlanLimits | null {
  if (limits === null || !Object.keys(limits).some((key) => RETIRED_LIMIT_KEYS.has(key))) {
    return limits;
  }
  return Object.fromEntries(Object.entries(limits).filter(([key]) => !RETIRED_LIMIT_KEYS.has(key)));
}

/** AUD-06: how many days an activity log entry is kept when the shop's limits set no retention period. */
export const ACTIVITY_RETENTION_DAYS_WHEN_UNSET = 30;

/** AUD-06: the days a shop's activity is kept on these limits -- its own figure, else the table's when none is set. */
export function activityRetentionDays(
  limits: Pick<PlanLimits, 'activity_retention_days'> | null,
): number {
  return limits?.activity_retention_days ?? ACTIVITY_RETENTION_DAYS_WHEN_UNSET;
}

/** PLN-19: one limit of a shop as every check applies it: its number, or null for unlimited. */
/** Whether a stored limit key (an override's, an add-on's) is one of the limits that cap a use. */
export function isUsageLimitKey(key: string): key is UsageLimitKey {
  return key in LIMIT_WHEN_UNSET;
}

export function limitOf(limits: PlanLimits | null, key: UsageLimitKey): number | null {
  const value = limits?.[key];
  return value === undefined ? LIMIT_WHEN_UNSET[key] : value;
}

/**
 * PLN-13: a shop's limits with its active limit add-ons added on top -- after its overrides, so an add-on raises
 * whatever the shop's limit is. Unlimited stays unlimited; a limit the shop's limits do not set counts from PLN-19's
 * table. The one place that adds them, beside `withOverrides`.
 */
export function withAddons(
  limits: PlanLimits | null,
  addons: readonly { limitKey: string; units: number }[],
): PlanLimits | null {
  if (addons.length === 0) return limits;
  const raised: Record<string, unknown> = { ...(limits ?? {}) };
  for (const { limitKey, units } of addons) {
    if (!isUsageLimitKey(limitKey)) continue;
    const current = limitOf(raised, limitKey);
    if (current !== null) raised[limitKey] = current + units;
  }
  return raised;
}

/**
 * OQ-D11: limits with what a shop keeps past them added on top (a limit the operator lowered below what it held) -- last,
 * after its overrides and add-ons. Unlimited stays unlimited; the keys a shop keeps nothing past are as they were.
 */
export function withKept(limits: PlanLimits | null, kept: KeptOverLimit): PlanLimits | null {
  const keys = (Object.keys(kept) as OverLimitKey[]).filter((key) => (kept[key] ?? 0) > 0);
  if (keys.length === 0) return limits;
  const raised: Record<string, unknown> = { ...(limits ?? {}) };
  for (const key of keys) {
    const current = limitOf(limits, key);
    if (current !== null) raised[key] = current + (kept[key] ?? 0);
  }
  return raised;
}

/**
 * OQ-D11: the limits a shop is held to now -- what it keeps past each lowered limit added on top, never more than it
 * holds (`held`, counted as the limits count: products, whole MB, seats), for what it keeps never grows.
 */
export function heldLimitsOf(
  limits: PlanLimits | null,
  kept: KeptOverLimit,
  held: Readonly<Record<OverLimitKey, number>>,
): PlanLimits | null {
  const now: Partial<Record<OverLimitKey, number>> = {};
  for (const key of OVER_LIMIT_KEYS) {
    const limit = limitOf(limits, key);
    if (limit !== null) now[key] = (allowanceOf(limit, kept[key] ?? 0, held[key]) ?? limit) - limit;
  }
  return withKept(limits, now);
}

/**
 * PLN-11: a tenant's limits are its plan snapshot with each of its overrides laid over it. The one place that does
 * this, so every reader -- the dashboard, the API's rate limits -- agrees on what a shop may do.
 */
export function withOverrides(
  snapshot: PlanLimits | null,
  overrides: readonly { limitKey: string; value: unknown }[],
): PlanLimits | null {
  const kept = overrides.filter((override) => !RETIRED_LIMIT_KEYS.has(override.limitKey));
  if (kept.length === 0) return withoutRetired(snapshot);
  const merged: Record<string, unknown> = { ...(withoutRetired(snapshot) ?? {}) };
  for (const override of kept) {
    merged[override.limitKey] = override.value;
  }
  return merged;
}

/**
 * BRN-05, PLN-13: whether a shop has a plan feature -- in its plan's feature snapshot, or from a feature add-on it holds
 * now, whose key names the feature. Every reader of a feature goes through this.
 */
export function featureOn(
  key: string,
  holdings: {
    features: Readonly<Record<string, boolean>> | null;
    active: readonly { key: string }[];
  },
): boolean {
  return holdings.features?.[key] === true || holdings.active.some((addon) => addon.key === key);
}

/**
 * PLN-05, PLN-11, PLN-13: what a shop is held to -- its plan snapshot, its overrides laid over it, its active add-ons
 * on top. Every reader of a shop's limits goes through this, so none adds them its own way.
 */
export function shopLimitsOf(
  snapshot: PlanLimits | null,
  overrides: readonly { limitKey: string; value: unknown }[],
  addons: readonly { limitKey: string; units: number }[],
): PlanLimits | null {
  return withAddons(withOverrides(snapshot, overrides), addons);
}

/** One limit as a shop's plan, override and add-ons make it. A value of null means unlimited. */
export interface LimitPart {
  key: string;
  plan: unknown;
  /** PLN-11: an override replaces the plan's value for this shop, so it is not added to it. */
  overridden: boolean;
  override: unknown;
  addons: number;
  effective: unknown;
}

/** PLN-11, PLN-13: the parts behind shopLimitsOf, for the operator's shop page. */
export function limitPartsOf(
  snapshot: PlanLimits | null,
  overrides: Readonly<Record<string, unknown>> | null,
  addons: Readonly<Record<string, number>> | null,
): LimitPart[] {
  const overrideList = Object.entries(overrides ?? {}).map(([limitKey, value]) => ({
    limitKey,
    value,
  }));
  const addonList = Object.entries(addons ?? {}).map(([limitKey, units]) => ({ limitKey, units }));
  const effective = (shopLimitsOf(snapshot, overrideList, addonList) ?? {}) as Record<
    string,
    unknown
  >;
  const plan = (snapshot ?? {}) as Record<string, unknown>;
  return Object.keys(effective).map((key) => {
    const overridden = overrides !== null && key in overrides && !RETIRED_LIMIT_KEYS.has(key);
    return {
      key,
      plan: plan[key] ?? null,
      overridden,
      override: overridden ? overrides[key] : null,
      addons: addons?.[key] ?? 0,
      effective: effective[key] ?? null,
    };
  });
}
