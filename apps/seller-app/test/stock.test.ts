import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const rules = await import('../src/stock/rules');
const { routeOf } = await import('../src/hub/links');
type StockProduct = import('../src/stock/model').StockProduct;
type StockVariant = import('../src/stock/model').StockVariant;

const ID = '0f6b2c4e-1111-4222-8333-444455556666';

function variant(
  id: string,
  optionIds: string[],
  onHand: number,
  state: StockVariant['state'] = 'in',
  extra: Partial<StockVariant> = {},
): StockVariant {
  return {
    variantId: id,
    optionIds,
    retired: false,
    onHand: `${String(onHand)}.000`,
    reserved: '0.000',
    available: `${String(onHand)}.000`,
    missingSerials: null,
    incoming: '0.000',
    state,
    ...extra,
  };
}

function product(variants: StockVariant[], extra: Partial<StockProduct> = {}): StockProduct {
  return {
    productId: 'p1',
    stockUnit: 'piece',
    stockTracking: 'tracked',
    state: 'in',
    shared: null,
    variants,
    combo: null,
    name: 'পাঞ্জাবি',
    active: true,
    batchTracked: false,
    batchesOnCount: false,
    serialTracked: false,
    serialFormat: 'any',
    splits: [
      {
        attributeId: 'design',
        name: 'Design',
        dataType: 'enum_single',
        options: [{ id: 'ow', value: 'অফ-হোয়াইট' }],
      },
      {
        attributeId: 'size',
        name: 'Size',
        dataType: 'enum_single',
        options: [
          { id: 'l', value: 'L' },
          { id: 'xl', value: 'XL' },
        ],
      },
    ],
    image: null,
    ...extra,
  };
}

describe('the stock list (D-19)', () => {
  it('names the one variant wanting seeing to, with its own figure', () => {
    const row = rules.rowOf(
      product([variant('a', ['ow', 'l'], 3), variant('b', ['ow', 'xl'], 1, 'low')], {
        state: 'low',
      }),
    );
    expect(row).toEqual({ sub: 'অফ-হোয়াইট · XL', figure: 1, tone: 'low' });
  });

  it('says how many variants and what they can sell together when none or several want seeing to', () => {
    expect(
      rules.rowOf(product([variant('a', ['ow', 'l'], 3), variant('b', ['ow', 'xl'], 4)])),
    ).toEqual({
      sub: '2টি ভ্যারিয়েন্ট',
      figure: 7,
      tone: 'in',
    });
    expect(
      rules.rowOf(
        product([variant('a', ['ow', 'l'], 0, 'out'), variant('b', ['ow', 'xl'], 1, 'low')], {
          state: 'out',
        }),
      ),
    ).toEqual({ sub: '2টি ভ্যারিয়েন্ট', figure: 1, tone: 'out' });
  });

  it('holds only the products whose stock is counted, never a combo', () => {
    expect(rules.isTracked(product([]))).toBe(true);
    expect(rules.isTracked(product([], { stockTracking: 'not_tracked' }))).toBe(false);
    expect(rules.isTracked(product([], { combo: { canMake: 3 } }))).toBe(false);
    // An untracked one still takes stock (its count starts, D-20); a combo never does.
    expect(rules.takesStock(product([], { stockTracking: 'not_tracked' }))).toBe(true);
    expect(
      rules.takesStock(product([], { stockTracking: 'not_tracked', combo: { canMake: 1 } })),
    ).toBe(false);
  });

  it('leaves out a retired variant holding nothing, and names a shared stock', () => {
    const lines = rules.linesOf(
      product([
        variant('a', ['ow', 'l'], 2),
        variant('b', ['ow', 'xl'], 0, 'out', { retired: true }),
      ]),
    );
    expect(lines.map((line) => line.variantId)).toEqual(['a']);
    const shared = rules.linesOf(
      product([], {
        shared: {
          variantId: 's',
          onHand: '12.000',
          reserved: '2.000',
          available: '10.000',
          incoming: '0',
          state: 'in',
        },
      }),
    );
    expect(shared).toMatchObject([
      { name: 'শেয়ার করা স্টক', onHand: 12, canSell: 10, waiting: 2 },
    ]);
  });

  it('says the total and its value only once the figures are read, never adding units', () => {
    expect(rules.leadText(null)).toBe('শুধু যেসব প্রোডাক্টে স্টক গোনা হয়।');
    expect(
      rules.leadText({ value: '61920.00', units: [{ unit: 'piece', quantity: '86.000' }] }),
    ).toBe('শুধু যেসব প্রোডাক্টে স্টক গোনা হয়। মোট 86টি · দাম ৳61,920');
    expect(
      rules.unitsText([
        { unit: 'piece', quantity: '86' },
        { unit: 'kg', quantity: '12.5' },
        { unit: 'box', quantity: '0' },
      ]),
    ).toBe('86টি, 12.5 কেজি');
  });
});

describe('add stock (D-20…D-22)', () => {
  const plain = { tracked: false, batch: false, serial: false, imei: false };
  const draft = { quantities: {}, cost: '', batchCode: '', expiresOn: null, serials: [] };

  it('adds every variant at once without a cost, all or none', () => {
    expect(
      rules.addRequests(plain, { ...draft, quantities: { blue: 10, maroon: 6, red: 0 } }, null),
    ).toEqual({
      kind: 'many',
      additions: [
        { variantId: 'blue', quantity: 10 },
        { variantId: 'maroon', quantity: 6 },
      ],
    });
    expect(rules.addTotal(plain, { ...draft, quantities: { blue: 10, maroon: 6 } }, null)).toBe(16);
  });

  it('sends the cost with each variant, and refuses a cost that is not an amount', () => {
    expect(
      rules.addRequests(plain, { ...draft, quantities: { blue: 10 }, cost: '1,600' }, null),
    ).toEqual({
      kind: 'each',
      items: [{ variantId: 'blue', body: { quantity: 10, unitCost: 1600 } }],
    });
    expect(
      rules.addRequests(plain, { ...draft, quantities: { blue: 10 }, cost: '12a' }, null),
    ).toBeNull();
    expect(rules.addRequests(plain, draft, null)).toBeNull();
  });

  it('takes a batch with its code and expiry, or none for the no-expiry batch', () => {
    const batch = { ...plain, tracked: true, batch: true };
    expect(
      rules.addRequests(
        batch,
        { ...draft, quantities: { gel: 24 }, batchCode: ' AV-2611 ', expiresOn: '2027-06-30' },
        'gel',
      ),
    ).toEqual({
      kind: 'each',
      items: [
        {
          variantId: 'gel',
          body: { quantity: 24, batch: { batchCode: 'AV-2611', expiresOn: '2027-06-30' } },
        },
      ],
    });
    expect(rules.addRequests(batch, { ...draft, quantities: { gel: 5 } }, 'gel')).toEqual({
      kind: 'each',
      items: [{ variantId: 'gel', body: { quantity: 5 } }],
    });
    expect(rules.isPastDay('2026-12-02', new Date('2026-12-03T04:42:00.000Z'))).toBe(true);
    expect(rules.isPastDay('2026-12-03', new Date('2026-12-03T04:42:00.000Z'))).toBe(false);
  });

  it('adds one unit for each IMEI, each once and only with its 15 digits', () => {
    const imei = { ...plain, tracked: true, serial: true, imei: true };
    const typed = rules.withSerials(
      ['356938035643809'],
      '356938035643817\n356938035643809, 1234',
      true,
    );
    expect(typed.serials).toEqual(['356938035643809', '356938035643817']);
    expect(typed.refused).toEqual({ kind: 'twice', serial: '356938035643809' });
    expect(rules.withSerials([], 'A1B2', false).serials).toEqual(['A1B2']);
    expect(rules.withSerials([], 'A1B2', true).refused).toEqual({ kind: 'imei', serial: 'A1B2' });
    expect(rules.addRequests(imei, { ...draft, serials: typed.serials }, 'redmi')).toEqual({
      kind: 'each',
      items: [
        {
          variantId: 'redmi',
          body: { quantity: 2, serials: ['356938035643809', '356938035643817'] },
        },
      ],
    });
  });
});

describe('write off as a loss (D-25)', () => {
  it('sets what is left, as damaged or lost, the reason kept in the note', () => {
    expect(
      rules.writeOffBody({
        onHand: 3,
        quantity: 1,
        reason: 'wLost',
        note: 'বৃষ্টিতে ভিজে গেছে',
        batchId: null,
        serials: [],
      }),
    ).toEqual({ onHand: 2, reason: 'damaged_or_lost', note: 'হারানো · বৃষ্টিতে ভিজে গেছে' });
    expect(
      rules.writeOffBody({
        onHand: 1,
        quantity: 1,
        reason: 'wDamaged',
        note: '',
        batchId: 'b1',
        serials: ['x'],
      }),
    ).toEqual({
      onHand: 0,
      reason: 'damaged_or_lost',
      note: 'নষ্ট',
      batchId: 'b1',
      serials: ['x'],
    });
  });

  it('asks a note for another reason, and never more than is held', () => {
    const base = { onHand: 2, quantity: 1, reason: 'wOther' as const, batchId: null, serials: [] };
    expect(rules.writeOffBody({ ...base, note: ' ' })).toBeNull();
    expect(rules.writeOffBody({ ...base, note: 'চুরি' })).toMatchObject({ note: 'চুরি' });
    expect(rules.writeOffBody({ ...base, quantity: 3, note: 'চুরি' })).toBeNull();
    expect(rules.mustPick(3, 1)).toBe(2);
    expect(rules.mustPick(1, 2)).toBe(0);
  });
});

describe('count stock (D-23)', () => {
  const panjabi = product([
    variant('a', ['ow', 'l'], 5),
    variant('b', ['ow', 'xl'], 1, 'low', { avgCost: '1100' }),
  ]);
  const lines = rules.countLinesOf(panjabi);

  it('counts each variant whole, named as drawn', () => {
    expect(lines.map((line) => [line.key, line.name, line.expected])).toEqual([
      ['a/', 'পাঞ্জাবি · অফ-হোয়াইট L', 5],
      ['b/', 'পাঞ্জাবি · অফ-হোয়াইট XL', 1],
    ]);
  });

  it('counts a batch-kept product batch by batch, each under its product', () => {
    const kept = rules.countLinesOf({ ...panjabi, batchTracked: true }, [
      {
        id: 'b1',
        variantId: 'a',
        optionIds: ['ow', 'l'],
        batchCode: 'AV-2611',
        expiresOn: '2027-06-30',
        noExpiry: false,
        quantity: '3.000',
        state: 'ok',
      },
      {
        id: 'b2',
        variantId: 'a',
        optionIds: ['ow', 'l'],
        batchCode: null,
        expiresOn: null,
        noExpiry: true,
        quantity: '2.000',
        state: 'ok',
      },
    ]);
    expect(kept.map((line) => [line.key, line.name, line.group, line.expected])).toEqual([
      ['a/b1', 'অফ-হোয়াইট L · AV-2611 · 30 জুন', 'পাঞ্জাবি', 3],
      ['a/b2', 'অফ-হোয়াইট L · মেয়াদ নেই', 'পাঞ্জাবি', 2],
      ['b/', 'পাঞ্জাবি · অফ-হোয়াইট XL', null, 1],
    ]);
  });

  it('writes the differences: one short is −1, a match is 0, uncounted is nothing', () => {
    const [l, xl] = lines;
    if (!l || !xl) throw new Error('lines');
    expect(rules.changeOf(l, 5)).toBe(0);
    expect(rules.changeOf(xl, 0)).toBe(-1);
    expect(rules.changeOf(xl, undefined)).toBeNull();
    expect(rules.changeText(-1)).toBe('−1');
    expect(rules.changeText(2)).toBe('+2');
    expect(rules.changeText(0)).toBe('0');
    expect(rules.countSummary(lines, { 'a/': 6, 'b/': 0 })).toEqual({
      counted: 2,
      changed: 2,
      lost: 1100,
      gained: 0,
    });
  });

  it('sends the counted lines only, and is ready once something is counted', () => {
    expect(rules.countReady(lines, {}, {})).toBe(false);
    expect(rules.countReady(lines, { 'b/': 0 }, {})).toBe(true);
    expect(rules.countedBody(lines, { 'b/': 0 }, {})).toEqual([{ variantId: 'b', counted: 0 }]);
  });

  it('asks the IMEIs not found of a serial line counted short, but not of units without one', () => {
    const phone = rules.countLinesOf(
      product([variant('r', [], 3, 'in', { missingSerials: 1 })], {
        serialTracked: true,
        splits: [],
      }),
    );
    const [line] = phone;
    if (!line) throw new Error('line');
    expect(rules.mustName(line, 1)).toBe(1);
    expect(rules.mustName(line, 2)).toBe(0);
    expect(rules.countReady(phone, { 'r/': 1 }, {})).toBe(false);
    expect(rules.countReady(phone, { 'r/': 1 }, { 'r/': ['356938035643809'] })).toBe(true);
    expect(rules.countedBody(phone, { 'r/': 1 }, { 'r/': ['356938035643809'] })).toEqual([
      { variantId: 'r', counted: 1, missingSerials: ['356938035643809'] },
    ]);
  });
});

describe('the counts (G-39)', () => {
  const now = new Date('2026-12-03T04:42:00.000Z');

  it('keeps the running count on the phone in parts, and reads it back whole', () => {
    const draft = {
      scope: {
        kind: 'products' as const,
        ids: Array.from({ length: 60 }, (_, n) => `${ID}-${String(n)}`),
      },
      counted: { 'a/': 5 },
      named: {},
      note: 'মাস শেষের গণনা',
      startedAt: now.toISOString(),
      lines: 120,
    };
    const parts = rules.draftParts(draft);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((part) => part.length <= rules.DRAFT_PART)).toBe(true);
    expect(rules.draftOf(parts)).toEqual(draft);
    expect(rules.draftOf([...parts.slice(0, 1), null])).toBeNull();
    expect(rules.draftOf(['{broken'])).toBeNull();
  });

  it('says what the running count covers and how far it got', () => {
    const draft = {
      scope: { kind: 'category' as const, id: 'c', name: 'শাড়ি' },
      counted: { 'a/': 1, 'b/': 2 },
      named: {},
      note: '',
      startedAt: '2026-12-03T03:30:00.000Z',
      lines: 12,
    };
    expect(rules.scopeTitle(draft.scope)).toBe('শাড়ি');
    expect(rules.scopeTitle({ kind: 'all' })).toBe('পুরো শপ');
    expect(rules.scopeTitle({ kind: 'products', ids: ['a', 'b'] })).toBe('2টি প্রোডাক্ট');
    expect(rules.draftLine(draft, now)).toBe('আজ · 12টার মধ্যে 2টা গোনা');
  });

  it('names a past count by its note or number, with when, who and what changed', () => {
    const check = {
      id: 'c',
      number: 12,
      note: null,
      actor: { userId: 'u', name: 'রুমানা' },
      createdAt: '2026-12-02T11:10:00.000Z',
      totals: { lines: 48, changed: 3, valueGained: '0.00', valueLost: '1100.00' },
    };
    expect(rules.checkTitle(check)).toBe('গণনা #12');
    expect(rules.checkTitle({ ...check, note: 'পুরো শপ' })).toBe('পুরো শপ');
    expect(rules.checkLine(check, now)).toBe(
      'গতকাল 17:10 · গুনেছেন রুমানা · 48টি লাইন · 3টি বদলেছে',
    );
    expect(
      rules.checkLine({ ...check, createdAt: '2026-11-20T05:00:00.000Z', actor: null }, now),
    ).toBe('20 নভেম্বর · 48টি লাইন · 3টি বদলেছে');
    expect(rules.checkNet(check)).toBe(-1100);
  });
});

describe('the links C2 draws natively', () => {
  it('opens the stock, its counts, the offers, the customers and the search', () => {
    expect(routeOf('megh', '/megh/stock')).toEqual({ screen: 'Stock' });
    expect(routeOf('megh', '/megh/stock/checks')).toEqual({ screen: 'StockCounts' });
    expect(routeOf('megh', '/megh/stock/checks/new')).toEqual({ screen: 'StockCount' });
    expect(routeOf('megh', `/megh/stock/checks/${ID}`)).toEqual({ screen: 'StockCheck', id: ID });
    expect(routeOf('megh', '/megh/offers')).toEqual({ screen: 'Offers' });
    expect(routeOf('megh', '/megh/offers/new')).toEqual({ screen: 'Offer', id: null });
    expect(routeOf('megh', `/megh/offers/${ID}`)).toEqual({ screen: 'Offer', id: ID });
    expect(routeOf('megh', '/megh/customers?q=1234')).toEqual({ screen: 'Customers', q: '1234' });
    expect(routeOf('megh', `/megh/customers/${ID}`)).toEqual({ screen: 'Customer', id: ID });
    expect(routeOf('megh', '/megh/search?q=রুমানা')).toEqual({ screen: 'Search', q: 'রুমানা' });
  });

  it('keeps stock value and expiring batches the web’s pages (E-21, E-22)', () => {
    expect(routeOf('megh', '/megh/stock/expiring')).toEqual({
      screen: 'Web',
      path: '/megh/stock/expiring',
    });
    expect(routeOf('megh', '/megh/stock/value')).toEqual({
      screen: 'Web',
      path: '/megh/stock/value',
    });
  });
});
