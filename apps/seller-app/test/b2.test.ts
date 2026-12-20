import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const { listQuery, NO_FILTER } = await import('../src/hub/hub-api');
const rules = await import('../src/hub/rules');
type Order = import('../src/hub/model').Order;
type OrderItem = import('../src/hub/model').OrderItem;
type OrderPayment = import('../src/hub/model').OrderPayment;
type OrderSerialItem = import('../src/hub/model').OrderSerialItem;

const NOW = new Date('2026-12-08T04:30:00.000Z');
const OWNER = { isOwner: true, permissions: [] };
const STAFF = { isOwner: false, permissions: ['orders:manage'] };

function item(change: Partial<OrderItem> = {}): OrderItem {
  return {
    id: 'l1',
    short: '0.000',
    productId: 'p1',
    variantId: 'v1',
    productName: 'পোলো শার্ট',
    attributes: [{ name: 'রং', value: 'লাল', variantDefining: true }],
    thumbnail: null,
    unitPrice: '650',
    quantity: '1.000',
    itemDiscount: '0',
    itemTotal: '650',
    captured: [],
    modifiers: [],
    components: [],
    returnedQuantity: '0.000',
    ...change,
  };
}

function order(change: Partial<Order> = {}): Order {
  return {
    id: 'o1',
    orderNumber: '261208-0007',
    trackingId: 't',
    source: 'storefront',
    access: 'open',
    district: null,
    status: 'confirmed',
    fulfillmentStatus: 'unfulfilled',
    holdUntil: null,
    confirmedAt: null,
    fulfilmentType: 'delivery',
    customerOrders: null,
    customerErased: false,
    customerName: 'রুমানা আক্তার',
    customerPhone: '01711234567',
    location: null,
    deliveryAddress: 'বাসা ১২',
    deliveryZone: null,
    cancelReason: null,
    subtotal: '1900',
    deliveryCharge: '70',
    discount: '0',
    grandTotal: '1970',
    advanceDue: '0',
    codAmount: '1970',
    due: '1970',
    courierName: null,
    trackingCode: null,
    trackingLink: null,
    shippedAt: null,
    notes: null,
    createdAt: NOW.toISOString(),
    items: [item()],
    short: '0',
    calls: [],
    payments: [],
    parcel: null,
    ...change,
  };
}

function payment(change: Partial<OrderPayment> = {}): OrderPayment {
  return {
    id: 'pay1',
    method: 'bkash',
    amount: '500.00',
    senderNumber: '01711234567',
    transactionId: 'BK7Q2LM1A9',
    verifiedBy: { name: 'Sadia' },
    verifiedAt: NOW.toISOString(),
    voided: null,
    refunded: null,
    verificationLevel: 'manual',
    ...change,
  };
}

const parcel = (change: Partial<NonNullable<Order['parcel']>> = {}): Order['parcel'] => ({
  courierKey: 'steadfast',
  state: 'booked',
  consignmentId: 'SF-81427316',
  trackingCode: null,
  courierStatus: null,
  cod: '1970',
  deliveryCharge: '70',
  refusal: null,
  settled: true,
  settleProblem: null,
  createdAt: NOW.toISOString(),
  reading: null,
  lastNewsAt: null,
  news: [],
  ...change,
});

describe("B2's order choices (the web's choicesOf)", () => {
  it('records a payment and sends a link while something is due, with the right permission', () => {
    expect(rules.choicesOf(order(), OWNER)).toMatchObject({
      recordPayment: true,
      paymentLink: true,
    });
    expect(rules.choicesOf(order({ due: '0' }), OWNER)).toMatchObject({
      recordPayment: false,
      paymentLink: false,
    });
    // Staff with orders only: the link, not a payment by hand (payments:manage).
    expect(rules.choicesOf(order(), STAFF)).toMatchObject({
      recordPayment: false,
      paymentLink: true,
    });
    // At the counter they're standing there: no link.
    expect(rules.choicesOf(order({ fulfilmentType: 'takeaway' }), OWNER)).toMatchObject({
      paymentLink: false,
      handOver: true,
    });
  });

  it('deletes only an open order with no live payment', () => {
    expect(rules.choicesOf(order(), OWNER).delete).toBe(true);
    expect(rules.choicesOf(order({ payments: [payment()] }), OWNER).delete).toBe(false);
    expect(
      rules.choicesOf(order({ payments: [payment({ voided: { at: '', reason: 'x' } })] }), OWNER)
        .delete,
    ).toBe(true);
    expect(rules.choicesOf(order(), STAFF).delete).toBe(false);
  });

  it('delivers a shipped order and takes returns once delivered or coming back', () => {
    expect(
      rules.choicesOf(order({ status: 'shipped', fulfillmentStatus: 'shipped' }), OWNER),
    ).toMatchObject({ deliver: true, returnItems: false });
    const coming = order({
      status: 'shipped',
      fulfillmentStatus: 'shipped',
      parcel: parcel({ reading: 'returning' }),
    });
    expect(rules.choicesOf(coming, OWNER)).toMatchObject({ returnItems: true, coming: true });
    expect(
      rules.choicesOf(order({ status: 'delivered', fulfillmentStatus: 'delivered' }), OWNER)
        .returnItems,
    ).toBe(true);
    const allBack = order({
      status: 'delivered',
      fulfillmentStatus: 'delivered',
      items: [item({ returnedQuantity: '1.000' })],
    });
    expect(rules.choicesOf(allBack, OWNER).returnItems).toBe(false);
  });

  it('cancels a settled booking, settles a lost one and retries a stuck one (C-46…C-50)', () => {
    const booked = order({ fulfillmentStatus: 'processing', parcel: parcel() });
    expect(rules.choicesOf(booked, OWNER)).toMatchObject({
      booked: true,
      cancelBooking: true,
      hold: false,
      edit: true,
      editsBooked: true,
    });
    expect(rules.choicesOf(order({ parcel: parcel({ state: 'unknown' }) }), OWNER)).toMatchObject({
      settle: true,
      book: false,
    });
    const stuck = order({
      fulfillmentStatus: 'processing',
      parcel: parcel({ settled: false, settleProblem: 'Serial 1 gone' }),
    });
    expect(rules.choicesOf(stuck, OWNER)).toMatchObject({ retry: true, cancelBooking: false });
  });
});

describe('payments (C-61…C-65)', () => {
  it('voids only a manual, live payment that is not cash on delivery; refunds any live one', () => {
    expect(rules.voidable(payment(), OWNER)).toBe(true);
    expect(rules.voidable(payment({ verificationLevel: 'listener' }), OWNER)).toBe(false);
    expect(rules.voidable(payment({ method: 'cash_on_delivery' }), OWNER)).toBe(false);
    expect(rules.refundable(payment({ method: 'cash_on_delivery' }), OWNER)).toBe(true);
    expect(rules.refundable(payment({ refunded: { by: null, at: '', note: 'x' } }), OWNER)).toBe(
      false,
    );
    expect(rules.voidable(payment(), STAFF)).toBe(false);
  });

  it('saves a payment only within what is due, with a wallet number and TrxID or a bank reference', () => {
    const base = { method: 'cash' as const, amount: '500', sender: '', reference: '', due: 1970 };
    expect(rules.paymentReady(base)).toBe(true);
    expect(rules.paymentReady({ ...base, amount: '1970.50' })).toBe(false);
    expect(rules.paymentReady({ ...base, amount: '0' })).toBe(false);
    expect(rules.paymentReady({ ...base, amount: '৫০০' })).toBe(true);
    expect(rules.paymentReady({ ...base, method: 'bkash' })).toBe(false);
    expect(
      rules.paymentReady({
        ...base,
        method: 'bkash',
        sender: '01711234567',
        reference: 'BK7Q2LM1A9',
      }),
    ).toBe(true);
    expect(rules.paymentReady({ ...base, method: 'bank' })).toBe(false);
    expect(rules.paymentReady({ ...base, method: 'bank', reference: 'DBBL-1' })).toBe(true);
    expect(rules.paymentReady({ ...base, method: null })).toBe(false);
  });

  it("asks the link's advance, or all that's due, as the server does (PAY-24)", () => {
    expect(rules.linkAmounts({ due: '1970', advanceDue: '200' })).toEqual({
      choosing: true,
      advance: 200,
      due: 1970,
      one: 200,
    });
    expect(rules.linkAmounts({ due: '1970', advanceDue: '0' })).toMatchObject({
      choosing: false,
      one: 1970,
    });
    expect(rules.linkAmounts({ due: '150', advanceDue: '200' })).toMatchObject({
      choosing: false,
      one: 150,
    });
  });
});

describe('stock, weight and areas', () => {
  it('adds stock for the first short line, covering the older orders ahead (C-22, OB-12)', () => {
    const short = item({ id: 'l2', short: '2.000', ahead: { orders: 1, quantity: '3.000' } });
    const combo = item({
      id: 'l3',
      short: '1.000',
      components: [{ partPosition: 1, variantId: 'v9', productName: 'x' }],
    });
    expect(rules.firstShortItem(order({ items: [item(), combo, short] }))?.id).toBe('l2');
    expect(rules.stockToAdd(short)).toBe(5);
    expect(rules.firstShortItem(order())).toBeNull();
  });

  it('weighs the items for the courier, or starts at 0.5 kg like the web', () => {
    const weighed = order({ items: [item({ weightKg: '0.300', quantity: '2.000' })] });
    expect(rules.weightOf(weighed)).toEqual({ kg: 0.6, missing: 0 });
    expect(rules.kgText(rules.weightOf(weighed).kg)).toBe('0.6 kg');
    expect(rules.weightOf(order())).toEqual({ kg: 0.5, missing: 1 });
  });

  it("takes the thana's one area by itself and lists the likely one first (C-41)", () => {
    const one = [{ areaCode: '1', name: 'মিরপুর ১০', suggested: false }];
    expect(rules.onlyAreaOf(one)?.areaCode).toBe('1');
    expect(rules.onlyAreaOf([{ areaCode: '1', name: 'মিরপুর ১০', suggested: true }])).toBeNull();
    const list = [
      { areaCode: '2', name: 'মিরপুর ১১', suggested: false },
      { areaCode: '1', name: 'মিরপুর ১০', suggested: true },
    ];
    expect(rules.areasInOrder(list).map((each) => each.areaCode)).toEqual(['1', '2']);
  });

  it("reads a booking's failure as the web does", () => {
    expect(rules.bookFailureOf('service_unavailable', { parcelState: 'unknown' })).toEqual({
      kind: 'lost',
    });
    expect(rules.bookFailureOf('service_unavailable', {})).toEqual({ kind: 'down' });
    expect(rules.bookFailureOf('conflict', { courierMessage: 'Invalid phone' })).toEqual({
      kind: 'refused',
      message: 'Invalid phone',
    });
    expect(rules.bookFailureOf('conflict', {})).toEqual({ kind: 'other' });
    expect(
      rules.cancelNeedsPanel('conflict', { courierKey: 'redx', courierNotAnswering: true }),
    ).toBe(true);
    expect(rules.cancelNeedsPanel('conflict', { courierKey: 'redx' })).toBe(false);
  });
});

const serial = (change: Partial<OrderSerialItem> = {}): OrderSerialItem => ({
  lineId: 'l1',
  variantId: 'v1',
  productName: 'Redmi Note 13',
  quantity: '2.000',
  serialFormat: 'imei',
  inStock: ['356938035643809', '356938035643817', '356938035643825'],
  sent: [],
  ...change,
});

describe('IMEIs (C-52, INV-14)', () => {
  it('picks typed or pasted serials this item holds, no more than its units', () => {
    const one = serial();
    expect(rules.splitList('356938035643809\n356938035643817, 1')).toEqual([
      '356938035643809',
      '356938035643817',
      '1',
    ]);
    expect(rules.takeSerials(one, [], ['356938035643809'])).toEqual({
      picked: ['356938035643809'],
      refused: null,
    });
    expect(rules.takeSerials(one, [], ['999'])).toEqual({
      picked: [],
      refused: { kind: 'notInStock', serial: '999' },
    });
    expect(
      rules.takeSerials(one, ['356938035643809', '356938035643817'], ['356938035643825']),
    ).toEqual({ picked: ['356938035643809', '356938035643817'], refused: { kind: 'full' } });
  });

  it('sends a line by its line, a combo part by its variant, once every unit has one', () => {
    const phone = serial();
    const part = serial({ lineId: 'c1', variantId: 'v7', quantity: '1.000' });
    const items = [phone, part];
    const combo = order({
      items: [
        item(),
        item({ id: 'c1', components: [{ partPosition: 1, variantId: 'v7', productName: 'x' }] }),
      ],
    });
    const picked = new Map([
      [rules.serialKey(phone), ['356938035643809', '356938035643817']],
      [rules.serialKey(part), ['356938035643825']],
    ]);
    expect(rules.allPicked(items, picked)).toBe(true);
    expect(rules.allPicked(items, new Map())).toBe(false);
    expect(rules.sentOf(combo, items, picked)).toEqual([
      { lineId: 'l1', serials: ['356938035643809', '356938035643817'] },
      { lineId: 'c1', variantId: 'v7', serials: ['356938035643825'] },
    ]);
  });
});

describe('returns (C-60, ORD-10)', () => {
  const empty = {
    counts: new Map<string, { sellable: number; damaged: number }>(),
    combos: new Map<string, number>(),
    broken: new Set<string>(),
    backs: new Map<string, Map<string, 'sellable' | 'damaged'>>(),
  };

  it('sends each plain line by its counts and leaves out what nothing came back of', () => {
    const delivered = order({
      items: [item(), item({ id: 'l2', quantity: '2.000', returnedQuantity: '1.000' })],
    });
    const body = rules.returnBody(delivered, [], {
      ...empty,
      counts: new Map([
        ['l1', { sellable: 1, damaged: 0 }],
        ['l2', { sellable: 0, damaged: 0 }],
      ]),
    });
    expect(body).toEqual([{ lineId: 'l1', sellable: 1, damaged: 0 }]);
    expect(rules.unitsBack(body ?? [])).toBe(1);
    expect(delivered.items.map((each) => rules.outOf(each))).toEqual([1, 1]);
  });

  it('sends a serial-numbered line by its serials, and a combo whole with its damaged parts', () => {
    const phone = serial({ inStock: [], sent: ['111', '222'] });
    const withCombo = order({
      items: [
        item({ quantity: '2.000' }),
        item({
          id: 'c1',
          components: [
            { partPosition: 1, variantId: 'v7', productName: 'কাপ', quantity: '2.000' },
            { partPosition: 2, variantId: 'v8', productName: 'পিরিচ', quantity: '1.000' },
          ],
        }),
      ],
    });
    const body = rules.returnBody(withCombo, [phone], {
      ...empty,
      combos: new Map([['c1', 1]]),
      broken: new Set([rules.returnKey('c1', 'v7')]),
      backs: new Map([[rules.returnKey('l1', null), new Map([['222', 'damaged' as const]])]]),
    });
    expect(body).toEqual([
      { lineId: 'l1', sellable: 0, damaged: 1, serials: { sellable: [], damaged: ['222'] } },
      { lineId: 'c1', sellable: 1, damaged: 0, components: [{ variantId: 'v7', damaged: 2 }] },
    ]);
  });
});

describe("the list's courier and payment filters (C-13)", () => {
  it('asks GET /orders for them', () => {
    expect(listQuery('all', { ...NO_FILTER, courier: 'hand', payment: 'to_verify' }, 1, NOW)).toBe(
      'courier=hand&payment=to_verify&page=1&limit=20',
    );
    expect(listQuery('shipped', { ...NO_FILTER, courier: 'redx' }, 2, NOW, 1)).toBe(
      'status=shipped&courier=redx&page=2&limit=1',
    );
  });
});

describe('chat photos (C-31, LC-8)', () => {
  it('takes JPG, PNG and WebP up to 5 MB', () => {
    expect(rules.photoRefused({ mime: 'image/jpeg', bytes: 1024 })).toBe(false);
    expect(rules.photoRefused({ mime: 'image/heic', bytes: 1024 })).toBe(true);
    expect(rules.photoRefused({ mime: 'image/png', bytes: 5 * 1024 * 1024 + 1 })).toBe(true);
  });
});

describe('the Lytro fee in credits on booking (G-14, G-15)', () => {
  it('works the fee out as the server does: the greater of the minimum and the percentage', () => {
    // 1.5% of ৳1,850 is ৳27.75 = 2,775 credits, above the ৳20 (2,000 credits) minimum.
    expect(
      rules.bookingFee({ grandTotal: '1850', min: '20', pct: '1.5', amount: '117.95', held: '0' }),
    ).toEqual({ fee: 2775, have: 11795, after: 9020, more: 0, pct: '1.5', min: 2000 });
    // Short: 1,575 more credits needed.
    expect(
      rules.bookingFee({ grandTotal: '1850', min: '20', pct: '1.5', amount: '12', held: '0' }),
    ).toMatchObject({ fee: 2775, have: 1200, more: 1575 });
    // A small order pays the minimum; what is held for checkouts isn't spendable.
    expect(
      rules.bookingFee({ grandTotal: '300', min: '20', pct: '1.5', amount: '30', held: '15' }),
    ).toMatchObject({ fee: 2000, have: 1500, more: 500 });
  });

  it('writes credits with Latin digits and commas, never as taka', () => {
    expect(rules.creditsText(2775)).toBe('2,775 ক্রেডিট');
  });
});

type PickerProduct = import('../src/hub/model').PickerProduct;
type EditLine = import('../src/hub/rules').EditLine;

const COMBO: PickerProduct = {
  id: 'p',
  name: 'ঈদ কম্বো: কুর্তি + ওড়না',
  kind: 'combo',
  variants: [
    {
      variantId: 'combo',
      label: '',
      image: null,
      design: null,
      restLabel: '',
      price: '1990',
      available: null,
    },
  ],
  parts: [
    {
      position: 1,
      quantity: '1',
      variants: [
        { variantId: 'm', productName: 'কুর্তি', label: 'M', onSale: true, available: '3' },
        { variantId: 'l', productName: 'কুর্তি', label: 'L', onSale: true, available: '0' },
      ],
    },
    {
      position: 2,
      quantity: '1',
      variants: [
        { variantId: 'o', productName: 'ওড়না', label: '', onSale: true, available: null },
      ],
    },
  ],
  modifierGroups: [
    {
      id: 'g',
      name: 'অ্যাড-অন',
      minSelect: 0,
      maxSelect: 2,
      options: [
        { id: 'wrap', name: 'গিফট র‍্যাপ', priceChange: '50', isDefault: true },
        { id: 'card', name: 'হাতে লেখা কার্ড', priceChange: '30', isDefault: false },
        { id: 'box', name: 'বক্স', priceChange: '20', isDefault: false },
      ],
    },
  ],
  asked: [{ attributeId: 'a', name: 'বুকের মাপ', dataType: 'number_with_unit' }],
};

describe("a combo's picks and add-ons (C-38)", () => {
  it('starts from the defaults, adds their price and keeps each group within its limits', () => {
    const picked = rules.modifierDefaults(COMBO.modifierGroups);
    expect(picked).toEqual({ g: ['wrap'] });
    expect(rules.addOnPrice(COMBO.modifierGroups, picked)).toBe(50);
    const group = COMBO.modifierGroups[0];
    if (!group) throw new Error('no group');
    const two = rules.toggleOption(group, ['wrap'], 'card');
    expect(two).toEqual(['wrap', 'card']);
    expect(rules.toggleOption(group, two, 'box')).toEqual(['wrap', 'card']);
    expect(rules.toggleOption(group, two, 'wrap')).toEqual(['card']);
    expect(rules.toggleOption({ ...group, maxSelect: 1 }, ['wrap'], 'card')).toEqual(['card']);
  });

  it('adds once every unit is picked and a number asked is a number', () => {
    const picked = { g: ['wrap'] };
    expect(rules.choicesReady(COMBO, { 1: [null] }, picked, {})).toBe(false);
    expect(rules.choicesReady(COMBO, { 1: ['m'] }, picked, {})).toBe(true);
    expect(rules.choicesReady(COMBO, { 1: ['m'] }, picked, { a: '৩৮' })).toBe(false);
    expect(rules.choicesReady(COMBO, { 1: ['m'] }, picked, { a: '38' })).toBe(true);
    expect(rules.choicesReady(COMBO, { 1: ['m'] }, { g: ['a', 'b', 'c'] }, {})).toBe(false);
  });

  it("sends a combo's picks for every combo on the line, its add-ons, and its answers only when saving", () => {
    const line = {
      variantId: 'combo',
      quantity: 2,
      productName: COMBO.name,
      label: '',
      price: '2040.00',
      image: null,
      choices: [{ part: 1, variantIds: ['m'] }],
      modifiers: [{ groupId: 'g', optionIds: ['wrap'] }],
      captured: [{ attributeId: 'a', value: '38' }],
    };
    expect(rules.lineItem(line, false)).toEqual({
      variantId: 'combo',
      quantity: 2,
      choices: [{ part: 1, variantIds: ['m', 'm'] }],
      modifiers: [{ groupId: 'g', optionIds: ['wrap'] }],
      captured: [{ attributeId: 'a', value: '38' }],
    });
    expect(rules.lineItem(line, true)).not.toHaveProperty('captured');
  });
});

describe("the edit page's items (C-35, C-39, C-40)", () => {
  const saved: EditLine = {
    id: 'l1',
    productId: 'p1',
    variantId: 'v1',
    quantity: 1,
    productName: 'চিকনকারি কুর্তি',
    detail: 'সাইজ M',
    addOns: [],
    values: ['সাইজ M'],
    unitPrice: '1250.00',
    itemDiscount: '0',
    image: null,
    byHand: null,
    draft: null,
  };
  it('sends a saved line by its lineId, its price only when set by hand, and a new one whole', () => {
    expect(rules.editedItems([saved])).toEqual([{ lineId: 'l1', variantId: 'v1', quantity: 1 }]);
    expect(rules.editedItems([{ ...saved, quantity: 2, byHand: '1150.00' }])).toEqual([
      { lineId: 'l1', variantId: 'v1', quantity: 2, unitPrice: 1150 },
    ]);
    const added: EditLine = {
      ...saved,
      id: null,
      variantId: 'combo',
      draft: {
        variantId: 'combo',
        quantity: 1,
        productName: 'কম্বো',
        label: '',
        price: '1990',
        image: null,
        choices: [{ part: 1, variantIds: ['m'] }],
      },
    };
    expect(rules.editedItems([added])).toEqual([
      { variantId: 'combo', quantity: 1, choices: [{ part: 1, variantIds: ['m'] }] },
    ]);
  });
});

describe("the list's dates (C-68)", () => {
  it('lays December 2026 out from Tuesday, and names a day', () => {
    const grid = rules.monthGrid(2026, 12);
    expect(grid.slice(0, 3)).toEqual([null, null, 1]);
    expect(grid.filter((day) => day !== null)).toHaveLength(31);
    expect(rules.monthGrid(2027, 2).filter((day) => day !== null)).toHaveLength(28);
    expect(rules.dayName('2026-12-01')).toBe('1 ডিসেম্বর');
  });

  it('picks a start, then an end; an end before the start moves the start', () => {
    const start = rules.pickDay({ from: null, to: null }, 'from', '2026-12-03');
    expect(start).toEqual({ from: '2026-12-03', to: null, picking: 'to' });
    expect(rules.pickDay(start, 'to', '2026-12-01')).toEqual({
      from: '2026-12-01',
      to: null,
      picking: 'to',
    });
    expect(rules.pickDay(start, 'to', '2026-12-09')).toEqual({
      from: '2026-12-03',
      to: '2026-12-09',
      picking: 'to',
    });
  });

  it('asks GET /orders for the days picked in place of a span', () => {
    expect(
      listQuery('all', { ...NO_FILTER, span: 'week', from: '2026-12-01', to: null }, 1, NOW),
    ).toBe('dateFrom=2026-12-01&dateTo=2026-12-01&page=1&limit=20');
  });
});
