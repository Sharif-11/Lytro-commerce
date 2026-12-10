import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const payments = await import('../src/payments/rules');
const sales = await import('../src/sales/rules');
const purchasing = await import('../src/purchasing/rules');
const notices = await import('../src/notices/rules');
const { ACTIVITY_GROUPS } = await import('../src/notices/groups');
// The whole validators package takes about a second to load: loaded here, while the file is collected, not inside a
// test, where a busy machine (every package's tests at once) pushed it past the 5-second test timeout once.
const validators = (await import('@lytronix/validators')) as unknown as {
  ACTIVITY_GROUPS: Record<string, readonly string[]>;
};
const { routeOf } = await import('../src/hub/links');
type ShopPayment = import('../src/payments/model').ShopPayment;
type Purchase = import('../src/purchasing/model').Purchase;

const NOW = new Date('2026-12-03T04:42:00.000Z'); // 10:42 in Dhaka

function payment(over: Partial<ShopPayment> = {}): ShopPayment {
  return {
    id: 'p1',
    kind: 'session',
    status: 'to_verify',
    order: { id: 'o1', orderNumber: '261203-0003', customerName: null },
    method: 'bkash',
    amount: '500.00',
    senderNumber: '01712345678',
    transactionId: '9F7KQ2LM1A',
    at: '2026-12-03T04:31:00.000Z',
    source: 'checkout',
    verificationLevel: null,
    decidedBy: null,
    decidedAt: null,
    rejectReason: null,
    note: null,
    test: false,
    reviewReason: null,
    receipt: null,
    ...over,
  };
}

describe("shoppers' payments (C-28…C-79)", () => {
  it('maps each tab to its list status, and shows the receipts only to whoever may verify', () => {
    expect(payments.statusOfTab('verify')).toBe('to_verify');
    expect(payments.statusOfTab('voided')).toBe('voided');
    expect(payments.statusOfTab('receipts')).toBeNull();
    expect(payments.tabsFor(false)).not.toContain('receipts');
    expect(payments.tabsFor(true)).toContain('receipts');
    expect(payments.tabOf('receipts', false)).toBe('verify');
    expect(payments.tabOf('rejected', false)).toBe('rejected');
    expect(payments.tabOf('nonsense', true)).toBe('verify');
    expect(payments.filters('receipts')).toBe(false);
    expect(payments.filters('verified')).toBe(true);
  });

  it("sends only the filter's set parts, and knows when one is on", () => {
    expect(
      payments.filterParams({ status: 'verified', method: 'nagad', q: '0171' }).toString(),
    ).toBe('status=verified&method=nagad&q=0171');
    expect(payments.filterParams({ dateFrom: '2026-12-01', dateTo: '2026-12-03' }).toString()).toBe(
      'dateFrom=2026-12-01&dateTo=2026-12-03',
    );
    expect(payments.filtered({})).toBe(false);
    expect(payments.filtered({ q: 'x' })).toBe(false);
    expect(payments.filtered({ method: 'bkash' })).toBe(true);
  });

  it('words each state, a test payment first', () => {
    expect(payments.statusOf(payment())).toEqual({ word: 'ভেরিফাই বাকি', tone: 'p' });
    expect(payments.statusOf(payment({ status: 'verified' }))).toEqual({
      word: 'ভেরিফাইড',
      tone: 'd',
    });
    expect(payments.statusOf(payment({ status: 'verified', test: true })).word).toBe('টেস্ট');
    expect(payments.receiptStatusOf('unmatched').word).toBe('অর্ডার মেলেনি');
    expect(payments.receiptStatusOf('matched').tone).toBe('d');
  });

  it('says why a payment waits, and nothing for a bKash one with no phone', () => {
    const sms = { amount: '300.00', senderNumber: '01819876543', receivedAt: NOW.toISOString() };
    expect(
      payments.reviewLineOf(payment({ reviewReason: 'amount', receipt: sms }), true)?.text,
    ).toBe('টাকার অমিল: চাওয়া হয়েছিল ৳500, SMS-এ ৳300');
    expect(
      payments.reviewLineOf(payment({ reviewReason: 'by_hand', receipt: sms }), false)?.tone,
    ).toBe('calm');
    expect(payments.reviewLineOf(payment(), true)?.text).toBe(
      'এই TrxID-এর কোনো SMS এখনো আসেনি। আপনার ওয়ালেটে দেখে নিন।',
    );
    expect(payments.reviewLineOf(payment(), false)).toBeNull();
    expect(payments.reviewLineOf(payment({ method: 'nagad' }), true)).toBeNull();
  });

  // The polish: GET /payments names the order's customer, as C-28b's card draws it.
  it("names the order's customer on a card, or the order alone when it names none", () => {
    expect(
      payments.whoOf(
        payment({ order: { id: 'o1', orderNumber: '261203-0003', customerName: 'মারিয়া আহমেদ' } }),
      ),
    ).toBe('মারিয়া আহমেদ · অর্ডার #261203-0003');
    expect(payments.whoOf(payment())).toBe('অর্ডার #261203-0003');
  });

  it('approves what arrived: the SMS amount first, what stays due, never nothing', () => {
    expect(payments.arrivedAtFirst(payment())).toBe('500');
    const sms = { amount: '450.00', senderNumber: null, receivedAt: NOW.toISOString() };
    expect(payments.arrivedAtFirst(payment({ receipt: sms }))).toBe('450');
    expect(payments.approveFigures(payment({ receipt: sms }), '450')).toEqual({
      amount: 450,
      leftDue: 50,
      differs: true,
    });
    expect(payments.approveFigures(payment(), '0').amount).toBeNull();
    expect(payments.approveFigures(payment(), '12.345').amount).toBeNull();
  });

  it('needs a note for অন্য কারণ only', () => {
    expect(payments.rejectReady('no_payment_found', '')).toBe(true);
    expect(payments.rejectReady('other', '  ')).toBe(false);
    expect(payments.rejectReady('other', '৳300 এসেছে')).toBe(true);
  });

  it("reads the listener phones as the web does: any online, else the newest one's last sight", () => {
    const phone = (online: boolean, lastSeenAt: string) => ({
      id: lastSeenAt,
      name: 'Redmi',
      model: null,
      pairedAt: '2026-11-01T00:00:00.000Z',
      lastSeenAt,
      online,
      status: 'active' as const,
    });
    expect(payments.phoneHealth({ devices: [], active: 0, limit: 1 }, NOW)).toEqual({
      kind: 'none',
    });
    expect(
      payments.phoneHealth(
        { devices: [phone(true, '2026-12-03T04:38:00.000Z')], active: 1, limit: 1 },
        NOW,
      ),
    ).toEqual({ kind: 'online', minutes: 4 });
    const off = payments.phoneHealth(
      { devices: [phone(false, '2026-12-03T01:42:00.000Z')], active: 1, limit: 1 },
      NOW,
    );
    expect(off).toEqual({ kind: 'offline', since: '2026-12-03T01:42:00.000Z' });
    expect(payments.spanWords('2026-12-03T01:42:00.000Z', NOW)).toBe('3 ঘণ্টা');
    expect(payments.spanWords('2026-11-30T04:42:00.000Z', NOW)).toBe('3 দিন');
  });

  it('groups the rows by Dhaka day, today and yesterday by name', () => {
    const rows = [
      '2026-12-03T04:31:00.000Z',
      '2026-12-02T20:00:00.000Z',
      '2026-12-02T09:00:00.000Z',
    ];
    const groups = payments.groupByDay(rows, (row) => row);
    expect(groups.map((group) => group.rows.length)).toEqual([2, 1]);
    expect(payments.dayHeading(rows[0] ?? '', NOW)).toBe('আজ');
    expect(payments.dayHeading('2026-12-02T09:00:00.000Z', NOW)).toBe('গতকাল');
    expect(payments.dayHeading('2026-11-28T09:00:00.000Z', NOW)).toBe('28 নভেম্বর');
  });
});

describe('sales (E-01…E-03)', () => {
  it('opens each period on its own days and split', () => {
    const today = '2026-12-03';
    expect(sales.periodOf('thisMonth', today)).toEqual({
      key: 'thisMonth',
      from: '2026-12-01',
      to: today,
    });
    expect(sales.periodOf('lastMonth', today)).toEqual({
      key: 'lastMonth',
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(sales.periodOf('last3', today).from).toBe('2026-10-01');
    expect(sales.periodOf('thisYear', today).from).toBe('2026-01-01');
    expect(sales.bucketFor(sales.periodOf('thisMonth', today))).toBe('week');
    expect(sales.bucketFor({ key: 'custom', from: '2025-01-01', to: today })).toBe('month');
    expect(sales.bucketFor({ key: 'custom', from: '2022-01-01', to: today })).toBe('quarter');
    expect(sales.trendPeriod(today).from).toBe('2026-01-01');
  });

  it('allows picked dates up to 5 years and in order', () => {
    expect(sales.datesProblem('2026-12-03', '2026-12-01')).toBe('order');
    expect(sales.datesProblem('2021-12-04', '2026-12-03')).toBeNull();
    expect(sales.datesProblem('2021-01-01', '2026-12-03')).toBe('long');
    expect(sales.daysIn('2026-12-01', '2026-12-03')).toBe(3);
    expect(sales.longestPeriod('2026-12-03').from).toBe('2021-11-30');
  });

  it('counts only delivered orders, as the server sums them', () => {
    expect(sales.sold({ orders: 0 })).toBe(false);
    expect(sales.sold({ orders: 3 })).toBe(true);
    expect(sales.periodLine({ key: 'thisMonth', from: '2026-12-01', to: '2026-12-03' })).toBe(
      'এই মাস · শুধু ডেলিভারড অর্ডার, অর্ডার আসার দিন ধরে',
    );
  });

  it('names and sizes the bars as drawn', () => {
    expect(sales.barName('month', { from: '2026-07-01', to: '2026-07-31' })).toBe('Jul');
    expect(sales.barName('week', { from: '2026-12-01', to: '2026-12-07' })).toBe('1–7');
    expect(sales.barName('quarter', { from: '2026-10-01', to: '2026-12-31' })).toBe('Oct–Dec');
    expect(sales.barValue('124500')).toBe('124.5k');
    expect(sales.barValue('820')).toBe('820');
    expect(
      sales.barHeights([{ revenue: '62000' }, { revenue: '124500' }, { revenue: '0' }]),
    ).toEqual([44, 88, 4]);
  });
});

function purchase(over: Partial<Purchase> = {}): Purchase {
  const item = (id: string, ordered: string, received: string, cost: string | null) => ({
    id,
    productId: `p${id}`,
    variantId: `v${id}`,
    productName: id,
    optionIds: [],
    stockUnit: 'piece',
    batchTracked: id === 'batch',
    serialTracked: id === 'serial',
    quantityOrdered: ordered,
    quantityReceived: received,
    outstanding: String(Number(ordered) - Number(received)),
    unitCost: cost,
  });
  return {
    id: 'pu1',
    number: 12,
    status: 'ordered',
    supplier: { id: 's1', name: 'রহমান টেক্সটাইল' },
    expectedOn: null,
    notes: null,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    orderedAt: NOW.toISOString(),
    closeReason: null,
    items: [item('a', '20', '0', '720'), item('b', '10', '0', null), item('batch', '5', '2', '90')],
    products: [],
    receipts: [],
    ...over,
  };
}

describe('purchasing (E-17…E-22)', () => {
  it("asks each chip's statuses and words each state", () => {
    expect(purchasing.PURCHASE_STATUSES.open).toBe('ordered,partially_received');
    expect(purchasing.PURCHASE_STATUSES.all).toBeNull();
    expect(purchasing.purchaseStatus('partially_received')).toEqual({
      word: 'আংশিক এসেছে',
      tone: 'p',
    });
    expect(purchasing.purchaseNumber(7)).toBe('PO-0007');
    expect(purchasing.purchaseNumber(null)).toBeNull();
  });

  it('starts a delivery with everything outstanding, and keeps the rest open when part comes', () => {
    const order = purchase();
    const arrivals = purchasing.arrivalsOf(order);
    expect(arrivals.map((each) => each.accepted)).toEqual([20, 10, 3]);
    expect(purchasing.leftAfter(order, arrivals)).toBe(0);
    const part = arrivals.map((each) => (each.itemId === 'b' ? { ...each, accepted: 6 } : each));
    expect(purchasing.takenNow(part)).toBe(29);
    expect(purchasing.leftAfter(order, part)).toBe(4);
    expect(purchasing.arrivalsReady(order, part, '2026-12-03')).toBe(true);
  });

  it('refuses more than is outstanding, nothing at all, or an expiry already past', () => {
    const order = purchase();
    const arrivals = purchasing.arrivalsOf(order);
    const tooMany = arrivals.map((each) =>
      each.itemId === 'a' ? { ...each, accepted: 21 } : each,
    );
    expect(purchasing.arrivalsReady(order, tooMany, '2026-12-03')).toBe(false);
    const none = arrivals.map((each) => ({ ...each, accepted: 0 }));
    expect(purchasing.arrivalsReady(order, none, '2026-12-03')).toBe(false);
    const past = arrivals.map((each) =>
      each.itemId === 'batch' ? { ...each, expiresOn: '2026-12-01' } : each,
    );
    expect(purchasing.arrivalsReady(order, past, '2026-12-03')).toBe(false);
  });

  it('sends only what arrives, with its cost, a batch and IMEIs where kept', () => {
    const order = purchase();
    const arrivals = purchasing
      .arrivalsOf(order)
      .map((each) =>
        each.itemId === 'b'
          ? { ...each, accepted: 0 }
          : each.itemId === 'batch'
            ? { ...each, code: ' AV-2610 ', expiresOn: '2027-01-31' }
            : each,
      );
    expect(purchasing.receiveBody(order, arrivals)).toEqual({
      items: [
        { itemId: 'a', accepted: 20, unitCost: 720 },
        {
          itemId: 'batch',
          accepted: 3,
          unitCost: 90,
          batch: { batchCode: 'AV-2610', expiresOn: '2027-01-31' },
        },
      ],
    });
    expect(purchasing.serialsOf('35 123\n35 123\n 99 ')).toEqual(['35', '123', '99']);
  });

  // The polish (the web's receive sheet): units sent back, with why; they stay outstanding.
  it('sends rejected units with their reason, taken giving way so the two never pass what is outstanding', () => {
    const order = purchase();
    const start = purchasing.arrivalsOf(order);
    expect(start.every((each) => each.rejected === 0 && each.reason === '')).toBe(true);
    const a = start.find((each) => each.itemId === 'a');
    if (!a) throw new Error('no item a');
    const sentBack = purchasing.withRejected(a, 20, 2);
    expect(sentBack).toMatchObject({ accepted: 18, rejected: 2 });
    expect(purchasing.withRejected(a, 20, 25)).toMatchObject({ accepted: 0, rejected: 20 });
    const arrivals = start.map((each) => (each.itemId === 'a' ? sentBack : each));
    // A reason is needed for what goes back.
    expect(purchasing.reasonNeeded(sentBack)).toBe(true);
    expect(purchasing.arrivalsReady(order, arrivals, '2026-12-03')).toBe(false);
    const why = arrivals.map((each) =>
      each.itemId === 'a' ? { ...each, reason: '  সেলাই ছেঁড়া ' } : each,
    );
    expect(purchasing.arrivalsReady(order, why, '2026-12-03')).toBe(true);
    expect(purchasing.receiveBody(order, why).items[0]).toEqual({
      itemId: 'a',
      accepted: 18,
      rejected: 2,
      rejectReason: 'সেলাই ছেঁড়া',
      unitCost: 720,
    });
    // Rejected stays outstanding: the delivery leaves it open.
    expect(purchasing.leftAfter(order, why)).toBe(2);
    expect(purchasing.takenNow(why)).toBe(31);
    expect(purchasing.rejectedNow(why)).toBe(2);
  });

  it('records a delivery of nothing but rejects, with no batch for what never came', () => {
    const order = purchase();
    const arrivals = purchasing
      .arrivalsOf(order)
      .map((each) =>
        each.itemId === 'batch'
          ? { ...each, accepted: 0, rejected: 3, reason: 'মেয়াদ শেষ', code: 'AV-1' }
          : { ...each, accepted: 0 },
      );
    expect(purchasing.takenNow(arrivals)).toBe(0);
    expect(purchasing.arrivalsReady(order, arrivals, '2026-12-03')).toBe(true);
    expect(purchasing.receiveBody(order, arrivals)).toEqual({
      items: [
        { itemId: 'batch', accepted: 0, rejected: 3, rejectReason: 'মেয়াদ শেষ', unitCost: 90 },
      ],
    });
    // Taken and sent back together past what is outstanding, or a reason past its limit, is refused.
    const over = arrivals.map((each) =>
      each.itemId === 'batch' ? { ...each, accepted: 1, rejected: 3 } : each,
    );
    expect(purchasing.arrivalsReady(order, over, '2026-12-03')).toBe(false);
    const long = arrivals.map((each) =>
      each.itemId === 'batch' ? { ...each, reason: 'ক'.repeat(201) } : each,
    );
    expect(purchasing.arrivalsReady(order, long, '2026-12-03')).toBe(false);
  });

  it('totals a draft at its known costs and sends its lines', () => {
    const items = [
      { variantId: 'v1', productId: 'p1', name: 'কুর্তি', quantity: 20, cost: '720' },
      { variantId: 'v2', productId: 'p2', name: 'শাড়ি', quantity: 10, cost: '' },
    ];
    expect(purchasing.draftTotal(items)).toBe(14400);
    expect(purchasing.draftLines(items)).toEqual([
      { variantId: 'v1', quantity: 20, unitCost: 720 },
      { variantId: 'v2', quantity: 10, unitCost: null },
    ]);
    expect(purchasing.draftReady('', items)).toBe(false);
    expect(purchasing.draftReady('রহমান', items)).toBe(true);
    expect(purchasing.daysUntil('2026-12-09', '2026-12-03')).toBe(6);
  });
});

describe("Lytro's notices and the activity (E-14…E-16)", () => {
  it("reads a notice's few marks into blocks, links only https", () => {
    const blocks = notices.noticeBlocks(
      'প্রতি পার্ট **৳0.55** থেকে\nএকটা [লিংক](https://lytro.app) আর [খারাপ](http://x.y)\n\n- এক\n- দুই',
    );
    expect(blocks).toEqual([
      {
        kind: 'p',
        lines: [
          [{ text: 'প্রতি পার্ট ' }, { text: '৳0.55', bold: true }, { text: ' থেকে' }],
          [
            { text: 'একটা ' },
            { text: 'লিংক', link: 'https://lytro.app' },
            { text: ' আর ' },
            { text: 'খারাপ' },
          ],
        ],
      },
      { kind: 'ul', items: [[{ text: 'এক' }], [{ text: 'দুই' }]] },
    ]);
  });

  it("asks the server for a chip's own actions, the same groups as the validators'", () => {
    expect(ACTIVITY_GROUPS).toEqual(validators.ACTIVITY_GROUPS);
    expect(notices.activityFilter('failed')).toEqual({ result: 'failure' });
    expect(notices.activityFilter('all')).toEqual({});
    expect(notices.activityFilter('money').actions).toContain('plan_renewed');
  });

  it("writes an entry's sentence with who did it and its amount", () => {
    const entry = (actorName: string | null, action: string, summary: unknown) => ({
      id: 'e',
      actorType: actorName ? 'user' : 'system',
      actorId: null,
      actorName,
      action,
      targetType: null,
      targetId: null,
      result: 'success',
      summary,
      createdAt: NOW.toISOString(),
    });
    expect(notices.sentenceOf(entry('রুমানা', 'product_created', {}))).toBe(
      'রুমানা প্রোডাক্ট যোগ করেছেন',
    );
    expect(notices.sentenceOf(entry(null, 'plan_renewed', { amount: '649' }))).toBe(
      '৳649-এ প্ল্যান রিনিউ হয়েছে',
    );
    expect(notices.detailOf({ summary: { from: 4, to: 6 } })).toBe('4 → 6');
    expect(notices.whenWords('2026-12-03T04:40:00.000Z', NOW)).toBe('আজ 10:40');
    expect(notices.whenWords('2026-12-01T04:40:00.000Z', NOW)).toBe('2 দিন আগে');
  });
});

describe("PR D's links", () => {
  it('opens the payments, sales, notices, activity and purchasing natively', () => {
    const id = '0f4c2a8e-1b7d-4c3a-9e2f-5a6b7c8d9e0f';
    expect(routeOf('megh', '/megh/payments?tab=receipts')).toEqual({
      screen: 'Payments',
      tab: 'receipts',
    });
    expect(routeOf('megh', '/sales')).toEqual({ screen: 'Sales' });
    expect(routeOf('megh', `/megh/sales/${id}`)).toEqual({ screen: 'ProductSales', id });
    expect(routeOf('megh', `/notices/${id}`)).toEqual({ screen: 'Notice', id });
    expect(routeOf('megh', '/megh/activity')).toEqual({ screen: 'Activity' });
    expect(routeOf('megh', '/megh/purchases')).toEqual({ screen: 'Purchases' });
    expect(routeOf('megh', '/megh/purchases/suppliers')).toEqual({ screen: 'Suppliers' });
    expect(routeOf('megh', `/megh/purchases/${id}`)).toEqual({ screen: 'Purchase', id });
    expect(routeOf('megh', '/megh/stock/value')).toEqual({ screen: 'StockValue' });
    expect(routeOf('megh', '/megh/stock/expiring')).toEqual({ screen: 'Expiring' });
  });
});
