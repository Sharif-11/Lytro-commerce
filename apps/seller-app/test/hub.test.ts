import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const { listQuery, NO_FILTER } = await import('../src/hub/hub-api');
const { routeOf } = await import('../src/hub/links');
const rules = await import('../src/hub/rules');
const { hw } = await import('../src/hub/words');
type Order = import('../src/hub/model').Order;
type HomeView = import('../src/hub/model').HomeView;

const NOW = new Date('2026-12-08T04:30:00.000Z'); // 10:30 in Dhaka

function order(change: Partial<Order> = {}): Order {
  return {
    id: '7d1c2b8a-1111-4222-8333-944455556666',
    orderNumber: '261208-0007',
    trackingId: 't',
    source: 'storefront',
    access: 'open',
    district: null,
    status: 'pending',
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
    items: [],
    short: '0',
    calls: [],
    payments: [],
    parcel: null,
    ...change,
  };
}

const OWNER = { isOwner: true, permissions: [] };
const VIEWER = { isOwner: false, permissions: ['orders:read'] };

describe('money and time, as the sketch writes them', () => {
  it('writes taka with Latin digits and commas, paisa only when there are some', () => {
    expect(rules.taka('84500')).toBe('৳84,500');
    expect(rules.taka('1970.00')).toBe('৳1,970');
    expect(rules.taka('12.5')).toBe('৳12.50');
  });

  it('says how long ago in the list', () => {
    expect(rules.ago(NOW.toISOString(), NOW)).toBe('এইমাত্র');
    expect(rules.ago(new Date(NOW.getTime() - 18 * 60000).toISOString(), NOW)).toBe('18 মিনিট');
    expect(rules.ago(new Date(NOW.getTime() - 2 * 3600000).toISOString(), NOW)).toBe('2 ঘণ্টা');
    expect(rules.ago('2026-12-07T10:00:00.000Z', NOW)).toBe('গতকাল');
    expect(rules.ago('2026-12-01T10:00:00.000Z', NOW)).toBe('1/12');
  });

  it("reads Dhaka's clock and day", () => {
    expect(rules.clock(NOW.toISOString())).toBe('10:30');
    expect(rules.isoDay(new Date('2026-12-08T19:00:00.000Z'))).toBe('2026-12-09');
  });
});

describe("the order's choices (the dashboard's choicesOf)", () => {
  it('confirms, calls, holds and cancels a new order for whoever manages orders', () => {
    const can = rules.choicesOf(order(), { isOwner: false, permissions: ['orders:manage'] });
    expect(can).toMatchObject({
      confirm: true,
      call: true,
      hold: true,
      cancel: true,
      edit: true,
      book: false,
    });
  });

  it('lets someone who only reads orders do nothing', () => {
    const can = rules.choicesOf(order(), VIEWER);
    expect(can).toMatchObject({ confirm: false, call: false, cancel: false, edit: false });
  });

  it('books a confirmed order, and releases a held one', () => {
    expect(rules.choicesOf(order({ status: 'confirmed' }), OWNER)).toMatchObject({
      book: true,
      confirm: false,
    });
    expect(rules.choicesOf(order({ status: 'hold' }), OWNER)).toMatchObject({
      release: true,
      hold: false,
      confirm: true,
    });
  });

  it('leaves a locked pay-as-you-go order alone', () => {
    expect(rules.choicesOf(order({ access: 'locked' }), OWNER)).toMatchObject({
      confirm: false,
      call: false,
      book: false,
      edit: false,
    });
  });

  it('edits a booked order only once its booking is settled', () => {
    const parcel = {
      courierKey: 'steadfast' as const,
      state: 'booked' as const,
      consignmentId: 'SF-1',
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
    };
    const booked = order({ status: 'processing', fulfillmentStatus: 'processing', parcel });
    expect(rules.choicesOf(booked, OWNER)).toMatchObject({
      edit: true,
      editsBooked: true,
      book: false,
      cancel: true,
    });
    expect(rules.stepOf(booked)).toBe(2);
  });
});

describe('a line short of stock (C-22)', () => {
  it('says how many are short and what is on hand', () => {
    const item = {
      id: 'l',
      short: '1.000',
      productId: null,
      variantId: 'v',
      productName: 'পোলো শার্ট',
      attributes: [
        { name: 'রং', value: 'লাল', variantDefining: true },
        { name: 'সাইজ', value: 'L', variantDefining: true },
      ],
      thumbnail: null,
      unitPrice: '650',
      quantity: '1.000',
      itemDiscount: '0',
      itemTotal: '650',
      captured: [],
      modifiers: [],
      components: [],
      returnedQuantity: '0',
    };
    expect(rules.shortOf(item)).toEqual({ short: 1, ordered: 1, inStock: 0 });
    expect(rules.shortName(item)).toBe('পোলো শার্ট (লাল, L)');
    expect(rules.lineDetail(item)).toBe('রং লাল · সাইজ L · × 1');
  });
});

describe("a list row's items (C-12)", () => {
  it("names the first item and how many more, or counts them for an older server's answer", () => {
    expect(rules.itemsLine({ items: 1, firstItem: 'চিকনকারি কুর্তি' })).toBe('চিকনকারি কুর্তি');
    expect(rules.itemsLine({ items: 3, firstItem: 'চিকনকারি কুর্তি' })).toBe('চিকনকারি কুর্তি +2');
    expect(rules.itemsLine({ items: 2 })).toBe('2টি আইটেম');
  });
});

describe('call later (C-33)', () => {
  it('offers an hour, this evening while it is ahead, and tomorrow morning', () => {
    const times = rules.laterTimes(NOW);
    expect(times.map((time) => time.key)).toEqual(['laterHour', 'laterEvening', 'laterMorning']);
    expect(times[1]?.at).toBe('2026-12-08T12:00:00.000Z');
    expect(times[2]?.at).toBe('2026-12-09T04:00:00.000Z');
    expect(rules.laterTimes(new Date('2026-12-08T13:00:00.000Z')).map((time) => time.key)).toEqual([
      'laterHour',
      'laterMorning',
    ]);
  });
});

describe('a message for New order (SH-05, SH-11)', () => {
  it('finds each phone number once, however it is written', () => {
    expect(
      rules.phonesIn('নাম রুমানা, ০১৭১১-২৩৪৫৬৭, বোনের +8801922 345678; আবার 01711234567'),
    ).toEqual(['01711234567', '01922345678']);
    expect(rules.phonesIn('বাসা ১২, রোড ৩')).toEqual([]);
  });

  it('appends a second message and keeps a repeat once', () => {
    const first = rules.appendMessage([], ' নাম রুমানা ');
    expect(first).toEqual(['নাম রুমানা']);
    expect(rules.appendMessage(first, 'নাম রুমানা')).toEqual(['নাম রুমানা']);
    expect(rules.messageText(rules.appendMessage(first, 'মিরপুর ১০'))).toBe(
      'নাম রুমানা\nমিরপুর ১০',
    );
  });

  it('counts the fields a read filled', () => {
    const fields = {
      customerName: 'found' as const,
      phone: 'found' as const,
      zilla: 'found' as const,
      thana: 'check' as const,
      deliveryAddress: 'found' as const,
      notes: 'missing' as const,
    };
    expect(
      rules.filledOf({
        draft: {
          customerName: null,
          phone: null,
          zillaId: null,
          locationId: null,
          deliveryAddress: null,
          notes: null,
        },
        fields,
        written: { phone: null, zilla: null, thana: null },
        charged: null,
      }),
    ).toBe(5);
  });

  it('writes a WhatsApp link to the Bangladeshi number', () => {
    expect(rules.whatsappLink('01711234567', 'হ্যালো')).toBe(
      `https://wa.me/8801711234567?text=${encodeURIComponent('হ্যালো')}`,
    );
  });
});

describe("Home's work (the web's queue)", () => {
  const home: HomeView = {
    stock: { low: 2, out: 1, expiringBatches: 0, short: 0 },
    orders: { toConfirm: 2, callsDue: 1, toShip: 3, today: 7, yesterday: 4, monthSales: '84500' },
    balance: { amount: '1240', low: false },
    topUpsBeingChecked: null,
    paymentsBeingChecked: null,
    paymentsToVerify: 4,
    paymentNeedingYou: null,
    staffWithoutPassword: null,
    checklist: null,
    incompleteOrders: 3,
  };

  it('lists the jobs in the web order, the incomplete ones under the orders to confirm', () => {
    const jobs = rules.jobsOf(
      home,
      OWNER,
      { state: 'trial', periodEnd: '2026-12-11T00:00:00.000Z' },
      NOW,
    );
    expect(jobs.map((job) => job.key)).toEqual([
      'toVerify',
      'toConfirm',
      'incomplete',
      'callsDue',
      'toShip',
      'low',
      'ending',
    ]);
    expect(jobs.find((job) => job.key === 'incomplete')?.to).toEqual({ kind: 'incomplete' });
    expect(jobs.find((job) => job.key === 'ending')?.text).toBe('ট্রায়াল 3 দিনে শেষ');
  });

  it("keeps the plan's end from staff who can't see payments", () => {
    const jobs = rules.jobsOf(
      home,
      VIEWER,
      { state: 'trial', periodEnd: '2026-12-11T00:00:00.000Z' },
      NOW,
    );
    expect(jobs.some((job) => job.key === 'ending')).toBe(false);
  });
});

describe("the Orders list's query", () => {
  it('asks for a tab, a page and a span of days', () => {
    expect(listQuery('pending', NO_FILTER, 1, NOW)).toBe('status=pending&page=1&limit=20');
    expect(listQuery('all', { ...NO_FILTER, q: ' 0171 ', span: 'week', short: true }, 2, NOW)).toBe(
      'q=0171&dateFrom=2026-12-02&dateTo=2026-12-08&short=yes&page=2&limit=20',
    );
    expect(
      listQuery('shipped', { ...NO_FILTER, span: 'month', source: 'storefront' }, 1, NOW, 1),
    ).toBe('status=shipped&dateFrom=2026-12-01&dateTo=2026-12-08&source=storefront&page=1&limit=1');
  });
});

describe('links into the native screens', () => {
  const id = '7d1c2b8a-1111-4222-8333-944455556666';
  it("reads a bell's link and a push's path alike", () => {
    expect(routeOf('megh', `/orders/${id}`)).toEqual({ screen: 'Order', id });
    expect(routeOf('megh', `/megh/orders/${id}`)).toEqual({ screen: 'Order', id });
    expect(routeOf('megh', '/megh')).toEqual({ screen: 'Home' });
    expect(routeOf('megh', '/megh/orders?search=1')).toEqual({ screen: 'Orders', search: true });
    expect(routeOf('megh', '/megh/orders/new?paste=1')).toEqual({
      screen: 'NewOrder',
      paste: true,
      shot: false,
    });
    expect(routeOf('megh', '/orders/incomplete')).toEqual({ screen: 'Orders', tab: 'incomplete' });
    expect(routeOf('megh', `/orders/incomplete/${id}`)).toEqual({ screen: 'Incomplete', id });
  });

  it("leaves the rest to the dashboard's page", () => {
    // PR D made the payments native; the Facebook import's prices stay the dashboard's.
    expect(routeOf('megh', '/products/facebook/prices')).toEqual({
      screen: 'Web',
      path: '/megh/products/facebook/prices',
    });
    expect(routeOf('megh', '/orders?ids=a,b')).toEqual({
      screen: 'Web',
      path: '/megh/orders?ids=a,b',
    });
    // E1 makes the couriers native, E2 the storefront; the design's logo and icon stay the dashboard's.
    expect(routeOf('megh', '/megh/settings/storefront')).toEqual({ screen: 'Storefront' });
    expect(routeOf('megh', '/megh/settings/storefront/design/brand')).toEqual({
      screen: 'Web',
      path: '/megh/settings/storefront/design/brand',
    });
  });
});

describe("B's words", () => {
  it('fills a line in Bangla', () => {
    expect(hw('confirmedToast', { n: '261208-0007' })).toBe('কনফার্মড · #261208-0007');
  });
});

describe("SH-04's phone", () => {
  it('reads a whole Bangladeshi mobile number as the server keeps it', () => {
    expect(rules.localPhone('+880 1711-234567')).toBe('01711234567');
    expect(rules.localPhone('০১৭১১২৩৪৫৬৭')).toBe('01711234567');
    expect(rules.localPhone('0171123')).toBeNull();
  });
});
