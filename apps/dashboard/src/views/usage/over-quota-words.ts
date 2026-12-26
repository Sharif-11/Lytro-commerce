import { formatTaka } from '@lytronix/ui';
import { AddonKind, UsageMetric } from '@lytronix/validators';
import { credits } from '@/lib/money';
import type { AddonOffer } from '@/types/addons';
import type { Plan } from '@/types/billing';
import type { OverQuotaView } from '@/types/over-quota';
import type { UsageFigure } from '@/types/usage';
import type { RaiseItem } from './usage-words';

// OVER-QUOTA-ORDERS-DESIGN OQ-14, OQ-P7, OQ-S9: how Usage words a figure at its limit, and the add-ons the limit sheets
// offer.

const ORDERS: ReadonlySet<UsageMetric> = new Set([
  UsageMetric.OrdersMonthly,
  UsageMetric.OrdersTotal,
]);

/** Whether a figure has reached its limit. */
const atLimit = (figure: UsageFigure): boolean =>
  figure.limit !== null && figure.used >= figure.limit;

/** The words in place of "resets each cycle" once a figure is at its limit ("2টা লক করা", "এরপর প্রতি MB 50 ক্রেডিট"). */
export function overSuffix(
  figure: UsageFigure,
  summary: OverQuotaView | undefined,
  t: (key: string, options?: Record<string, unknown>) => string,
  language: string,
): string | null {
  if (!summary) return null;
  if (ORDERS.has(figure.metric)) {
    return summary.orders.locked > 0 ? t('oq.uLocked', { count: summary.orders.locked }) : null;
  }
  if (!atLimit(figure)) return null;
  if (figure.metric === UsageMetric.Products) {
    return t('oq.uThenProduct', { rate: credits(summary.rates.product, language) });
  }
  if (figure.metric === UsageMetric.Storage) {
    return t('oq.uThenMb', { rate: credits(summary.rates.mb, language) });
  }
  return null;
}

/** What the "বাড়াতে" line past a limit reads besides the figure: the usual ways, the add-ons, the plans. */
export interface RaiseContext {
  /** The ways the server's suggestion gives (LIM-01), which the orders keep. */
  usual: RaiseItem[];
  offers: readonly AddonOffer[];
  /** The plans, for the orders a suggested plan holds a month ("Starter, মাসে 300"). */
  plans: readonly Plan[];
  t: (key: string, options?: Record<string, unknown>) => string;
}

/**
 * OQ-14, OQ-P7, OQ-S9, §3a (the sketch's `oq-usage`, `oq-storage`): "বাড়াতে" past a limit with a per-use charge, in the
 * sketch's order -- the month's orders: the plan the server suggests with the orders it holds a month, then the locked
 * orders unlocked; the products: upgrade, the products add-on, a top-up; the storage: the storage add-on, upgrade, a
 * top-up. Null leaves the usual ways (a trial, a limit not reached, the summary unread).
 */
export function overRaise(
  figure: UsageFigure,
  summary: OverQuotaView | undefined,
  context: RaiseContext,
): RaiseItem[] | null {
  if (!summary || summary.orders.trial) return null;
  const { usual, offers, plans, t } = context;
  if (ORDERS.has(figure.metric)) {
    if (summary.orders.locked === 0 && !atLimit(figure)) return null;
    const planWays = usual.flatMap((item): RaiseItem[] => {
      if (item.kind !== 'plan') return [];
      const plan = plans.find((each) => each.id === item.planId);
      const monthly = plan?.limits.orders_handled_monthly;
      return [
        plan && typeof monthly === 'number'
          ? {
              ...item,
              text: t('oq.uPlanOrders', { plan: plan.name, n: monthly.toLocaleString('en-US') }),
            }
          : item,
      ];
    });
    const unlock: RaiseItem[] =
      summary.orders.locked > 0 && summary.canPay
        ? [{ kind: 'unlockAll', text: t('oq.uUnlockLocked') }]
        : [];
    return [...planWays, ...unlock];
  }
  if (!atLimit(figure)) return null;
  const upgrade: RaiseItem = { kind: 'plan', planId: null, text: t('oq.uUpgrade') };
  const topUp: RaiseItem = { kind: 'topUp', text: t('oq.uTopUp') };
  if (figure.metric === UsageMetric.Products) {
    const addon = productsAddonOf(offers);
    return [
      upgrade,
      ...(addon
        ? [
            {
              kind: 'addon' as const,
              key: addon.addon.key,
              text: t('oq.uProductsAddon', {
                n: (addon.addon.unitSize ?? 0).toLocaleString('en-US'),
                price: formatTaka(addon.addon.price),
              }),
            },
          ]
        : []),
      topUp,
    ];
  }
  if (figure.metric === UsageMetric.Storage) {
    const addon = storageAddonOf(offers);
    return [
      ...(addon
        ? [
            {
              kind: 'addon' as const,
              key: addon.addon.key,
              text: t('oq.uStorageAddon', storageAddonWords(addon)),
            },
          ]
        : []),
      upgrade,
      topUp,
    ];
  }
  return null;
}

/** The storage add-on for sale, as the sheets and the card name it ("এক্সট্রা স্টোরেজ · +1,024 MB · ৳29"). */
export function storageAddonOf(offers: readonly AddonOffer[]): AddonOffer | undefined {
  return offers.find(
    (offer) =>
      offer.addon.kind === AddonKind.Limit &&
      offer.addon.limitKey === 'storage_mb' &&
      offer.blockedBy === null,
  );
}

/** The products add-on for sale ("+500 প্রোডাক্ট অ্যাড-অন · ৳149"). */
export function productsAddonOf(offers: readonly AddonOffer[]): AddonOffer | undefined {
  return offers.find(
    (offer) =>
      offer.addon.kind === AddonKind.Limit &&
      offer.addon.limitKey === 'products' &&
      offer.blockedBy === null,
  );
}

/** The words a storage add-on is offered with: its MB and its month's price. */
export function storageAddonWords(offer: AddonOffer): { mb: string; price: string } {
  return {
    mb: (offer.addon.unitSize ?? 0).toLocaleString('en-US'),
    price: formatTaka(offer.addon.price),
  };
}
