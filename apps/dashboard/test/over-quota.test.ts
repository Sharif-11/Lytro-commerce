import { describe, expect, it } from 'vitest';
import { ApiClientError } from '@lytronix/api-client';
import {
  AddonKind,
  LedgerEntryType,
  OrderAccess,
  OrderLockReason,
  UsageMetric,
  type PlanOverLimit,
} from '@lytronix/validators';
import {
  balanceAfterShort,
  creditsFellShort,
  limitSheetOf,
  megabytes,
  ownerOnly,
  ownerOnlyLimit,
  quotaLocked,
  sheetShortBy,
  shortOf,
  takaOfCredits,
  trialLimitOf,
  trialSheetTitle,
} from '../src/lib/over-limit';
import { inPlan, ofPlan } from '../src/lib/plan-name-case';
import {
  askPastStorage,
  paidPastStorage,
  registerStorageAsk,
  tellOwnerPastStorage,
  tellTrialPastStorage,
} from '../src/lib/storage-ask';
import type { AddonOffer } from '../src/types/addons';
import type { LedgerEntry } from '../src/types/balance';
import type { Plan } from '../src/types/billing';
import type { OverQuotaView } from '../src/types/over-quota';
import type { ShopUsage, UsageFigure } from '../src/types/usage';
import { entryIcon, entryTitle } from '../src/views/balance/statement-words';
import { quotaWayOf, slot, unlockAllCost } from '../src/views/orders/quota-words';
import { fromCredits, heldOf } from '../src/views/plan/over-limit-figures';
import { overRaise, overSuffix } from '../src/views/usage/over-quota-words';

// OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22): how the dashboard reads the server's figures past a plan's
// limits. The figures themselves are the server's and @lytronix/validators'; these check only the reading of them.

// The key and its values, so the wording is checked without the dictionary.
const t = (key: string, options?: Record<string, unknown>): string =>
  options ? `${key} ${JSON.stringify(options)}` : key;

const MB = 1024 * 1024;

function summaryOf(
  given: Partial<OverQuotaView> = {},
  orders: Partial<OverQuotaView['orders']> = {},
) {
  return {
    orders: { quota: 5, received: 7, locked: 2, trial: false, cycleEnd: null, ...orders },
    rates: { unlock: '10.00', product: '2.50', mb: '0.50', seat: '49.00' },
    credits: '43.50',
    autoUnlock: false,
    autoPayStorage: false,
    canPay: true,
    ...given,
  } satisfies OverQuotaView;
}

const refused = (code: string, details: Record<string, unknown>, status = 402) =>
  new ApiClientError(code as never, 'refused', details, status);

describe('an order locked past the quota', () => {
  it('is a locked order whose reason is the quota, not pay-as-you-go', () => {
    expect(quotaLocked({ access: OrderAccess.Locked, lockReason: OrderLockReason.Quota })).toBe(
      true,
    );
    expect(quotaLocked({ access: OrderAccess.Locked, lockReason: OrderLockReason.Payg })).toBe(
      false,
    );
    expect(quotaLocked({ access: OrderAccess.Locked, lockReason: null })).toBe(false);
    expect(quotaLocked({ access: OrderAccess.Locked })).toBe(false);
    expect(quotaLocked({ access: OrderAccess.Open, lockReason: OrderLockReason.Quota })).toBe(
      false,
    );
  });

  it('opens with credits, top-up first when short, by the owner only, and a trial takes a plan', () => {
    expect(quotaWayOf(undefined)).toBeNull();
    expect(quotaWayOf(summaryOf())).toBe('paid');
    expect(quotaWayOf(summaryOf({ credits: '4.00' }))).toBe('low');
    expect(quotaWayOf(summaryOf({ credits: '10.00' }))).toBe('paid');
    expect(quotaWayOf(summaryOf({ canPay: false }))).toBe('staff');
    expect(quotaWayOf(summaryOf({}, { trial: true }))).toBe('trial');
  });

  it('every locked order together costs the unlock times how many wait', () => {
    expect(unlockAllCost(summaryOf())).toBe('20.00');
    expect(unlockAllCost(summaryOf({}, { locked: 0 }))).toBe('0.00');
  });

  it('marks its slots in the words so a figure can stand in them', () => {
    expect(`লাগবে ${slot('need')}`.split('\u0000')).toEqual(['লাগবে ', 'need', '']);
  });
});

describe('a refusal past a limit', () => {
  it('reads a product and its photos past the plan, in credits', () => {
    const product = {
      products: 10,
      product: 250,
      storageMb: 3,
      storage: 150,
      limitMb: 50,
      total: 400,
      balance: 100,
    };
    const sheet = limitSheetOf(refused('plan_limit_reached', product));
    expect(sheet).toEqual({ kind: 'product', ...product });
    expect(sheet && sheetShortBy(sheet)).toBe(300);
    // A yes that now costs more: the same figures again.
    expect(limitSheetOf(refused('conflict', product, 409))?.kind).toBe('product');
    // Photos alone, while editing: no product line.
    expect(
      limitSheetOf(
        refused('plan_limit_reached', {
          ...product,
          products: null,
          product: 0,
          total: 150,
          balance: 4350,
        }),
      ),
    ).toMatchObject({ kind: 'product', products: null, total: 150 });
  });

  it('reads an upload past the storage and a staff seat past the plan', () => {
    expect(
      limitSheetOf(
        refused('plan_limit_reached', {
          metric: 'storage',
          storage_mb: 50,
          mb: 2,
          credits: 100,
          balance: 60,
        }),
      ),
    ).toEqual({ kind: 'storage', limitMb: 50, mb: 2, total: 100, balance: 60 });
    const seat = limitSheetOf(refused('plan_limit_reached', { credits: 4900, balance: 4350 }));
    expect(seat).toEqual({ kind: 'seat', total: 4900, balance: 4350 });
    expect(seat && sheetShortBy(seat)).toBe(550);
    expect(sheetShortBy({ kind: 'seat', total: 4900, balance: 6350 })).toBe(0);
  });

  it('is nothing else: a plan\u2019s changed amount, a field, another error', () => {
    expect(limitSheetOf(refused('conflict', { amount: '329.00' }, 409))).toBeNull();
    expect(limitSheetOf(refused('validation_failed', { fields: [] }, 400))).toBeNull();
    expect(limitSheetOf(new Error('offline'))).toBeNull();
  });

  it('tells a non-payer and credits that fell short apart', () => {
    expect(ownerOnly(refused('forbidden', {}, 403))).toBe(true);
    expect(ownerOnly(refused('plan_limit_reached', {}))).toBe(false);
    const short = refused('quota_exceeded', { balance: '1.00', needed: '4.00' }, 429);
    expect(creditsFellShort(short)).toBe(true);
    expect(balanceAfterShort(short)).toBe(100);
    expect(balanceAfterShort(refused('forbidden', {}, 403))).toBeNull();
  });

  it('says which limit an owner-only refusal is about, and the plan\u2019s products for products', () => {
    expect(ownerOnlyLimit(refused('forbidden', { limit: 'products', products: 10 }, 403))).toEqual({
      limit: 'products',
      products: 10,
    });
    expect(ownerOnlyLimit(refused('forbidden', { limit: 'storage' }, 403))).toEqual({
      limit: 'storage',
      products: null,
    });
    expect(ownerOnlyLimit(refused('forbidden', { limit: 'staff' }, 403))?.limit).toBe('staff');
    expect(ownerOnlyLimit(refused('forbidden', {}, 403))).toBeNull();
    expect(ownerOnlyLimit(refused('plan_limit_reached', { limit: 'products' }))).toBeNull();
  });
});

describe('figures', () => {
  it('words whole credits as taka for the credit words, and compares credits', () => {
    expect(takaOfCredits(1000)).toBe('10.00');
    expect(takaOfCredits(4350)).toBe('43.50');
    expect(shortOf('4.00', '10.00')).toBe(true);
    expect(shortOf('10.00', '10.00')).toBe(false);
  });

  it('gives a file its MB to one decimal, never GB', () => {
    expect(megabytes(21.4 * MB)).toBe('21.4');
    expect(megabytes(2048 * MB)).toBe('2048.0');
  });
});

describe('a plan named in a sentence', () => {
  it('joins a Bangla name as Bangla writes it, a Latin one with a hyphen, English as it is', () => {
    expect(inPlan('বেসিক', 'bn')).toBe('বেসিকে');
    expect(ofPlan('বেসিক', 'bn')).toBe('বেসিকের');
    expect(inPlan('Starter', 'bn')).toBe('Starter-এ');
    expect(ofPlan('Starter', 'bn')).toBe('Starter-এর');
    expect(inPlan('প্রো', 'bn')).toBe('প্রো-এ');
    expect(inPlan('Basic', 'en')).toBe('Basic');
  });
});

function figure(metric: UsageMetric, used: number, limit: number | null): UsageFigure {
  return {
    metric,
    used,
    limit,
    packLeft: null,
    stopAt: null,
    unit: metric === UsageMetric.Storage ? 'bytes' : 'count',
    perCycle: metric === UsageMetric.OrdersMonthly,
    level: null,
    runsOutAt: null,
  };
}

describe('Usage past the limits', () => {
  it('says how many are locked on the orders, and what comes next at a full limit', () => {
    const summary = summaryOf();
    expect(overSuffix(figure(UsageMetric.OrdersMonthly, 7, 5), summary, t, 'bn')).toBe(
      'oq.uLocked {"count":2}',
    );
    expect(overSuffix(figure(UsageMetric.Products, 10, 10), summary, t, 'bn')).toBe(
      'oq.uThenProduct {"rate":"250 ক্রেডিট"}',
    );
    expect(overSuffix(figure(UsageMetric.Storage, 50 * MB, 50 * MB), summary, t, 'bn')).toBe(
      'oq.uThenMb {"rate":"50 ক্রেডিট"}',
    );
    expect(overSuffix(figure(UsageMetric.Products, 9, 10), summary, t, 'bn')).toBeNull();
    expect(overSuffix(figure(UsageMetric.Seats, 2, 2), summary, t, 'bn')).toBeNull();
    expect(
      overSuffix(figure(UsageMetric.OrdersMonthly, 4, 5), summaryOf({}, { locked: 0 }), t, 'bn'),
    ).toBeNull();
    expect(overSuffix(figure(UsageMetric.Products, 10, 10), undefined, t, 'bn')).toBeNull();
  });

  // The sketch's `oq-usage`, `oq-storage`: Starter suggested by the server, the two add-ons for sale.
  const STARTER = { kind: 'plan' as const, planId: 'plan-starter', text: 'uRaisePlan' };
  const plans = [
    {
      id: 'plan-starter',
      name: 'Starter',
      description: null,
      rank: 2,
      forSale: true,
      limits: { orders_handled_monthly: 300 },
    },
  ] as unknown as Plan[];
  const addon = (key: string, limitKey: string, unitSize: number, price: number) =>
    ({
      addon: { key, kind: AddonKind.Limit, limitKey, unitSize, price },
      blockedBy: null,
    }) as unknown as AddonOffer;
  const offers = [
    addon('extra_products', 'products', 500, 149),
    addon('extra_storage', 'storage_mb', 1024, 29),
  ];
  const context = { usual: [STARTER], offers, plans, t };

  it('offers the suggested plan with its month, then the locked orders to a payer', () => {
    expect(overRaise(figure(UsageMetric.OrdersMonthly, 7, 5), summaryOf(), context)).toEqual([
      { ...STARTER, text: 'oq.uPlanOrders {"plan":"Starter","n":"300"}' },
      { kind: 'unlockAll', text: 'oq.uUnlockLocked' },
    ]);
    expect(
      overRaise(figure(UsageMetric.OrdersMonthly, 7, 5), summaryOf({ canPay: false }), context),
    ).toEqual([{ ...STARTER, text: 'oq.uPlanOrders {"plan":"Starter","n":"300"}' }]);
    expect(
      overRaise(figure(UsageMetric.OrdersMonthly, 3, 5), summaryOf({}, { locked: 0 }), context),
    ).toBeNull();
  });

  it('at a full products or storage limit: upgrade, the add-on and a top-up, in the sketch’s order', () => {
    expect(overRaise(figure(UsageMetric.Products, 10, 10), summaryOf(), context)).toEqual([
      { kind: 'plan', planId: null, text: 'oq.uUpgrade' },
      {
        kind: 'addon',
        key: 'extra_products',
        text: 'oq.uProductsAddon {"n":"500","price":"৳149"}',
      },
      { kind: 'topUp', text: 'oq.uTopUp' },
    ]);
    expect(overRaise(figure(UsageMetric.Storage, 50 * MB, 50 * MB), summaryOf(), context)).toEqual([
      {
        kind: 'addon',
        key: 'extra_storage',
        text: 'oq.uStorageAddon {"mb":"1,024","price":"৳29"}',
      },
      { kind: 'plan', planId: null, text: 'oq.uUpgrade' },
      { kind: 'topUp', text: 'oq.uTopUp' },
    ]);
    expect(
      overRaise(figure(UsageMetric.Products, 10, 10), summaryOf(), { ...context, offers: [] }),
    ).toEqual([
      { kind: 'plan', planId: null, text: 'oq.uUpgrade' },
      { kind: 'topUp', text: 'oq.uTopUp' },
    ]);
    expect(
      overRaise(figure(UsageMetric.Products, 10, 10), summaryOf({}, { trial: true }), context),
    ).toBeNull();
    expect(
      overRaise(figure(UsageMetric.Storage, 10 * MB, 50 * MB), summaryOf(), context),
    ).toBeNull();
    expect(overRaise(figure(UsageMetric.Seats, 2, 2), summaryOf(), context)).toBeNull();
  });
});

describe("a smaller plan's fee", () => {
  // Decision 23: `credits` are the top-up credits the server counted the fee against.
  const fee = (payTaka: string, credits: string): PlanOverLimit => ({
    months: 1,
    lines: [
      { key: 'products', extra: 5, amount: '12.50' },
      { key: 'storage_mb', extra: 30, amount: '15.00' },
    ],
    total: '27.50',
    payTaka,
    credits,
  });

  it('comes from the top-up credits when the payment adds nothing, else it is in the payment', () => {
    expect(fromCredits(fee('0.00', '43.50'))).toBe(true);
    expect(fromCredits(fee('28.00', '12.40'))).toBe(false);
  });

  it('reads what the shop holds from its usage, its storage in whole MB rounded up', () => {
    const usage = {
      cycleStart: '',
      cycleEnd: '',
      metrics: [
        figure(UsageMetric.Products, 15, 150),
        figure(UsageMetric.Storage, 79.2 * MB, 2048 * MB),
        figure(UsageMetric.Seats, 1, 2),
      ],
      requestDays: [],
      suggestions: null,
      fastSpendAlertedAt: null,
      packs: [],
      payPerUse: [],
    } satisfies ShopUsage;
    expect(heldOf(usage)).toEqual({ products: 15, storageMb: 80, seats: 1 });
    expect(heldOf(undefined)).toBeNull();
  });
});

describe('the credits history past the limits', () => {
  const entry = (given: Partial<LedgerEntry>): LedgerEntry => ({
    id: 1,
    type: LedgerEntryType.QuotaUnlock,
    amount: '-10.00',
    units: null,
    rateUsed: null,
    reference: null,
    balanceAfter: '119.00',
    createdAt: '2026-12-20T12:40:00.000Z',
    ...given,
  });

  it('names an unlock by its order, with the open padlock', () => {
    const unlock = entry({
      reference: { orderId: 'o-7', orderNumber: '261130-0007', rate: '10.00' },
    });
    expect(entryTitle(unlock, t, 'bn', undefined)).toBe('row.quota_unlock · #261130-0007');
    expect(entryIcon(unlock)).toBe('lockOpen');
    expect(entryTitle(entry({}), t, 'bn', undefined)).toBe('row.quota_unlock');
  });

  it('names the extra product, its MB, the seat and each renewal line by what it was for', () => {
    expect(
      entryTitle(
        entry({
          type: LedgerEntryType.ProductFee,
          reference: { productId: 'p', kind: 'over_limit' },
        }),
        t,
        'bn',
        undefined,
      ),
    ).toBe('oq.rowProductOver');
    expect(
      entryTitle(entry({ type: LedgerEntryType.ProductFee, reference: {} }), t, 'bn', undefined),
    ).toBe('row.product_fee');
    expect(
      entryTitle(
        entry({ type: LedgerEntryType.StorageOver, reference: { mb: 3 } }),
        t,
        'bn',
        undefined,
      ),
    ).toBe('oq.rowStorageMb {"mb":3}');
    expect(entryTitle(entry({ type: LedgerEntryType.SeatOver }), t, 'bn', undefined)).toBe(
      'row.seat_over',
    );
    for (const [key, word] of [
      ['products', 'oq.rowRenewProducts'],
      ['storage_mb', 'oq.rowRenewStorage'],
      ['staff', 'oq.rowRenewStaff'],
    ] as const) {
      expect(
        entryTitle(
          entry({
            type: LedgerEntryType.PlanOverLimit,
            reference: { planPaymentId: 'p', key, extra: 5, months: 1 },
          }),
          t,
          'bn',
          undefined,
        ),
      ).toBe(word);
    }
    expect(
      entryTitle(
        entry({
          type: LedgerEntryType.TopUp,
          reference: { kind: 'over_limit_payment', planPaymentId: 'p' },
        }),
        t,
        'bn',
        undefined,
      ),
    ).toBe('oq.rowFromRenewal');
  });
});

describe('an upload outside a product past the storage', () => {
  const question = {
    figures: { kind: 'storage' as const, limitMb: 50, mb: 2, total: 100, balance: 4350 },
    video: false,
  };

  it('is refused as before when no sheet can ask', async () => {
    registerStorageAsk(null);
    await expect(askPastStorage(question)).resolves.toBeNull();
    // Nothing to tell, nothing thrown.
    tellOwnerPastStorage();
    paidPastStorage();
    tellTrialPastStorage({ limit: 'storage', products: null, storageMb: 500 });
  });

  it('asks the shell’s sheet, tells the owner through it, and says when the credits were taken', async () => {
    const said: string[] = [];
    registerStorageAsk({
      ask: (asked) => {
        said.push(`ask ${String(asked.figures.total)}`);
        return Promise.resolve({ credits: asked.figures.total });
      },
      tellOwner: () => said.push('owner'),
      paid: () => said.push('paid'),
      trial: (limit) => said.push(`trial ${String(limit.storageMb)}`),
    });
    await expect(askPastStorage(question)).resolves.toEqual({ credits: 100 });
    tellOwnerPastStorage();
    paidPastStorage();
    tellTrialPastStorage({ limit: 'storage', products: null, storageMb: 500 });
    expect(said).toEqual(['ask 100', 'owner', 'paid', 'trial 500']);
    registerStorageAsk(null);
  });
});

// The owner, 2026-12-25 (§3a): a trial past its products, storage or seats takes a plan, no credits.
describe('a trial past its limits', () => {
  const trialRefusal = (details: Record<string, unknown>) =>
    refused('plan_limit_reached', { trial: true, ...details });

  it('reads the limit and its figure from the refusal, and nothing else', () => {
    expect(
      trialLimitOf(trialRefusal({ limit: 'products', metric: 'products', products: 25 })),
    ).toEqual({ limit: 'products', products: 25, storageMb: null });
    expect(
      trialLimitOf(trialRefusal({ limit: 'storage', metric: 'storage', storage_mb: 500 })),
    ).toEqual({ limit: 'storage', products: null, storageMb: 500 });
    expect(trialLimitOf(trialRefusal({ limit: 'staff', metric: 'seats', seats: 1 }))?.limit).toBe(
      'staff',
    );
    // A paid plan's sheet, a refusal without the trial mark, another code: not a trial's.
    expect(trialLimitOf(refused('plan_limit_reached', { total: 250, balance: 100 }))).toBeNull();
    expect(trialLimitOf(refused('plan_limit_reached', { limit: 'products' }))).toBeNull();
    expect(trialLimitOf(refused('forbidden', { trial: true, limit: 'products' }, 403))).toBeNull();
    // A trial's refusal is no credits sheet.
    expect(limitSheetOf(trialRefusal({ limit: 'products', products: 25 }))).toBeNull();
  });

  it('titles its sheet by the limit, with the trial\u2019s figure when it has one', () => {
    expect(trialSheetTitle({ limit: 'products', products: 25, storageMb: null }, t)).toBe(
      'oq.trialProducts {"count":25}',
    );
    expect(trialSheetTitle({ limit: 'products', products: null, storageMb: null }, t)).toBe(
      'oq.trialProductsAny',
    );
    expect(trialSheetTitle({ limit: 'storage', products: null, storageMb: 1024 }, t)).toBe(
      'oq.trialStorage {"mb":"1,024"}',
    );
    expect(trialSheetTitle({ limit: 'storage', products: null, storageMb: null }, t)).toBe(
      'oq.trialStorageAny',
    );
    expect(trialSheetTitle({ limit: 'staff', products: null, storageMb: null }, t)).toBe(
      'oq.trialSeats',
    );
  });
});
