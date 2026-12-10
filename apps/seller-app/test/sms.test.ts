import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const sms = await import('../src/sms/rules');
const notices = await import('../src/notices/rules');
const tax = await import('../src/tax/rules');
type SmsSettings = import('../src/sms/model').SmsSettings;
type SmsEventSetting = import('../src/sms/model').SmsEventSetting;
type SmsLogRow = import('../src/sms/model').SmsLogRow;
type NotificationSwitch = import('../src/notices/model').NotificationSwitch;

const PLACED = 'অর্ডার {order_number} পেয়েছি, মোট ৳{amount}। ধন্যবাদ!';

function event(change: Partial<SmsEventSetting> = {}): SmsEventSetting {
  return {
    event: 'order_placed',
    recipient: 'shopper',
    on: false,
    template: PLACED,
    edited: false,
    defaultTemplate: PLACED,
    variables: ['order_number', 'amount', 'customer_name'],
    sample: '',
    units: 1,
    estimate: { basis: 'per_order', cost: '0.55' },
    ...change,
  };
}

function settings(change: Partial<SmsSettings> = {}): SmsSettings {
  return {
    events: [
      event({ on: true }),
      event({
        event: 'order_shipped',
        template: 'অর্ডার {order_number} পাঠানো হয়েছে: {tracking_link}',
      }),
      event({ event: 'new_order_alert', recipient: 'owner', on: true }),
      event({ event: 'payment_to_verify', recipient: 'owner' }),
    ],
    essentials: [],
    ownerPhone: '01711234567',
    smsName: 'মেঘ ফ্যাশন',
    usesShopName: true,
    shopName: 'মেঘ ফ্যাশন',
    monthlySpendCap: '300',
    spentThisMonth: '84',
    cycleStart: '2026-11-25T00:00:00.000Z',
    cycleEnd: '2026-12-25T00:00:00.000Z',
    unitSize: 67,
    rate: '0.55',
    ...change,
  };
}

const HOST = 'megh-fashion.lytro.app';

describe('the SMS one-part preview (F-14)', () => {
  it('counts parts by characters over the unit size, Bangla or Latin alike', () => {
    expect(sms.partsOf('a'.repeat(67), 67)).toBe(1);
    expect(sms.partsOf('a'.repeat(68), 67)).toBe(2);
    expect(sms.partsOf('ক'.repeat(67), 67)).toBe(1);
    expect(sms.partsOf('ক'.repeat(68), 67)).toBe(2);
    expect(sms.partsOf('a'.repeat(134), 67)).toBe(2);
    expect(sms.partsOf('a'.repeat(135), 67)).toBe(3);
    // An empty SMS is still one part.
    expect(sms.partsOf('', 67)).toBe(1);
  });

  it('puts the SMS name in front of the order-placed SMS, with its sample order', () => {
    const preview = sms.namePreview(settings(), 'মেঘ', HOST);
    expect(preview.text).toBe('মেঘ: অর্ডার 261106-0017 পেয়েছি, মোট ৳1,250। ধন্যবাদ!');
    expect(preview.chars).toBe(Array.from(preview.text).length);
    expect(preview.parts).toBe(1);
    expect(preview.each).toBeCloseTo(0.55);
    expect(preview.line).toBe(`${String(preview.chars)} অক্ষর · 1 পার্ট · প্রতিটি 55 ক্রেডিট`);
  });

  it("uses the shop's name when the box is empty or only spaces", () => {
    expect(sms.namePreview(settings(), '', HOST).text.startsWith('মেঘ ফ্যাশন: ')).toBe(true);
    expect(sms.namePreview(settings(), '   ', HOST).text.startsWith('মেঘ ফ্যাশন: ')).toBe(true);
    expect(sms.nameBody('  ')).toEqual({ smsName: null });
    expect(sms.nameBody(' মেঘ ')).toEqual({ smsName: 'মেঘ' });
  });

  it('goes to two parts, and twice the cost, once the name pushes it past 67 characters', () => {
    const short = sms.namePreview(settings(), 'মেঘ', HOST);
    const room = 67 - short.chars;
    const fits = sms.namePreview(settings(), `মেঘ${'a'.repeat(room)}`, HOST);
    expect(fits.chars).toBe(67);
    expect(fits.parts).toBe(1);
    const over = sms.namePreview(settings(), `মেঘ${'a'.repeat(room + 1)}`, HOST);
    expect(over.chars).toBe(68);
    expect(over.parts).toBe(2);
    expect(over.each).toBeCloseTo(1.1);
    expect(over.line).toContain('2 পার্ট · প্রতিটি 110 ক্রেডিট');
  });

  it("names the tracking link on the shop's own address", () => {
    const text = sms.sampleOf('অর্ডার {order_number} পাঠানো হয়েছে: {tracking_link}', 'মেঘ', HOST);
    expect(text).toBe(`মেঘ: অর্ডার 261106-0017 পাঠানো হয়েছে: https://${HOST}/track/AB3XK9QZ`);
    expect(sms.smsHost('megh-fashion', 'https://lytro.app')).toBe(HOST);
  });
});

describe('the SMS settings (F-12, O-25)', () => {
  it('splits the SMS into the customer and owner groups with the owner line', () => {
    const groups = sms.groupsOf(settings(), true, false);
    expect(groups.shopper.map((each) => each.event)).toEqual(['order_placed', 'order_shipped']);
    expect(groups.owner.map((each) => each.event)).toEqual([
      'new_order_alert',
      'payment_to_verify',
    ]);
    expect(groups.askPhone).toBe(false);
    expect(groups.ownerHint).toBe('মালিকের ফোনে, 01711234567। স্টাফ এগুলো বেলে পান।');
  });

  it("asks an owner with no phone for one, the owner's SMS shown off (O-25)", () => {
    const groups = sms.groupsOf(settings({ ownerPhone: null }), true, false);
    expect(groups.askPhone).toBe(true);
    expect(groups.owner.every((each) => !each.on)).toBe(true);
    expect(groups.ownerHint).toBe(
      'মালিকের ফোনে যায়। আপনার এখনো কোনো ফোন নম্বর নেই, তাই এগুলো বন্ধ আছে।',
    );
  });

  it('never asks staff, or someone who may only read, for the owner’s phone', () => {
    const staff = sms.groupsOf(settings({ ownerPhone: null }), false, false);
    expect(staff.askPhone).toBe(false);
    expect(staff.ownerHint).toBe('মালিকের ফোনে, অ্যাকাউন্টে ফোন থাকলে। স্টাফ এগুলো বেলে পান।');
    expect(staff.owner.find((each) => each.event === 'new_order_alert')?.on).toBe(true);
    expect(sms.groupsOf(settings({ ownerPhone: null }), true, true).askPhone).toBe(false);
  });

  it('writes the monthly limit row in credits, with or without a cap', () => {
    expect(sms.capLine(settings())).toBe('30,000 ক্রেডিট · এই মাসের খরচ 8,400 ক্রেডিট');
    expect(sms.capLine(settings({ monthlySpendCap: null }))).toBe(
      'কোনো মাসিক লিমিট নেই · এই মাসের খরচ 8,400 ক্রেডিট',
    );
  });

  it('takes the cap in whole credits, at least 100, and sends taka', () => {
    expect(sms.capOf('100')).toEqual({ ok: true, taka: 1 });
    expect(sms.capOf('30000')).toEqual({ ok: true, taka: 300 });
    expect(sms.capOf(' 250 ')).toEqual({ ok: true, taka: 2.5 });
    expect(sms.capOf('99')).toEqual({ ok: false });
    expect(sms.capOf('')).toEqual({ ok: false });
    expect(sms.capOf('100.5')).toEqual({ ok: false });
    expect(sms.capOf('-200')).toEqual({ ok: false });
    expect(sms.capTyped('300')).toBe('30000');
    expect(sms.capTyped(null)).toBe('');
  });

  it('warns at 80% of the cap and stops at 100%, in the web’s words', () => {
    expect(sms.bannersOf(settings(), null, false).cap).toBeNull();
    const near = sms.bannersOf(settings({ spentThisMonth: '240' }), null, false).cap;
    expect(near?.tone).toBe('near');
    expect(near?.text).toContain('SMS-এর খরচ লিমিটের 80%: 24,000 ক্রেডিট / 30,000 ক্রেডিট');
    const capped = sms.bannersOf(settings({ spentThisMonth: '300' }), null, false).cap;
    expect(capped?.tone).toBe('capped');
    expect(capped?.text).toContain('এই মাসের 30,000 ক্রেডিট লিমিট শেষ');
    expect(sms.capShare(settings({ spentThisMonth: '450' }))).toBe(100);
    expect(sms.capShare(settings({ monthlySpendCap: null }))).toBe(0);
  });

  it('says when the credits can’t pay for the SMS switched on, and when every customer SMS is off', () => {
    expect(sms.bannersOf(settings(), { amount: '0.50' }, false).short).toBe(
      'ক্রেডিট পর্যাপ্ত নেই, তাই চালু করা SMS যাচ্ছে না। একটা SMS-এ 55 ক্রেডিট লাগে, আছে 50 ক্রেডিট।',
    );
    expect(sms.bannersOf(settings(), { amount: '10' }, false).short).toBeNull();
    const off = settings({ events: settings().events.map((each) => ({ ...each, on: false })) });
    expect(sms.bannersOf(off, { amount: '0' }, false).short).toBeNull();
    expect(sms.bannersOf(off, null, false).allOff).toBe(true);
    expect(sms.bannersOf(off, null, true).allOff).toBe(false);
    expect(sms.bannersOf(settings(), null, false).allOff).toBe(false);
  });

  it('writes an SMS’s estimate per order, a month, or if switched on', () => {
    expect(sms.estimateLine(event())).toBe('প্রতি অর্ডারে 55 ক্রেডিট');
    expect(
      sms.estimateLine(
        event({ on: true, estimate: { basis: 'last_30_days', count: 40, cost: '22' } }),
      ),
    ).toBe('মাসে প্রায় 2,200 ক্রেডিট · গত 30 দিনে 40টি');
    expect(
      sms.estimateLine(event({ estimate: { basis: 'last_30_days', count: 40, cost: '22' } })),
    ).toBe('চালু করলে মাসে প্রায় 2,200 ক্রেডিট');
  });
});

describe('an SMS’s words (the template sheet)', () => {
  it('names each variable in the editor and turns it back before saving', () => {
    const words = sms.toEditor(PLACED);
    expect(words).toBe('অর্ডার [অর্ডার নম্বর] পেয়েছি, মোট ৳[টাকা]। ধন্যবাদ!');
    expect(sms.fromEditor(words)).toBe(PLACED);
    // A bracket naming nothing stays as typed, and so does an unknown brace.
    expect(sms.fromEditor('[কিছু] {x}')).toBe('[কিছু] {x}');
  });

  it('inserts a variable where the cursor is', () => {
    expect(sms.insertAt('ab', { start: 1, end: 1 }, 'amount')).toEqual({
      words: 'a[টাকা]b',
      cursor: 7,
    });
    expect(sms.insertAt('abc', { start: 0, end: 3 }, 'order_number').words).toBe('[অর্ডার নম্বর]');
  });

  it('keeps the order number, and refuses what the SMS can’t fill', () => {
    const setting = event();
    expect(sms.templateProblem(PLACED, setting)).toBeNull();
    expect(sms.templateProblem('ধন্যবাদ!', setting)).toBe(
      'অর্ডার নম্বর রাখতে হবে, যাতে প্রতিটি SMS-এ অর্ডারটা বোঝা যায়।',
    );
    expect(sms.templateProblem('{order_number} {tracking_link}', setting)).toBe(
      'এই SMS-এ "ট্র্যাকিং লিংক" বসানো যায় না।',
    );
    expect(sms.templateProblem('{order_number} {coupon}', setting)).toBe(
      'এই SMS-এ "coupon" বসানো যায় না।',
    );
  });
});

describe('the SMS log (F-13) and report', () => {
  const row = (change: Partial<SmsLogRow>): SmsLogRow => ({
    id: 1,
    kind: 'order_placed',
    toPhone: '+8801711234567',
    units: 1,
    cost: '0.55',
    status: 'sent',
    blockedReason: null,
    orderId: null,
    orderNumber: null,
    body: 'মেঘ ফ্যাশন: অর্ডার পেয়েছি',
    createdAt: '2026-12-03T04:41:00.000Z',
    ...change,
  });

  it('says what became of each SMS and what it cost', () => {
    expect(sms.logLine(row({}))).toEqual({
      tone: 'ok',
      state: 'গেছে',
      after: '1 পার্ট · 55 ক্রেডিট',
      text: 'মেঘ ফ্যাশন: অর্ডার পেয়েছি',
    });
    expect(sms.logLine(row({ cost: '0' })).after).toBe('1 পার্ট · ফ্রি SMS');
    expect(sms.logLine(row({ status: 'failed', cost: '0' }))).toMatchObject({
      tone: 'bad',
      state: 'ফেইলড',
      after: 'SMS সার্ভিস নেয়নি; টাকা কাটা হয়নি।',
    });
    expect(sms.logLine(row({ status: 'blocked', blockedReason: 'spend_cap' }))).toMatchObject({
      tone: 'warn',
      state: 'ব্লকড',
      after: 'মাসিক লিমিটে পৌঁছেছে',
    });
    expect(sms.logLine(row({ kind: 'signin_code', body: null })).text).toBe(
      'লগইন কোড · কোড দেখানো হয় না',
    );
  });

  it('writes phones with their digits together', () => {
    expect(sms.phoneShown('+8801711234567')).toBe('01711234567');
    expect(sms.phoneShown('8801711234567')).toBe('01711234567');
    expect(sms.phoneShown('01711234567')).toBe('01711234567');
    expect(sms.phoneShown('017-1123 4567')).toBe('01711234567');
  });

  it('pages the log while pages come full', () => {
    const page = Array.from({ length: 30 }, (_, index) => row({ id: 100 - index }));
    expect(sms.nextBefore(page, 30)).toBe(71);
    expect(sms.nextBefore(page.slice(0, 12), 30)).toBeNull();
  });

  it('adds the report up by kind and by day', () => {
    const report = {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-03',
      days: [
        {
          day: '2026-12-01',
          kind: 'order_placed' as const,
          sent: 3,
          failed: 1,
          blocked: 0,
          units: 3,
          cost: '1.65',
        },
        {
          day: '2026-12-03',
          kind: 'order_placed' as const,
          sent: 1,
          failed: 0,
          blocked: 1,
          units: 1,
          cost: '0.55',
        },
        {
          day: '2026-12-03',
          kind: 'signin_code' as const,
          sent: 2,
          failed: 0,
          blocked: 0,
          units: 2,
          cost: '0',
        },
      ],
    };
    const totals = sms.reportTotals(report.days);
    expect(totals.kinds.map((each) => [each.name, each.sent, each.units])).toEqual([
      ['অর্ডার পেয়েছি', 4, 4],
      ['লগইন কোড', 2, 2],
    ]);
    expect(totals.all).toMatchObject({ sent: 6, failed: 1, blocked: 1, units: 6 });
    expect(totals.all.cost).toBeCloseTo(2.2);
    const days = sms.reportDays(report);
    expect(days.map((each) => each.day)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(days[0]?.share).toBe(1);
    expect(days[1]?.share).toBe(0);
    expect(days[2]?.share).toBeCloseTo(1 / 3);
  });

  it('takes at most 92 days at a time', () => {
    expect(sms.rangeFits('2026-09-03', '2026-12-03')).toBe(true);
    expect(sms.rangeFits('2026-09-02', '2026-12-03')).toBe(false);
    expect(sms.rangeFits('2026-12-04', '2026-12-03')).toBe(false);
    expect(sms.rangeFits(null, '2026-12-03')).toBe(false);
  });
});

describe('which notices come where (F-15)', () => {
  const kinds: NotificationSwitch[] = [
    { kind: 'low_stock', group: 'stock', on: false, locked: false },
    { kind: 'order_placed', group: 'orders', on: true, locked: false },
    { kind: 'payment_to_verify', group: 'payments', on: true, locked: true },
    { kind: 'parcel_moved', group: 'couriers', on: true, locked: false },
  ];

  it('groups the kinds in the web’s order and leaves out an empty group', () => {
    const groups = notices.prefGroups(kinds);
    expect(groups.map((each) => each.title)).toEqual(['অর্ডার', 'পেমেন্ট', 'কুরিয়ার', 'স্টক']);
    expect(groups[0]?.rows[0]).toEqual({
      kind: 'order_placed',
      name: 'নতুন অর্ডার',
      line: 'স্টোরফ্রন্ট, ল্যান্ডিং পেজ বা API থেকে',
      on: true,
      locked: false,
    });
    expect(groups[1]?.rows[0]?.locked).toBe(true);
  });

  it('sends the whole list switched off, never a locked kind', () => {
    expect(notices.offAfter(kinds, 'order_placed', false).sort()).toEqual([
      'low_stock',
      'order_placed',
    ]);
    expect(notices.offAfter(kinds, 'low_stock', true)).toEqual([]);
    expect(notices.offAfter(kinds, 'payment_to_verify', false)).toEqual(['low_stock']);
    expect(notices.flipped(kinds, 'payment_to_verify', false)[2]?.on).toBe(true);
    expect(notices.flipped(kinds, 'parcel_moved', false)[3]?.on).toBe(false);
  });

  it('says how the order tone stands on this phone, and where the mail goes', () => {
    expect(notices.soundLine(true)).toBe('নতুন অর্ডার: লিট্রোর অর্ডার টোন · চালু');
    expect(notices.soundLine(false)).toBe('নতুন অর্ডার: লিট্রোর অর্ডার টোন · বন্ধ');
    expect(
      notices.mailLine('rumana.megh@gmail.com').startsWith('rumana.megh@gmail.com-এ যায়'),
    ).toBe(true);
    expect(notices.mailLine(null).endsWith('অ্যাকাউন্টে একটা ইমেইল দিন।')).toBe(true);
    expect(notices.languageLine('en')).toContain('ইংরেজি');
    expect(notices.channelLook('new_order_v1').main).toBe(true);
    expect(notices.channelLine('payment_v1')).toBe('নরম টোন · একবার কাঁপবে');
  });
});

describe('tax (F-17)', () => {
  const taxes = {
    classes: [
      { id: 't1', name: 'স্ট্যান্ডার্ড VAT', rate: '5.00' },
      { id: 't2', name: 'ছাড়প্রাপ্ত', rate: '0.00' },
    ],
    defaultId: 't1',
  };

  it('takes a rate from 0 to 100 with up to two decimals', () => {
    expect(tax.rateOf('15')).toBe(15);
    expect(tax.rateOf(' 7.5 ')).toBe(7.5);
    expect(tax.rateOf('0')).toBe(0);
    expect(tax.rateOf('100')).toBe(100);
    expect(tax.rateOf('100.01')).toBeNull();
    expect(tax.rateOf('5.555')).toBeNull();
    expect(tax.rateOf('-5')).toBeNull();
    expect(tax.rateOf('')).toBeNull();
    expect(tax.rateProblem('')).toBeNull();
    expect(tax.rateProblem('abc')).toBe('0 থেকে 100, দুই দশমিক পর্যন্ত');
    expect(tax.newClassReady('VAT', '15')).toBe(true);
    expect(tax.newClassReady('  ', '15')).toBe(false);
    expect(tax.newClassReady('VAT', '150')).toBe(false);
  });

  it('lists the classes with their rate and the default marked', () => {
    expect(tax.classRows(taxes).map((row) => [row.name, row.sub, row.isDefault])).toEqual([
      ['স্ট্যান্ডার্ড VAT', '5%', true],
      ['ছাড়প্রাপ্ত', '0%', false],
    ]);
    expect(tax.defaultName(taxes)).toBe('স্ট্যান্ডার্ড VAT');
    expect(tax.defaultName({ ...taxes, defaultId: null })).toBe('ট্যাক্স নেই');
  });

  it('sends only what changed, and finds a new class by its name', () => {
    const each = taxes.classes[0] ?? { id: '', name: '', rate: '0' };
    expect(tax.changeOf(each, 'স্ট্যান্ডার্ড VAT', '5')).toBeNull();
    expect(tax.changeOf(each, 'VAT', '5')).toEqual({ name: 'VAT' });
    expect(tax.changeOf(each, 'স্ট্যান্ডার্ড VAT', '7.5')).toEqual({ rate: 7.5 });
    expect(tax.changeOf(each, '', '7.5')).toBeNull();
    expect(tax.madeClass(taxes, ' স্ট্যান্ডার্ড vat ')?.id).toBe('t1');
    expect(tax.madeClass(taxes, 'other')).toBeNull();
  });
});
