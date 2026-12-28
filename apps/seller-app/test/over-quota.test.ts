import { ApiClientError } from '@lytronix/api-client';
import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const oq = await import('../src/over-quota/rules');
const billing = await import('../src/billing/rules');
type OverQuotaView = import('../src/over-quota/model').OverQuotaView;
type LimitSheet = import('../src/over-quota/model').LimitSheet;
type LedgerEntry = import('../src/billing/model').LedgerEntry;
type PlanOverLimit = import('@lytronix/validators/common').PlanOverLimit;

/** A Basic shop's month (`oq-*`): 5 orders a month, 7 received, 2 locked, 4,350 credits, 1,000 an unlock. */
const BASIC: OverQuotaView = {
  orders: { quota: 5, received: 7, locked: 2, trial: false, cycleEnd: null },
  rates: { unlock: '10.00', product: '2.50', mb: '0.50', seat: '49.00' },
  credits: '43.50',
  autoUnlock: false,
  autoPayStorage: false,
  canPay: true,
};

describe('a locked order (OQ-02, OQ-05, OQ-06)', () => {
  it('is locked past the quota only, not by pay-as-you-go nor open', () => {
    expect(oq.quotaLocked({ access: 'locked', lockReason: 'quota' })).toBe(true);
    expect(oq.quotaLocked({ access: 'locked', lockReason: 'payg' })).toBe(false);
    expect(oq.quotaLocked({ access: 'open', lockReason: null })).toBe(false);
    expect(oq.quotaLocked({ access: 'locked' })).toBe(false);
  });

  it("says the month's or the trial's orders are used up, in the owner's words", () => {
    expect(oq.lockLine(BASIC)).toBe(
      'এই মাসের 5টা অর্ডার শেষ, তাই কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক করা হয়েছে।',
    );
    expect(oq.lockLine({ orders: { ...BASIC.orders, trial: true } })).toBe(
      'ট্রায়ালের 5টা অর্ডার শেষ, তাই কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক করা হয়েছে।',
    );
  });

  it('offers a trial only a plan, staff who may not pay the owner, short credits the top-up first', () => {
    expect(oq.lockWayOf(BASIC)).toBe('pay');
    expect(oq.lockWayOf({ ...BASIC, orders: { ...BASIC.orders, trial: true } })).toBe('trial');
    expect(oq.lockWayOf({ ...BASIC, canPay: false })).toBe('staff');
    expect(oq.lockWayOf({ ...BASIC, credits: '4.00' })).toBe('short');
    // Exactly the unlock's credits are enough.
    expect(oq.lockWayOf({ ...BASIC, credits: '10.00' })).toBe('pay');
  });

  it('labels the unlock with its credits, and all of them with the total', () => {
    expect(oq.unlockLabel('10.00')).toBe('1,000 ক্রেডিট দিয়ে অর্ডার আনলক করুন');
    expect(oq.unlockLabel('10.00', 2)).toBe('2,000 ক্রেডিট দিয়ে সব অর্ডার আনলক করুন');
  });

  it('asks before unlocking: what it takes, what there is, what stays (OQ-03)', () => {
    expect(oq.unlockAsk('10.00', '43.50')).toEqual({
      title: 'অর্ডারটি আনলক করবেন?',
      take: '1,000 ক্রেডিট',
      have: '4,350 ক্রেডিট',
      left: '3,350 ক্রেডিট',
      enough: true,
    });
    expect(oq.unlockAsk('10.00', '43.50', 2)).toMatchObject({
      title: '2টা অর্ডার আনলক করবেন?',
      take: '2,000 ক্রেডিট',
      left: '2,350 ক্রেডিট',
    });
    expect(oq.unlockAsk('10.00', '4.00').enough).toBe(false);
  });
});

describe('the list and Home (OQ-01, OQ-04, OQ-08)', () => {
  it('puts the count, the words and the way out over the list', () => {
    expect(oq.listTopOf(BASIC)).toEqual({
      lead: '2টা অর্ডার লক করা',
      words: ' · এই মাসের 5টা অর্ডার শেষ। ',
      link: 'সব আনলক ›',
    });
    expect(oq.listTopOf({ ...BASIC, orders: { ...BASIC.orders, trial: true } })).toEqual({
      lead: '2টা অর্ডার লক করা',
      words: ' · ট্রায়ালের 5টা অর্ডার শেষ। ',
      link: 'প্ল্যান নিন ›',
    });
    expect(oq.listTopOf({ ...BASIC, canPay: false })?.link).toBeNull();
    expect(oq.listTopOf({ ...BASIC, orders: { ...BASIC.orders, locked: 0 } })).toBeNull();
  });

  it("shows Home's card once anything is locked, unlocking all for their total", () => {
    expect(oq.homeCardOf(BASIC)).toEqual({
      title: 'এই মাসের 5টা অর্ডার শেষ · 2টা অর্ডার লক করা',
      body: 'নতুন অর্ডার আসতেই থাকবে, কাস্টমারের নাম, ফোন নম্বর, ঠিকানা লক থাকবে।',
      way: 'pay',
      unlockAll: '2,000 ক্রেডিট দিয়ে সব অর্ডার আনলক করুন',
    });
    // 1,500 credits cover one unlock but not both: the top-up leads.
    expect(oq.homeCardOf({ ...BASIC, credits: '15.00' })?.way).toBe('short');
    expect(oq.homeCardOf({ ...BASIC, canPay: false })).toMatchObject({
      way: 'staff',
      body: 'আনলক বা আপগ্রেড শপের মালিক করতে পারবেন। মালিককে বলুন।',
    });
    expect(oq.homeCardOf({ ...BASIC, orders: { ...BASIC.orders, locked: 0 } })).toBeNull();
  });
});

describe("a limit's refusal (402, 409, 429, 403)", () => {
  const product = {
    products: 10,
    product: 250,
    storageMb: 3,
    storage: 150,
    limitMb: 50,
    total: 400,
    balance: 4350,
  };

  it('reads the product, storage and seat sheets from their figures', () => {
    expect(oq.limitSheetOf(new ApiClientError('plan_limit_reached', 'full', product, 402))).toEqual(
      { kind: 'product', ...product },
    );
    expect(
      oq.limitSheetOf(
        new ApiClientError(
          'plan_limit_reached',
          'full',
          { metric: 'storage', storage_mb: 50, mb: 2, credits: 100, balance: 4350 },
          402,
        ),
      ),
    ).toEqual({ kind: 'storage', limitMb: 50, mb: 2, total: 100, balance: 4350 });
    expect(
      oq.limitSheetOf(
        new ApiClientError('plan_limit_reached', 'full', { credits: 4900, balance: 6350 }, 402),
      ),
    ).toEqual({ kind: 'seat', total: 4900, balance: 6350 });
    // 409: the charge grew meanwhile, the same figures.
    expect(oq.limitSheetOf(new ApiClientError('conflict', 'changed', product, 409))?.kind).toBe(
      'product',
    );
  });

  it('leaves every other refusal alone', () => {
    expect(oq.limitSheetOf(new ApiClientError('conflict', 'x', { amount: '149' }, 409))).toBeNull();
    expect(oq.limitSheetOf(new ApiClientError('forbidden', 'x', {}, 403))).toBeNull();
    expect(oq.limitSheetOf(new Error('offline'))).toBeNull();
  });

  it('reads short credits at the charge, and who may not spend them', () => {
    expect(
      oq.balanceAfterShort(
        new ApiClientError('quota_exceeded', 'x', { balance: '1.00', needed: '4.00' }, 429),
      ),
    ).toBe(100);
    expect(oq.balanceAfterShort(new ApiClientError('conflict', 'x', {}, 409))).toBeNull();
    expect(oq.ownerOnly(new ApiClientError('forbidden', 'x', {}, 403))).toBe(true);
    expect(oq.ownerOnly(new ApiClientError('conflict', 'x', {}, 409))).toBe(false);
  });
});

describe("a limit's sheet (OQ-P1…OQ-P4, OQ-S1, OQ-ST1, OQ-ST2)", () => {
  const p1: LimitSheet = {
    kind: 'product',
    products: 10,
    product: 250,
    storageMb: 3,
    storage: 150,
    limitMb: 50,
    total: 400,
    balance: 4350,
  };

  it('OQ-P1: the product and its photos, one total, one button, both add-ons', () => {
    expect(oq.sheetViewOf(p1)).toEqual({
      title: 'আপনার প্ল্যানের 10টা প্রোডাক্ট ফুল।',
      rows: [
        { k: 'প্রোডাক্ট', v: '250 ক্রেডিট' },
        { k: 'ছবি · 3 MB', v: '150 ক্রেডিট' },
        { k: 'মোট', v: '400 ক্রেডিট', bold: true },
        { k: 'আপনার আছে', v: '4,350 ক্রেডিট' },
      ],
      repeat: true,
      short: null,
      use: '400 ক্রেডিট দিয়ে প্রোডাক্ট যোগ করুন',
      addons: { products: true, storage: true },
      askOnce: false,
    });
  });

  it('OQ-P2: short of credits, it says how many more', () => {
    expect(oq.sheetViewOf({ ...p1, balance: 100 }).short).toBe('যোগ করতে আরও 300 ক্রেডিট লাগবে।');
    expect(oq.shortBy({ ...p1, balance: 100 })).toBe(300);
  });

  it('only one limit reached: only its line', () => {
    const view = oq.sheetViewOf({ ...p1, storageMb: 0, storage: 0, total: 250 });
    expect(view.rows.map((row) => row.k)).toEqual(['প্রোডাক্ট', 'মোট', 'আপনার আছে']);
    expect(view.addons).toEqual({ products: true, storage: false });
  });

  it('OQ-P4: editing, the storage line alone and "সেভ করুন"', () => {
    const view = oq.sheetViewOf({ ...p1, products: null, product: 0, total: 150 }, true);
    expect(view.title).toBe('স্টোরেজ ফুল (50 MB)');
    expect(view.rows.map((row) => `${row.k}: ${row.v}`)).toEqual([
      'ছবি · 3 MB: 150 ক্রেডিট',
      'মোট: 150 ক্রেডিট',
      'আপনার আছে: 4,350 ক্রেডিট',
    ]);
    expect(view.use).toBe('150 ক্রেডিট দিয়ে সেভ করুন');
    expect(
      oq.sheetViewOf({ ...p1, products: null, product: 0, total: 150, balance: 100 }, true).short,
    ).toBe('সেভ করতে আরও 50 ক্রেডিট লাগবে।');
  });

  it('OQ-S1: a picture outside a product, its MB and credits, the add-on and the switch', () => {
    expect(
      oq.sheetViewOf({ kind: 'storage', limitMb: 50, mb: 2, total: 100, balance: 4350 }),
    ).toEqual({
      title: 'স্টোরেজ ফুল (50 MB)',
      rows: [
        { k: 'ছবি · 2 MB', v: '100 ক্রেডিট' },
        { k: 'আপনার আছে', v: '4,350 ক্রেডিট' },
      ],
      repeat: true,
      short: null,
      use: '100 ক্রেডিট দিয়ে চালিয়ে যান',
      addons: { products: false, storage: true },
      askOnce: true,
    });
  });

  it('OQ-ST1, OQ-ST2: a seat for 4,900 credits, no add-on; short, 550 more', () => {
    const seat = oq.sheetViewOf({ kind: 'seat', total: 4900, balance: 6350 });
    expect(seat).toMatchObject({
      title: 'আপনার প্ল্যানের সব সিট ফুল।',
      rows: [
        { k: 'স্টাফ সিট', v: '4,900 ক্রেডিট' },
        { k: 'আপনার আছে', v: '6,350 ক্রেডিট' },
      ],
      repeat: true,
      short: null,
      use: '4,900 ক্রেডিট দিয়ে স্টাফ যোগ করুন',
      addons: { products: false, storage: false },
    });
    expect(oq.sheetViewOf({ kind: 'seat', total: 4900, balance: 4350 }).short).toBe(
      'যোগ করতে আরও 550 ক্রেডিট লাগবে।',
    );
  });

  it("reads which limit an owner-only refusal was for, and the plan's products", () => {
    const refusal = (details: Record<string, unknown>): ApiClientError =>
      new ApiClientError('forbidden', 'ask', details, 403);
    expect(oq.ownerOnlyOf(refusal({ limit: 'products', products: 10 }))).toEqual({
      kind: 'product',
      products: 10,
    });
    expect(oq.ownerOnlyOf(refusal({ limit: 'storage', products: null }))).toEqual({
      kind: 'storage',
      products: null,
    });
    expect(oq.ownerOnlyOf(refusal({ limit: 'staff' }))?.kind).toBe('seat');
    expect(oq.ownerOnlyOf(refusal({}))).toBeNull();
    expect(oq.ownerOnlyOf(new ApiClientError('conflict', 'x', { limit: 'staff' }, 409))).toBeNull();
  });

  it('OQ-P3: staff who may not spend the credits are told to ask the owner', () => {
    expect(oq.ownerOnlyView('product', 10)).toEqual({
      title: 'আপনার প্ল্যানের 10টা প্রোডাক্ট ফুল।',
      sub: 'নতুন প্রোডাক্ট যোগ করতে মালিককে বলুন।',
    });
    expect(oq.ownerOnlyView('product', null).title).toBe('আপনার প্ল্যানের প্রোডাক্ট ফুল।');
    expect(oq.ownerOnlyView('seat', null)).toEqual({
      title: 'আপনার প্ল্যানের সব সিট ফুল।',
      sub: 'নতুন স্টাফ যোগ করতে শপের মালিককে বলুন।',
    });
  });

  it('names the add-ons with their size and price, storage in MB', () => {
    expect(oq.addonLine('products', 500, '149')).toBe('+500 প্রোডাক্ট অ্যাড-অন · ৳149');
    expect(oq.addonLine('storage', 1024, '29.00')).toBe('এক্সট্রা স্টোরেজ · +1,024 MB · ৳29');
  });
});

describe('a trial past its products, storage or seats (OQ-P5, OQ-S4, OQ-ST3)', () => {
  const refusal = (details: Record<string, unknown>): ApiClientError =>
    new ApiClientError('plan_limit_reached', 'trial', details, 402);

  it('reads the trial refusal: its limit and the trial figure, no credits', () => {
    expect(
      oq.trialLimitOf(
        refusal({ trial: true, limit: 'products', metric: 'products', products: 25 }),
      ),
    ).toEqual({ kind: 'product', count: 25 });
    expect(
      oq.trialLimitOf(
        refusal({ trial: true, limit: 'storage', metric: 'storage', storage_mb: 500 }),
      ),
    ).toEqual({ kind: 'storage', count: 500 });
    expect(
      oq.trialLimitOf(refusal({ trial: true, limit: 'staff', metric: 'seats', seats: 1 })),
    ).toEqual({
      kind: 'seat',
      count: 1,
    });
    expect(oq.trialLimitOf(refusal({ trial: true, limit: 'products' }))).toEqual({
      kind: 'product',
      count: null,
    });
  });

  it("leaves a paid plan's sheet and every other refusal alone", () => {
    const paid = refusal({
      products: 10,
      product: 250,
      storageMb: 0,
      storage: 0,
      total: 250,
      balance: 4350,
    });
    expect(oq.trialLimitOf(paid)).toBeNull();
    expect(oq.limitSheetOf(paid)?.kind).toBe('product');
    // A trial refusal carries no credits, so it never reads as a credits sheet.
    expect(oq.limitSheetOf(refusal({ trial: true, limit: 'products', products: 25 }))).toBeNull();
    expect(oq.trialLimitOf(refusal({ trial: true, limit: 'api' }))).toBeNull();
    expect(
      oq.trialLimitOf(new ApiClientError('forbidden', 'x', { trial: true, limit: 'staff' }, 403)),
    ).toBeNull();
    expect(oq.trialLimitOf(new Error('offline'))).toBeNull();
  });

  it("words each one way out: the trial's products full and the form kept, storage in MB, the seats", () => {
    expect(oq.trialSheetOf({ kind: 'product', count: 25 })).toEqual({
      title: 'ট্রায়ালের 25টা প্রোডাক্ট ফুল।',
      sub: 'আপনার লেখা প্রোডাক্টটা এই ফর্মে থাকবে।',
    });
    expect(oq.trialSheetOf({ kind: 'storage', count: 500 })).toEqual({
      title: 'ট্রায়ালের স্টোরেজ ফুল (500 MB)।',
      sub: null,
    });
    expect(oq.trialSheetOf({ kind: 'seat', count: 1 })).toEqual({
      title: 'ট্রায়ালের সব সিট ফুল।',
      sub: null,
    });
    expect(oq.trialSheetOf({ kind: 'product', count: null }).title).toBe(
      'ট্রায়ালের প্রোডাক্ট ফুল।',
    );
    expect(oq.trialSheetOf({ kind: 'storage', count: null }).title).toBe('ট্রায়ালের স্টোরেজ ফুল।');
  });
});

describe('a smaller plan, a renewal and a first plan with the extra (OQ-D1…OQ-D3, OQ-R1, OQ-R2, OQ-T1)', () => {
  // Decision 23: `credits` is the top-up credits the shop holds, the only ones that may pay the fee.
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

  it('writes where a move goes: "বেসিকে", "Starter-এ"', () => {
    expect(oq.locative('বেসিক')).toBe('বেসিকে');
    expect(oq.locative('Starter')).toBe('Starter-এ');
  });

  it('OQ-D1: each extra with its way, the month, and from the credits', () => {
    expect(oq.downBoxOf(fee('0.00', '43.50'), { price: '149.00', plan: 'বেসিক' })).toEqual({
      lines: [
        { text: 'বাড়তি 5টা প্রোডাক্ট:', amount: '12.50', link: 'products' },
        { text: 'বাড়তি 30 MB:', amount: '15.00', link: 'files' },
      ],
      monthly: { text: 'যতদিন বাড়তি থাকবে, প্রতি মাসে', amount: '27.50' },
      how: 'আপনার টপ-আপ করা ক্রেডিট থেকে কাটা হবে (আছে 4,350)। বেসিকের পেমেন্ট ৳149।',
    });
  });

  it("OQ-D3: credits short, Basic's one payment of ৳177, the credits untouched", () => {
    expect(oq.downBoxOf(fee('28.00', '12.40'), { price: '149.00', plan: 'বেসিক' })?.how).toBe(
      'আপনার টপ-আপ করা ক্রেডিট কম (আছে 1,240), তাই বেসিকের পেমেন্ট হবে ৳177; আপনার ক্রেডিট যেমন আছে থাকবে।',
    );
  });

  it("decision 23: the top-up credits decide, never the whole balance with the plan's own", () => {
    // The shop holds 5,000 of Basic\'s credits and 1,240 topped up: the fee is short, in the one payment.
    expect(oq.downBoxOf(fee('28.00', '12.40'), { price: '149', plan: 'Starter' })?.how).toBe(
      'আপনার টপ-আপ করা ক্রেডিট কম (আছে 1,240), তাই Starter-এর পেমেন্ট হবে ৳177; আপনার ক্রেডিট যেমন আছে থাকবে।',
    );
  });

  it('a 3-month term says the month, not the term', () => {
    const three: PlanOverLimit = { ...fee('0.00', '100'), months: 3, total: '82.50' };
    expect(oq.downBoxOf(three, { price: '420', plan: 'বেসিক' })?.monthly.amount).toBe('27.50');
  });

  it('OQ-D2: nothing extra, no box; what fits, in green', () => {
    expect(oq.downBoxOf(null, { price: '149', plan: 'বেসিক' })).toBeNull();
    expect(
      oq.fitLinesOf(
        { products: 10, storageMb: 48, staff: 1 },
        { products: 10, storageMb: 50, staff: 1 },
      ),
    ).toEqual(['প্রোডাক্ট ঠিক আছে: 10টা', 'স্টোরেজ ঠিক আছে: 48 MB', 'স্টাফ ঠিক আছে: 1 জন']);
    // A limit the plan leaves open isn't named.
    expect(
      oq.fitLinesOf(
        { products: 10, storageMb: 48, staff: 1 },
        { products: null, storageMb: 50, staff: null },
      ),
    ).toEqual(['স্টোরেজ ঠিক আছে: 48 MB']);
  });

  it("OQ-R1: the renewal's extra from the credits, the plan's price alone", () => {
    expect(
      oq.renewViewOf(fee('0.00', '43.50'), {
        planLine: 'বেসিক · ১ মাস',
        price: '149',
        amount: '149',
        plan: 'বেসিক',
        renew: true,
      }),
    ).toEqual({
      title: 'বেসিক রিনিউ · ৳149',
      rows: [
        { k: 'বেসিক · ১ মাস', v: '৳149' },
        { k: 'বাড়তি 5টা প্রোডাক্ট', v: '1,250 ক্রেডিট' },
        { k: 'বাড়তি 30 MB', v: '1,500 ক্রেডিট' },
        { k: 'আপনার টপ-আপ করা ক্রেডিট থেকে কাটা হবে', v: '2,750 ক্রেডিট' },
        { k: 'দিতে হবে', v: '৳149', bold: true },
      ],
      covered: true,
      note: 'টপ-আপ করা ক্রেডিট আছে 4,350।',
    });
  });

  it('OQ-R2: credits short, one payment of ৳177 with ৳28 for the extra', () => {
    const view = oq.renewViewOf(fee('28.00', '12.40'), {
      planLine: 'বেসিক · ১ মাস',
      price: '149',
      amount: '177',
      plan: 'বেসিক',
      renew: true,
    });
    expect(view?.title).toBe('বেসিক রিনিউ · ৳177');
    expect(view?.rows.slice(3)).toEqual([
      { k: 'বাড়তির জন্য', v: '৳28' },
      { k: 'দিতে হবে', v: '৳177', bold: true },
    ]);
    expect(view?.note).toBe(
      'আপনার টপ-আপ করা ক্রেডিট কম (আছে 1,240), তাই বাড়তিটা এই পেমেন্টে যোগ হলো। আপনার ক্রেডিট যেমন আছে থাকবে।',
    );
  });

  it('OQ-T1: the first plan after a trial, no credits at all', () => {
    const view = oq.renewViewOf(fee('28.00', '0.00'), {
      planLine: 'বেসিক · ১ মাস',
      price: '149',
      amount: '177',
      plan: 'বেসিক',
      renew: false,
    });
    expect(view?.title).toBe('বেসিক নিন · ৳177');
    expect(view?.note).toBe('আপনার টপ-আপ করা ক্রেডিট নেই, তাই বাড়তিটা এই পেমেন্টে যোগ হলো।');
    expect(
      oq.renewViewOf(null, {
        planLine: '',
        price: '149',
        amount: '149',
        plan: 'বেসিক',
        renew: true,
      }),
    ).toBeNull();
  });

  it('reads what the shop holds from its usage: storage in whole MB, rounded up', () => {
    expect(
      oq.heldOf([
        { metric: 'products', used: 15 },
        { metric: 'storage', used: 79.4 * 1024 * 1024 },
        { metric: 'seats', used: 1 },
      ]),
    ).toEqual({ products: 15, storageMb: 80, staff: 1 });
  });
});

describe("Usage's rates (G-12)", () => {
  it('lists what passing each limit costs, after the plan’s own limit; no order fee, no Listener fee', () => {
    const rates = billing.feeRatesOf([
      { key: 'quota_unlock', value: '10.00' },
      { key: 'over_limit_product', value: '2.50' },
      { key: 'storage_per_mb', value: '0.50' },
      { key: 'over_limit_seat', value: '49.00' },
      { key: 'payg_order_fee_pct', value: '1.5' },
      { key: 'listener_verification_pct', value: '0.10' },
    ]);
    expect(rates).toMatchObject({ unlock: '10.00', product: '2.50', mb: '0.50', seat: '49.00' });
    expect(Object.keys(rates)).not.toContain('orderPct');
    expect(oq.overRatesOf(rates, { orders: 5, products: 10, storageMb: 50 })).toEqual([
      { title: 'অর্ডার আনলক', sub: 'মাসে 5টার পরে', value: '1,000' },
      { title: 'বাড়তি প্রোডাক্ট', sub: '10টার পরে', value: '250' },
      { title: 'বাড়তি স্টোরেজ, প্রতি MB', sub: '50 MB-র পরে', value: '50' },
      { title: 'বাড়তি স্টাফ সিট', sub: '', value: '4,900' },
    ]);
  });

  it('leaves out a rate that is nothing, and a limit that is unknown', () => {
    expect(
      oq.overRatesOf(
        { unlock: '10.00', product: '0', mb: null, seat: '49.00' },
        { orders: null, products: 10, storageMb: null },
      ),
    ).toEqual([
      { title: 'অর্ডার আনলক', sub: '', value: '1,000' },
      { title: 'বাড়তি স্টাফ সিট', sub: '', value: '4,900' },
    ]);
  });
});

describe('the credits history past the limits (G-01…G-03)', () => {
  const NOW = new Date('2026-12-23T04:42:00.000Z');
  const entry = (type: string, amount: string, at: string, reference: unknown): LedgerEntry => ({
    id: 1,
    type,
    amount,
    units: null,
    rateUsed: null,
    reference,
    balanceAfter: '0',
    createdAt: at,
  });

  it("names an unlock by its order, and an earlier month's order by its month", () => {
    expect(
      billing.ledgerRow(
        entry('quota_unlock', '-10.00', '2026-12-20T12:40:00Z', { orderNumber: '261130-0007' }),
        [],
        NOW,
      ),
    ).toEqual({
      title: 'অর্ডার আনলক · #261130-0007',
      sub: 'নভেম্বরের · 20 ডিসে. 18:40',
      amount: '−1,000',
      plus: false,
    });
    // This month's order: the time alone.
    expect(
      billing.ledgerRow(
        entry('quota_unlock', '-10.00', '2026-12-20T12:40:00Z', { orderNumber: '261218-0002' }),
        [],
        NOW,
      ).sub,
    ).toBe('20 ডিসে. 18:40');
  });

  it('names the extra product, the MB, the seat and each renewal extra', () => {
    const title = (type: string, reference: unknown): string =>
      billing.ledgerRow(entry(type, '-2.50', '2026-12-20T12:40:00Z', reference), [], NOW).title;
    expect(title('product_fee', { kind: 'over_limit' })).toBe('বাড়তি প্রোডাক্ট');
    expect(title('storage_over', { mb: 3 })).toBe('বাড়তি স্টোরেজ · 3 MB');
    expect(title('seat_over', { staffId: 's' })).toBe('বাড়তি স্টাফ সিট');
    expect(title('plan_over_limit', { key: 'products' })).toBe('বাড়তি প্রোডাক্ট · রিনিউ');
    expect(title('plan_over_limit', { key: 'storage_mb' })).toBe('বাড়তি স্টোরেজ · রিনিউ');
    expect(title('plan_over_limit', { key: 'staff' })).toBe('বাড়তি স্টাফ · রিনিউ');
    expect(title('top_up', { kind: 'over_limit_payment', planPaymentId: 'p' })).toBe(
      'রিনিউয়ের পেমেন্ট থেকে',
    );
  });

  it('still draws a kind it does not know, without failing', () => {
    expect(
      billing.ledgerRow(entry('new_kind', '-1.00', '2026-12-20T12:40:00Z', null), [], NOW),
    ).toMatchObject({
      title: 'new_kind',
      amount: '−100',
    });
    expect(billing.orderMonthOf('ABC-1')).toBeNull();
    expect(billing.orderMonthOf('261130-0007')).toMatchObject({ y: 2026, m: 11 });
  });
});

describe('the auto-unlock switch and the biggest files (OQ-U1, OQ-U2, OQ-F1, OQ-F2)', () => {
  type BiggestFile = import('../src/over-quota/model').BiggestFile;
  const fileOf = (over: Partial<BiggestFile>): BiggestFile => ({
    id: 'f',
    kind: 'image',
    bytes: 6.4 * 1024 * 1024,
    urls: null,
    uses: {
      products: 1,
      videos: 0,
      categories: 0,
      swatches: 0,
      sizeCharts: 0,
      logo: false,
      brand: false,
    },
    usedBy: { name: 'চিকনকারি কুর্তি', photo: 1 },
    ...over,
  });

  it('shows the switch on a plan with a quota to whoever may pay: off, or what each order costs', () => {
    expect(oq.autoUnlockOf(BASIC)).toEqual({ on: false, sub: 'বন্ধ' });
    expect(oq.autoUnlockOf({ ...BASIC, autoUnlock: true })).toEqual({
      on: true,
      sub: 'প্রতি অর্ডারে 1,000 ক্রেডিট।',
    });
    expect(oq.autoUnlockOf({ ...BASIC, canPay: false })).toBeNull();
    expect(oq.autoUnlockOf({ ...BASIC, orders: { ...BASIC.orders, trial: true } })).toBeNull();
    expect(oq.autoUnlockOf({ ...BASIC, orders: { ...BASIC.orders, quota: null } })).toBeNull();
    expect(oq.autoUnlockOf(null)).toBeNull();
  });

  it('names what a file shows on, as the sketch writes its rows', () => {
    expect(oq.fileLabel(fileOf({}))).toBe('চিকনকারি কুর্তি · ছবি 1');
    expect(
      oq.fileLabel(
        fileOf({
          kind: 'video',
          uses: {
            products: 0,
            videos: 1,
            categories: 0,
            swatches: 0,
            sizeCharts: 0,
            logo: false,
            brand: false,
          },
          usedBy: { name: 'কটন পাঞ্জাবি', photo: null },
        }),
      ),
    ).toBe('কটন পাঞ্জাবি · ভিডিও');
    expect(
      oq.fileLabel(
        fileOf({
          uses: {
            products: 0,
            videos: 0,
            categories: 1,
            swatches: 0,
            sizeCharts: 0,
            logo: false,
            brand: false,
          },
          usedBy: { name: 'শাড়ি', photo: null },
        }),
      ),
    ).toBe('শাড়ি · ক্যাটাগরির ছবি');
    expect(
      oq.fileLabel(
        fileOf({
          uses: {
            products: 0,
            videos: 0,
            categories: 0,
            swatches: 0,
            sizeCharts: 0,
            logo: true,
            brand: false,
          },
          usedBy: null,
        }),
      ),
    ).toBe('শপের লোগো');
    expect(oq.fileLabel(fileOf({ usedBy: null }))).toBe('প্রোডাক্টের ছবি');
    expect(oq.megabytesOf(21.4 * 1024 * 1024)).toBe('21.4');
  });

  it("takes the banner's figures from the plan card's fee: its MB line, a month of it", () => {
    const fee: PlanOverLimit = {
      months: 3,
      lines: [
        { key: 'products', extra: 5, amount: '37.50' },
        { key: 'storage_mb', extra: 30, amount: '45.00' },
      ],
      total: '82.50',
      payTaka: '0.00',
      credits: '43.50',
    };
    expect(oq.filesExtraOf(fee, 'বেসিক', 50)).toEqual({
      planName: 'বেসিক',
      extraMb: 30,
      monthly: 1500,
      limitMb: 50,
    });
    expect(oq.filesExtraOf({ ...fee, lines: fee.lines.slice(0, 1) }, 'বেসিক', 50)).toBeNull();
    expect(oq.filesExtraOf(null, 'বেসিক', 50)).toBeNull();
  });
});
