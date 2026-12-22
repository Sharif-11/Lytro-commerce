import { describe, expect, it, vi } from 'vitest';

// The words read the app's language from i18n.ts, which reaches Expo's storage; the tests read Bangla.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const rules = await import('../src/offers/rules');
type OfferSummary = import('../src/offers/model').OfferSummary;
type OfferItem = import('../src/offers/model').OfferItem;
type OfferDraft = import('../src/offers/rules').OfferDraft;

function offer(change: Partial<OfferSummary> = {}): OfferSummary {
  return {
    id: 'o1',
    name: 'ঈদ অফার',
    slug: 'eid',
    state: 'running',
    cut: { kind: 'percent', amount: 20 },
    products: 14,
    designs: 0,
    startedAt: '2026-11-15T04:00:00.000Z',
    endedAt: null,
    createdAt: '2026-11-14T04:00:00.000Z',
    ...change,
  };
}

function item(change: Partial<OfferItem> = {}): OfferItem {
  return {
    productId: 'p1',
    designId: null,
    name: 'চিকনকারি কুর্তি',
    designName: null,
    designNumber: null,
    designCount: 1,
    image: null,
    active: true,
    stockState: 'in',
    price: { low: '1250.00', high: '1250.00' },
    was: null,
    offer: { low: '1000.00', high: '1000.00' },
    belowOne: false,
    heldBy: null,
    ...change,
  };
}

const DRAFT: OfferDraft = {
  name: '  শীতের সেল ',
  kind: 'percent',
  amount: '20',
  picks: [
    { productId: 'p1', designId: null },
    { productId: 'p2', designId: 'd1' },
    { productId: 'p2', designId: 'd2' },
  ],
};

describe('D-26: offer states by date', () => {
  it('lists running first (newest started), then not started (newest made), then ended (latest end)', () => {
    const list = [
      offer({ id: 'ended-old', state: 'ended', endedAt: '2026-10-25T10:00:00.000Z' }),
      offer({ id: 'waiting', state: 'waiting', startedAt: null }),
      offer({ id: 'run-old', startedAt: '2026-11-01T04:00:00.000Z' }),
      offer({ id: 'ended-new', state: 'ended', endedAt: '2026-11-30T10:00:00.000Z' }),
      offer({ id: 'run-new', startedAt: '2026-12-05T04:00:00.000Z' }),
      offer({
        id: 'waiting-new',
        state: 'waiting',
        startedAt: null,
        createdAt: '2026-12-08T04:00:00.000Z',
      }),
    ];
    expect(rules.orderOffers(list).map((each) => each.id)).toEqual([
      'run-new',
      'run-old',
      'waiting-new',
      'waiting',
      'ended-new',
      'ended-old',
    ]);
  });

  it("says the web's line: how much off, how many products, and since or ended in Dhaka's calendar", () => {
    expect(rules.offerLine(offer())).toBe('20% ছাড় · 14টি প্রোডাক্ট · 15 নভেম্বর থেকে');
    // 25 Oct 19:00 in UTC is already 26 Oct in Dhaka.
    expect(
      rules.offerLine(
        offer({
          state: 'ended',
          cut: { kind: 'taka', amount: 1500 },
          products: 1,
          endedAt: '2026-10-25T19:00:00.000Z',
        }),
      ),
    ).toBe('৳1,500 ছাড় · 1টি প্রোডাক্ট · 26 অক্টোবর শেষ');
    expect(rules.offerLine(offer({ state: 'waiting', startedAt: null }))).toBe(
      '20% ছাড় · 14টি প্রোডাক্ট',
    );
  });

  it('filters by state and by the name typed', () => {
    const list = [
      offer({ id: 'a', name: 'ঈদ অফার' }),
      offer({ id: 'b', name: 'Winter Sale', state: 'waiting' }),
      offer({ id: 'c', name: 'পূজা অফার', state: 'ended' }),
    ];
    expect(rules.filterOffers(list, 'all', '').map((each) => each.id)).toEqual(['a', 'b', 'c']);
    expect(rules.filterOffers(list, 'ended', '').map((each) => each.id)).toEqual(['c']);
    expect(rules.filterOffers(list, 'all', 'অফার').map((each) => each.id)).toEqual(['a', 'c']);
    expect(rules.filterOffers(list, 'all', ' winter ').map((each) => each.id)).toEqual(['b']);
    expect(rules.filterOffers(list, 'running', 'পূজা')).toEqual([]);
  });

  it('gives each state its chip and its ⋮', () => {
    expect(rules.STATE_TONE).toEqual({ running: 'd', waiting: 'p', ended: 'x' });
    expect(rules.menuOf('running', true)).toEqual({ link: true, end: true, remove: false });
    expect(rules.menuOf('waiting', true)).toEqual({ link: false, end: false, remove: true });
    expect(rules.menuOf('ended', true)).toEqual({ link: true, end: false, remove: true });
    expect(rules.menuOf('running', false)).toEqual({ link: true, end: false, remove: false });
  });
});

describe('D-27: how much off', () => {
  it('reads the amount as a whole number above 0, Bangla digits too', () => {
    expect(rules.cutAmount('20')).toBe(20);
    expect(rules.cutAmount('২৫')).toBe(25);
    expect(rules.cutAmount('')).toBe(0);
    expect(rules.cutAmount('0')).toBe(0);
    expect(rules.cutAmount('12.5')).toBe(0);
  });

  it('takes a percent from 1 to 90 and whole taka from 1', () => {
    expect(rules.cutProblem({ kind: 'percent', amount: 0 })).toBe('empty');
    expect(rules.cutProblem({ kind: 'percent', amount: 1 })).toBeNull();
    expect(rules.cutProblem({ kind: 'percent', amount: 90 })).toBeNull();
    expect(rules.cutProblem({ kind: 'percent', amount: 91 })).toBe('range');
    expect(rules.cutProblem({ kind: 'taka', amount: 1 })).toBeNull();
    expect(rules.cutProblem({ kind: 'taka', amount: 5000 })).toBeNull();
    expect(rules.cutProblem({ kind: 'taka', amount: 100_000_000 })).toBe('range');
  });

  it('writes the cut as the web does', () => {
    expect(rules.cutText({ kind: 'percent', amount: 15 })).toBe('15% ছাড়');
    expect(rules.cutText({ kind: 'taka', amount: 200 })).toBe('৳200 ছাড়');
  });

  it('shows a percent with its % and reads typing back as digits', () => {
    expect(rules.shownAmount('20', 'percent')).toBe('20%');
    expect(rules.shownAmount('', 'percent')).toBe('');
    expect(rules.shownAmount('500', 'taka')).toBe('500');
    // A digit typed after the %.
    expect(rules.typedAmount('2', '2%5', 'percent')).toBe('25');
    // A backspace that took the % away takes the last digit.
    expect(rules.typedAmount('20', '20', 'percent')).toBe('2');
    expect(rules.typedAmount('2', '2', 'percent')).toBe('');
    // A percent keeps two digits; taka eight.
    expect(rules.typedAmount('90', '90%1', 'percent')).toBe('90');
    expect(rules.typedAmount('', '১২,৫০০', 'taka')).toBe('12500');
    expect(rules.typedAmount('12345678', '123456789', 'taka')).toBe('12345678');
  });
});

describe('D-27: the products and the requests', () => {
  it('counts the products the picks touch, designs of one product once', () => {
    expect(rules.productCount(DRAFT.picks)).toBe(2);
    expect(rules.productCount([])).toBe(0);
    expect(rules.isWhole(DRAFT.picks, 'p1')).toBe(true);
    expect(rules.isWhole(DRAFT.picks, 'p2')).toBe(false);
    expect(rules.designsPicked(DRAFT.picks, 'p2')).toBe(2);
  });

  it('ticks a product whole, and unticks it with any designs of it', () => {
    expect(rules.toggleProduct(DRAFT.picks, 'p3')).toEqual([
      ...DRAFT.picks,
      { productId: 'p3', designId: null },
    ]);
    expect(rules.toggleProduct(DRAFT.picks, 'p2')).toEqual([{ productId: 'p1', designId: null }]);
    expect(rules.toggleProduct(DRAFT.picks, 'p1')).toEqual(DRAFT.picks.slice(1));
  });

  it('is ready with a name, a cut in range and a product', () => {
    expect(rules.draftReady(DRAFT)).toBe(true);
    expect(rules.draftReady({ ...DRAFT, name: '  ' })).toBe(false);
    expect(rules.draftReady({ ...DRAFT, name: 'x'.repeat(61) })).toBe(false);
    expect(rules.draftReady({ ...DRAFT, amount: '95' })).toBe(false);
    expect(rules.draftReady({ ...DRAFT, picks: [] })).toBe(false);
  });

  it('sends the trimmed name, the cut and the picks; a new offer says whether it starts now', () => {
    const items = DRAFT.picks;
    expect(rules.updateBody(DRAFT)).toEqual({
      name: 'শীতের সেল',
      cut: { kind: 'percent', amount: 20 },
      items,
    });
    expect(rules.createBody({ ...DRAFT, kind: 'taka', amount: '300' }, false)).toEqual({
      name: 'শীতের সেল',
      cut: { kind: 'taka', amount: 300 },
      items,
      start: false,
    });
    expect(rules.createBody(DRAFT, true).start).toBe(true);
    expect(rules.picksOf([item(), item({ productId: 'p2', designId: 'd1' })])).toEqual([
      { productId: 'p1', designId: null },
      { productId: 'p2', designId: 'd1' },
    ]);
  });

  it('stops the start for a product the cut takes below ৳1, or one another offer holds', () => {
    expect(
      rules.blockersOf([
        item(),
        item({ productId: 'p2', name: 'ওড়না', belowOne: true }),
        item({ productId: 'p2', designId: 'd2', name: 'ওড়না', belowOne: true }),
        item({ productId: 'p3', name: 'শাড়ি', heldBy: { offerId: 'o2', name: 'পূজা অফার' } }),
      ]),
    ).toEqual({ low: ['ওড়না'], held: ['শাড়ি'] });
  });

  it("offers the foot's buttons by state", () => {
    expect(rules.footOf(null)).toEqual(['startLater', 'start']);
    expect(rules.footOf('waiting')).toEqual(['save', 'start']);
    expect(rules.footOf('running')).toEqual(['save']);
    expect(rules.footOf('ended')).toEqual(['runAgain']);
    // QD-09: with a start time set, a new or waiting offer is only saved; it starts by itself.
    expect(rules.footOf(null, true)).toEqual(['saveOffer']);
    expect(rules.footOf('waiting', true)).toEqual(['saveOffer']);
    expect(rules.footOf('running', true)).toEqual(['save']);
  });

  it("links the offer's page on the shop's host", () => {
    expect(rules.offerLink('megh.lytro.app', 'eid-2026')).toBe(
      'https://megh.lytro.app/offers/eid-2026',
    );
  });
});

describe('an offer time as the seller reads it (QD-10)', () => {
  it('reads a 24-hour time on a 12-hour clock, the part of the day first in Bangla', () => {
    expect(rules.timeText('23:59', false)).toBe('রাত 11:59');
    expect(rules.timeText('00:00', false)).toBe('রাত 12:00');
    expect(rules.timeText('10:00', false)).toBe('সকাল 10:00');
    expect(rules.timeText('12:00', false)).toBe('দুপুর 12:00');
    expect(rules.timeText('17:05', false)).toBe('বিকাল 5:05');
  });

  it('reads am and pm in English', () => {
    expect(rules.timeText('23:59', true)).toBe('11:59 pm');
    expect(rules.timeText('00:00', true)).toBe('12:00 am');
    expect(rules.timeText('12:00', true)).toBe('12:00 pm');
  });
});
