import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const rules = await import('../src/billing/rules');
const { routeOf } = await import('../src/hub/links');
type PayView = import('../src/billing/model').PayView;
type PayMethod = import('../src/billing/model').PayMethod;
type Balance = import('../src/billing/model').Balance;
type BillingPayment = import('../src/billing/model').BillingPayment;

const NOW = new Date('2026-12-21T04:42:00.000Z'); // 10:42 in Dhaka

const BKASH: PayMethod = {
  method: 'bkash',
  kind: 'wallet',
  way: 'listener',
  accountName: 'Lytro',
  number: '01811223344',
  bank: null,
};
const NAGAD: PayMethod = { ...BKASH, method: 'nagad', way: 'manual' };
const BANK: PayMethod = {
  method: 'bank',
  kind: 'bank',
  way: 'manual',
  accountName: 'Lytronix Ltd',
  number: null,
  bank: {
    bankName: 'BRAC Bank',
    accountNumber: '1501204567890001',
    branch: null,
    routingNumber: '060261726',
    swiftCode: null,
    instructions: null,
  },
};

function view(change: Partial<PayView> = {}): PayView {
  return {
    paymentId: 'p',
    kind: 'renewal',
    label: 'Starter · 1 মাস',
    amount: '349.00',
    state: 'awaiting_payment',
    expiresAt: new Date(NOW.getTime() + 30 * 60 * 1000).toISOString(),
    method: null,
    methods: [BKASH, NAGAD, BANK],
    listenerOnline: true,
    idChangesLeft: 3,
    gatewayResult: null,
    submitted: null,
    rejected: null,
    review: null,
    trust: null,
    pageUrl: 'https://pay.lytro.app/abc',
    ...change,
  };
}

function sent(secondsAgo: number): PayView['submitted'] {
  return {
    method: 'nagad',
    transactionId: 'NG7H2Q9K',
    senderNumber: '01711234567',
    submittedAt: new Date(NOW.getTime() - secondsAgo * 1000).toISOString(),
  };
}

const BALANCE: Balance = {
  amount: '117.95',
  prepaid: '17.95',
  held: '0',
  frozen: false,
  topUpMin: 10,
  topUpMax: 2000,
};

describe('which credits pay for a plan (PREPAID-PLAN A2, G-06, G-08)', () => {
  it("counts only top-up credits: a plan's own credits never pay a plan", () => {
    expect(rules.planPayable(BALANCE)).toBe(100);
    expect(rules.planPayable({ ...BALANCE, prepaid: undefined })).toBe(117.95);
  });

  it('pays nothing from frozen credits, or before the balance is known', () => {
    expect(rules.planPayable({ ...BALANCE, frozen: true })).toBeNull();
    expect(rules.planPayable(null)).toBeNull();
  });

  it('pays a plan that gives credits (Basic) by wallet only, another from top-up credits when they cover it', () => {
    expect(rules.planPayOptions({ platformFee: '99' }, 149, BALANCE)).toEqual({
      credits: false,
      enough: false,
      payable: 100,
    });
    expect(rules.planPayOptions({ platformFee: null }, 100, BALANCE).enough).toBe(true);
    expect(rules.planPayOptions({ platformFee: null }, 349, BALANCE).enough).toBe(false);
  });

  it("works out a term's credits: the fee's discount never touches them", () => {
    expect(rules.termCredit({ platformFee: '99' }, '149', 1, '149')).toBe('50.00');
    expect(rules.termCredit({ platformFee: '99' }, '149', 3, '420')).toBe('150.00');
    expect(rules.termCredit({ platformFee: null }, '349', 1, '349')).toBe('0.00');
    expect(rules.credits('150.00')).toBe('15,000 ক্রেডিট');
  });
});

describe('credits as the app writes them', () => {
  it('writes the total, the history and the top-up in whole credits with commas', () => {
    expect(rules.signedFigure('-27.75')).toBe('−2,775');
    expect(rules.signedFigure('50')).toBe('+5,000');
    expect(rules.credits(10)).toBe('1,000 ক্রেডিট');
  });

  it("offers the sketch's ৳10, 20, 50 and 100, within the platform's limits", () => {
    expect(rules.topUpPresets(10, 2000)).toEqual([10, 20, 50, 100]);
    expect(rules.topUpPresets(20, 60)).toEqual([20, 50]);
    expect(rules.topUpPresets(100, 50000)).toEqual([100]);
  });

  it('names a missed renewal that cancelled a plan’s credits, and a plan credit by its plan and month', () => {
    const cancel = {
      id: 9,
      type: 'adjustment',
      amount: '-17.95',
      units: null,
      rateUsed: null,
      reference: { kind: 'prepaid_cancelled', reason: 'lapsed' },
      balanceAfter: '0',
      createdAt: '2027-01-06T18:00:00Z',
    };
    expect(rules.isPrepaidCancel(cancel)).toBe(true);
    expect(rules.ledgerRow(cancel, [], NOW)).toMatchObject({
      title: 'প্রিপেইড ক্রেডিট বাতিল',
      amount: '−1,795',
      plus: false,
    });
    const plan: BillingPayment = {
      id: 'b1',
      kind: 'purchase',
      planId: null,
      billingTermId: null,
      amount: '149',
      state: 'paid',
      method: 'nagad',
      transactionId: null,
      senderNumber: null,
      quotedAt: NOW.toISOString(),
      planName: 'বেসিক',
      billingTerm: null,
      invoice: null,
      addons: [],
      earlierShop: false,
    };
    expect(
      rules.ledgerRow(
        {
          ...cancel,
          type: 'top_up',
          amount: '50',
          reference: { kind: 'plan_credit', planPaymentId: 'b1' },
          createdAt: '2026-12-03T04:12:00Z',
        },
        [plan],
        NOW,
      ),
    ).toEqual({
      title: 'বেসিক · ডিসেম্বর',
      sub: '৳149 পেমেন্ট · 3 ডিসে. 10:12',
      amount: '+5,000',
      plus: true,
    });
  });
});

describe('paying Lytro: the trust states (TRUST-FIRST-PAYMENTS, G-48…G-55)', () => {
  it('rings while the listener may still match the SMS, then shows the plan on and being checked', () => {
    const trusted = { what: 'plan' as const, on: true, until: null, waits: null };
    expect(
      rules.payScreenOf(view({ state: 'checking', submitted: sent(5), trust: trusted }), null, NOW),
    ).toBe('checking');
    expect(
      rules.payScreenOf(
        view({ state: 'checking', submitted: sent(31), trust: trusted }),
        null,
        NOW,
      ),
    ).toBe('trusted');
  });

  it('turns a plan on at once on a manual way: no phone to wait for', () => {
    const trusted = { what: 'plan' as const, on: true, until: null, waits: null };
    expect(
      rules.payScreenOf(
        view({ state: 'checking', listenerOnline: false, submitted: sent(1), trust: trusted }),
        null,
        NOW,
      ),
    ).toBe('trusted');
  });

  it('never trusts a top-up: it waits for the check', () => {
    expect(
      rules.payScreenOf(
        view({
          kind: 'top_up',
          state: 'checking',
          listenerOnline: false,
          submitted: sent(1),
          trust: { what: 'top_up', on: false, until: null, waits: null },
        }),
        null,
        NOW,
      ),
    ).toBe('top-up-waits');
  });

  it('says why a plan waits: another payment still being checked, or an earlier rejection', () => {
    const waits = (reason: 'open' | 'rejected'): PayView =>
      view({
        state: 'checking',
        listenerOnline: false,
        submitted: sent(1),
        trust: { what: 'plan', on: false, until: null, waits: reason },
      });
    expect(rules.payScreenOf(waits('open'), null, NOW)).toBe('waits-open');
    expect(rules.payScreenOf(waits('rejected'), null, NOW)).toBe('waits-rejected');
    expect(
      rules.payScreenOf(
        view({ state: 'checking', listenerOnline: false, submitted: sent(1) }),
        null,
        NOW,
      ),
    ).toBe('manual');
    expect(rules.payScreenOf(view({ state: 'checking', submitted: sent(40) }), null, NOW)).toBe(
      'late',
    );
  });

  it('shows the amount not matching, paid, rejected later, lapsed and cancelled as the page does', () => {
    expect(
      rules.payScreenOf(view({ state: 'needs_review', review: { reason: 'amount' } }), null, NOW),
    ).toBe('review');
    expect(rules.payScreenOf(view({ state: 'verified' }), null, NOW)).toBe('verified');
    expect(
      rules.payScreenOf(view({ state: 'failed', rejected: { note: 'no money' } }), null, NOW),
    ).toBe('rejected');
    expect(rules.payScreenOf(view({ state: 'expired' }), null, NOW)).toBe('expired');
    expect(rules.payScreenOf(view({ state: 'cancelled' }), null, NOW)).toBe('cancelled');
  });

  it('reads again while a screen can change by itself, never on a finished one', () => {
    expect(rules.waitsForNews('checking')).toBe(true);
    expect(rules.waitsForNews('trusted')).toBe(true);
    expect(rules.waitsForNews('verified')).toBe(false);
    expect(rules.waitsForNews('wallet')).toBe(false);
  });
});

describe('paying Lytro: the method picker (G-40) from the console ways', () => {
  it('opens on the picker, then a wallet’s Send Money or the bank by what was picked', () => {
    expect(rules.payScreenOf(view(), null, NOW)).toBe('pick');
    expect(rules.payScreenOf(view(), 'nagad', NOW)).toBe('wallet');
    expect(rules.payScreenOf(view(), 'bank', NOW)).toBe('bank');
    expect(rules.payScreenOf(view({ methods: [] }), null, NOW)).toBe('none');
  });

  it("hands an automatic wallet to its own checkout, and its Send Money on 'নিজে টাকা পাঠান'", () => {
    const automatic = view({ methods: [{ ...BKASH, way: 'automated' }, NAGAD] });
    expect(rules.payScreenOf(automatic, 'bkash', NOW)).toBe('hand');
    expect(rules.payScreenOf(automatic, 'bkash', NOW, true)).toBe('wallet');
    expect(
      rules.payScreenOf(view({ method: 'bkash', gatewayResult: 'cancelled' }), null, NOW),
    ).toBe('gateway-cancelled');
    expect(rules.payScreenOf(view({ method: 'bkash', gatewayResult: 'failed' }), null, NOW)).toBe(
      'gateway-failed',
    );
  });

  it("words each method's line from its way, never written into the app", () => {
    expect(rules.methodLine({ ...BKASH, way: 'automated' })).toBe(
      'bKash অ্যাপে পে করবেন, ফিরে এলে নিজে থেকে যোগ হবে',
    );
    expect(rules.methodLine(BKASH)).toBe(
      'Send Money করে ট্রান্সজেকশন আইডি দিন · SMS মিলিয়ে নিজে থেকে ভেরিফাই হয়',
    );
    expect(rules.methodLine(NAGAD)).toBe(
      'Send Money করে ট্রান্সজেকশন আইডি দিন · Lytro চেক করে কনফার্ম করবে',
    );
    expect(rules.methodLine(BANK)).toBe('টাকা পাঠিয়ে রেফারেন্স দিন · Lytro চেক করে কনফার্ম করবে');
    expect(rules.pickerSections([BKASH, BANK, NAGAD])).toEqual({
      wallets: [BKASH, NAGAD],
      banks: [BANK],
    });
  });

  it("spells the page's Send Money steps, Lytro's number with its কপি and the amount highlighted", () => {
    const steps = rules.walletSteps('nagad', '01811223344', '349.00');
    expect(steps).toHaveLength(5);
    expect(steps[2]).toEqual([
      { text: 'প্রাপক নম্বর: ' },
      { text: '01811223344', hl: true, copy: '01811223344' },
    ]);
    expect(steps[3]?.find((part) => part.hl)?.text).toBe('349');
    expect(rules.walletSteps('bkash', '01811223344', '349')[0]?.[0]).toEqual({
      text: '*247#',
      hl: true,
    });
    if (BANK.bank === null) throw new Error('the bank has its account');
    const bank = rules.bankSteps(BANK.bank, BANK.accountName, '349');
    expect(bank.map((row) => row.map((part) => part.text).join(''))).toEqual([
      'এই অ্যাকাউন্টে 349 টাকা পাঠান:',
      'ব্যাংক: BRAC Bank',
      'অ্যাকাউন্টের নাম: Lytronix Ltd',
      'অ্যাকাউন্ট নম্বর: 1501204567890001',
      'রাউটিং: 060261726',
      'পাঠানোর পর উপরের বক্সে রেফারেন্স দিয়ে ভেরিফাই করুন।',
    ]);
  });

  it("gives a step the page's line: 19.5 for plain words, 21.38 where a key word rises over them (PR D)", () => {
    const steps = rules.walletSteps('nagad', '01811223344', '349');
    expect(steps.map((step) => rules.stepLine(step))).toEqual([21.38, 21.38, 21.38, 21.38, 21.38]);
    expect(rules.stepLine([{ text: 'পাঠানোর পর উপরের বক্সে রেফারেন্স দিয়ে ভেরিফাই করুন।' }])).toBe(
      19.5,
    );
    // Nagad's first step wraps with its key words on the first line only: the mean of 21.38 and 19.5.
    const first = steps[0] ?? [];
    expect(
      rules.stepLineOf(
        ['*167# ডায়াল করে আপনার NAGAD মোবাইল ', 'মেনুতে যান অথবা অ্যাপে যান।'],
        first,
      ),
    ).toBe(20.44);
    expect(rules.stepLineOf(['*167# ডায়াল করে আপনার NAGAD মোবাইল মেনুতে'], first)).toBe(21.38);
    expect(rules.stepLineOf([], first)).toBe(21.38);
  });

  it("counts the page's window down and checks an ID's shape before sending it", () => {
    expect(
      rules.countdown(new Date(NOW.getTime() + (29 * 60 + 40) * 1000).toISOString(), NOW),
    ).toBe('29:40');
    expect(rules.countdown(new Date(NOW.getTime() - 1000).toISOString(), NOW)).toBe('00:00');
    expect(rules.trxShapeOk('NG7H2Q9K')).toBe(true);
    expect(rules.trxShapeOk('AB12')).toBe(false);
    expect(rules.trxShapeOk('NG7H-2Q9K')).toBe(false);
  });
});

describe("Home's plan cards (G-16…G-21)", () => {
  const base = {
    planName: 'বেসিক',
    lapseStages: { grace: 3, readOnly: 30, locked: 30, archived: 30 },
    onTrialPlan: false,
    prepaid: '17.95',
    renewal: '149',
    cheapest: { name: 'বেসিক', price: '149' },
  };
  const end = (days: number): string =>
    new Date(NOW.getTime() + days * 24 * 3600 * 1000 - 60_000).toISOString();

  it('warns on the trial’s day 25 and day 29, naming the cheapest plan', () => {
    expect(rules.planCardOf({ ...base, state: 'trial', periodEnd: end(5) }, NOW)).toMatchObject({
      tone: 'info',
      title: 'ট্রায়াল 5 দিন পর শেষ হবে (26 ডিসেম্বর)।',
      body: 'শপ চালু রাখতে একটা প্ল্যান নিন। বেসিক মাসে ৳149।',
      action: 'plans',
    });
    expect(rules.planCardOf({ ...base, state: 'trial', periodEnd: end(1) }, NOW)?.title).toBe(
      'ট্রায়াল আগামীকাল শেষ হবে।',
    );
    expect(rules.planCardOf({ ...base, state: 'trial', periodEnd: end(10) }, NOW)).toBeNull();
  });

  it('names the credits a missed renewal cancels, three days before and in grace', () => {
    expect(rules.planCardOf({ ...base, state: 'active', periodEnd: end(3) }, NOW)).toMatchObject({
      title: 'বেসিক 3 দিন পর শেষ হবে (24 ডিসেম্বর)।',
      body: 'রিনিউ না করলে 1,795 ক্রেডিট বাতিল হবে।',
      button: '৳149-এ রিনিউ',
      action: 'renew',
    });
    expect(rules.planCardOf({ ...base, state: 'grace', periodEnd: end(-1) }, NOW)).toMatchObject({
      tone: 'warn',
      title: 'বেসিকের মেয়াদ শেষ।',
      body: '23 ডিসেম্বরের মধ্যে রিনিউ করুন, নইলে শপ রিড-অনলি হবে আর 1,795 ক্রেডিট বাতিল হবে।',
    });
  });

  it('ends a trial into grace with a plan to take, and a read-only shop with everything kept', () => {
    expect(
      rules.planCardOf({ ...base, state: 'grace', onTrialPlan: true, periodEnd: end(0) }, NOW),
    ).toMatchObject({
      title: 'ট্রায়াল শেষ।',
      button: 'প্ল্যান নিন',
      action: 'plans',
    });
    expect(
      rules.planCardOf({ ...base, state: 'read_only', periodEnd: end(-5) }, NOW),
    ).toMatchObject({
      title: 'রিড-অনলি',
      body: 'শপ রিড-অনলি, স্টোরফ্রন্ট বন্ধ। একটা প্ল্যান নিলেই আবার চালু হবে, সব ডেটা আছে।',
    });
  });

  it('never offers pay-as-you-go: a shop on it gets no card', () => {
    expect(rules.planCardOf({ ...base, state: 'pay_as_you_go', periodEnd: null }, NOW)).toBeNull();
  });
});

describe('billing rows and links', () => {
  it('words a payment’s state as the web does, trust first’s for a trusted one', () => {
    expect(rules.paymentChip({ state: 'checking', trustedAt: '2026-12-21T04:00:00Z' })).toEqual({
      label: 'চালু · চেক হচ্ছে',
      tone: 'p',
    });
    expect(rules.paymentChip({ state: 'rejected', trustedAt: '2026-12-21T04:00:00Z' }).label).toBe(
      'রিজেক্টেড · আগের মতো',
    );
    expect(rules.paymentChip({ state: 'paid', trustedAt: null }).label).toBe('পেইড');
    expect(rules.invoiceNo(42)).toBe('INV-000042');
  });

  it('writes the possessive of a plan or a date as the sketch does', () => {
    expect(rules.genitive('বেসিক')).toBe('বেসিকের');
    expect(rules.genitive('6 জানুয়ারি')).toBe('6 জানুয়ারির');
    expect(rules.genitive('Starter')).toBe('Starter-এর');
  });

  it('opens the money pages natively, a pack’s sheet as the dashboard’s', () => {
    const id = '7d1c2b8a-1111-4222-8333-944455556666';
    expect(routeOf('megh', '/megh/balance?topup=1')).toEqual({ screen: 'Wallet', topUp: true });
    expect(routeOf('megh', '/plan')).toEqual({ screen: 'Plans' });
    expect(routeOf('megh', '/billing')).toEqual({ screen: 'Billing' });
    expect(routeOf('megh', `/billing/${id}`)).toEqual({ screen: 'BillingPayment', id });
    expect(routeOf('megh', '/usage')).toEqual({ screen: 'Usage' });
    expect(routeOf('megh', '/addons')).toEqual({ screen: 'Addons' });
    expect(routeOf('megh', '/addons?pack=requests')).toEqual({
      screen: 'Web',
      path: '/megh/addons?pack=requests',
    });
  });
});

describe('the shop around its pages (C-84, C-88, C-91)', async () => {
  const account = await import('../src/account/rules');
  type NoticeSummary = import('../src/account/account-api').NoticeSummary;
  const summary = (change: Partial<NoticeSummary> = {}): NoticeSummary => ({
    unread: 0,
    banners: [],
    prompts: [],
    toAcknowledge: [],
    maintenance: null,
    ...change,
  });
  const base = {
    summary: null,
    state: 'active',
    periodEnd: null,
    emailBounced: false,
    isOwner: true,
    plans: true,
    lifecycle: true,
  };

  it("lays Lytro's bands first, then ONE of the shop's: the bounce over the trial, grace and read-only", () => {
    const keys = account
      .bannersOf(
        {
          ...base,
          summary: summary({
            savingPaused: true,
            limitedMode: true,
            maintenance: {
              id: 'm',
              title: 'DB',
              startsAt: NOW.toISOString(),
              endsAt: new Date(NOW.getTime() + 3600000).toISOString(),
              underWay: true,
            },
          }),
          state: 'read_only',
          emailBounced: true,
        },
        NOW,
      )
      .map((banner) => banner.key);
    expect(keys).toEqual(['save', 'limited', 'maintenance', 'bounce']);
    expect(account.bannersOf({ ...base, state: 'read_only' }, NOW)[0]).toMatchObject({
      key: 'read-only',
      text: 'রিনিউ না করা পর্যন্ত শুধু দেখা যাবে। শপ অফলাইন।',
      action: { label: 'রিনিউ করুন', to: '/plan' },
    });
  });

  it('turns the trial band to "ends soon" at 3 days, counts grace from the end, and hides the plan link without payments:read', () => {
    const end = (days: number): string =>
      new Date(NOW.getTime() + days * 86400000 - 60000).toISOString();
    expect(account.bannersOf({ ...base, state: 'trial', periodEnd: end(10) }, NOW)[0]?.text).toBe(
      'ট্রায়ালের 10 দিন বাকি। শেষ হওয়ার আগে একটা প্ল্যান নিন, কিছু হারাবে না।',
    );
    expect(account.bannersOf({ ...base, state: 'trial', periodEnd: end(2) }, NOW)[0]?.text).toBe(
      'ট্রায়াল 2 দিনে শেষ।',
    );
    expect(account.bannersOf({ ...base, state: 'grace', periodEnd: end(-2) }, NOW)[0]?.text).toBe(
      'প্ল্যান 2 দিন আগে শেষ হয়েছে। বিক্রি চালু রাখতে রিনিউ করুন।',
    );
    expect(
      account.bannersOf({ ...base, state: 'grace', periodEnd: end(-2), plans: false }, NOW)[0]
        ?.action,
    ).toBeNull();
    // Home draws the trial's and the plan's end in its own card.
    expect(
      account.bannersOf({ ...base, state: 'grace', periodEnd: end(-2), lifecycle: false }, NOW),
    ).toEqual([]);
  });

  it("counts the web's checklist: shop and delivery done, a phone-less owner one more, the later ones never", () => {
    const setup = account.setupOf(
      {
        firstProduct: true,
        ownerPhone: false,
        deliveryCharges: { area: { bn: 'ঢাকা', en: 'Dhaka' }, inside: '70', outside: '130' },
      },
      0,
    );
    expect(setup).toMatchObject({ done: 3, total: 7 });
    expect(setup?.items[1]?.sub).toBe('ঢাকার ভেতরে ৳70 · বাইরে ৳130');
    expect(setup?.later.map((item) => item.key)).toEqual(['courier', 'sms', 'listener', 'api']);
    expect(
      account.setupOf(
        { firstProduct: true, linkShared: true, logo: true, wallet: true, ownerPhone: true },
        0,
      ),
    ).toBeNull();
  });

  it('puts each important notice once, counting "1/2"', () => {
    const brief = (id: string): NoticeSummary['prompts'][number] => ({
      id,
      title: id,
      category: 'rate_change',
      severity: 'important',
      publishedAt: NOW.toISOString(),
    });
    const two = summary({ prompts: [brief('a'), brief('b')] });
    expect(account.promptsLeft(two, new Set())).toMatchObject({ n: 1, t: 2, notice: { id: 'a' } });
    expect(account.promptsLeft(two, new Set(['a']))).toMatchObject({
      n: 2,
      t: 2,
      notice: { id: 'b' },
    });
    expect(account.promptsLeft(two, new Set(['a', 'b']))).toBeNull();
  });
});
