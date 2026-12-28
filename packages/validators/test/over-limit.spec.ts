import { describe, expect, it } from 'vitest';
import {
  allowanceOf,
  creditsOf,
  extraMbOf,
  extraOf,
  heldMbOf,
  keptOnSwitch,
  OVER_LIMIT_KEYS,
  OVER_LIMIT_MB_BYTES,
  overLimitFee,
  overLimitPayment,
  rateTimes,
  heldLimitsOf,
  storageOverMb,
  withKept,
} from '../src';

// OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22, decision 23 2026-12-23): the shared figures past a plan's
// limits -- the MB an upload costs, the renewal fee and how it is paid -- that the server charges and the screens show.
const MB = OVER_LIMIT_MB_BYTES;
/** The console's rates as migration 0175 seeds them, in taka: a product 250 credits, an MB 50, a seat 4,900. */
const RATES = { product: '2.50', mb: '0.50', seat: '49.00' };
/** The current Basic (decision 15): 10 products, 50 MB, 1 seat (the owner counted). */
const BASIC = { products: 10, storageMb: 50, seats: 1 };

describe('OQ-S1: the whole MB an upload past the storage costs', () => {
  it('49.5 of 50 MB used + a 2 MB photo: 1.5 MB over -> 2 MB -> 100 credits', () => {
    const mb = storageOverMb(49.5 * MB, 2 * MB, 50);
    expect(mb).toBe(2);
    expect(creditsOf(rateTimes(RATES.mb, mb))).toBe(100);
  });

  it('a 0.3 MB photo wholly over -> 1 MB -> 50 credits', () => {
    const mb = storageOverMb(50 * MB, 0.3 * MB, 50);
    expect(mb).toBe(1);
    expect(creditsOf(rateTimes(RATES.mb, mb))).toBe(50);
  });

  it('counts only the part past the limit, never the part that fits', () => {
    // 45 MB used + 7 MB: 2 MB over, not 7.
    expect(storageOverMb(45 * MB, 7 * MB, 50)).toBe(2);
    // Already 80 MB over: the whole 3 MB upload is over.
    expect(storageOverMb(130 * MB, 3 * MB, 50)).toBe(3);
  });

  it('a file that fits, lands exactly on the limit, an empty upload or unlimited storage costs nothing', () => {
    expect(storageOverMb(10 * MB, 5 * MB, 50)).toBe(0);
    expect(storageOverMb(48 * MB, 2 * MB, 50)).toBe(0);
    expect(storageOverMb(60 * MB, 0, 50)).toBe(0);
    expect(storageOverMb(5000 * MB, 9 * MB, null)).toBe(0);
  });

  it('one byte over is a whole MB', () => {
    expect(storageOverMb(50 * MB, 1, 50)).toBe(1);
  });
});

describe('OQ-D2: what a shop holds past a limit', () => {
  it('MB past a storage limit, rounded up; nothing when it fits or is unlimited', () => {
    expect(extraMbOf(80 * MB, 50)).toBe(30);
    expect(extraMbOf(50 * MB + 1, 50)).toBe(1);
    expect(extraMbOf(50 * MB, 50)).toBe(0);
    expect(extraMbOf(10 * MB, 50)).toBe(0);
    expect(extraMbOf(10_000 * MB, null)).toBe(0);
  });

  it('a count past a limit; nothing when it fits or is unlimited', () => {
    expect(extraOf(15, 10)).toBe(5);
    expect(extraOf(10, 10)).toBe(0);
    expect(extraOf(3, 10)).toBe(0);
    expect(extraOf(900, null)).toBe(0);
  });

  it('a rate x a count, kept to the paisa', () => {
    expect(rateTimes('2.50', 5)).toBe('12.50');
    expect(rateTimes(0.5, 30)).toBe('15.00');
    expect(rateTimes('49.00', 0)).toBe('0.00');
  });
});

describe('OQ-D2, OQ-D7, RF-1, decision 22: the fee for what is held past a plan', () => {
  it("the owner's example: 5 products and 30 MB past Basic -> 1,250 + 1,500 = 2,750 credits a month", () => {
    const fee = overLimitFee({ products: 15, storageBytes: 80 * MB, seats: 1 }, BASIC, RATES);
    expect(fee).toEqual({
      months: 1,
      lines: [
        { key: 'products', extra: 5, amount: '12.50' },
        { key: 'storage_mb', extra: 30, amount: '15.00' },
      ],
      total: '27.50',
    });
    expect(creditsOf(fee.total)).toBe(2750);
  });

  it('OQ-D7: a 3-month term is the fee x 3, counted once (3,750 and 4,500 credits)', () => {
    const fee = overLimitFee({ products: 15, storageBytes: 80 * MB, seats: 1 }, BASIC, RATES, 3);
    expect(fee.months).toBe(3);
    expect(fee.lines.map((line) => [line.key, line.extra, creditsOf(line.amount)])).toEqual([
      ['products', 5, 3750],
      ['storage_mb', 30, 4500],
    ]);
    expect(fee.total).toBe('82.50');
  });

  it('OQ-D12: a staff seat past the plan is 4,900 credits; the lines follow OVER_LIMIT_KEYS', () => {
    const fee = overLimitFee({ products: 11, storageBytes: 51 * MB, seats: 2 }, BASIC, RATES);
    expect(fee.lines.map((line) => line.key)).toEqual([...OVER_LIMIT_KEYS]);
    expect(fee.lines[2]).toEqual({ key: 'staff', extra: 1, amount: '49.00' });
    expect(fee.total).toBe('52.00');
  });

  it('only the lines that apply: a line that fits is left out, and so is a fit shop (no fee)', () => {
    const half = overLimitFee({ products: 10, storageBytes: 80 * MB, seats: 1 }, BASIC, RATES);
    expect(half.lines).toEqual([{ key: 'storage_mb', extra: 30, amount: '15.00' }]);
    const fits = overLimitFee({ products: 4, storageBytes: 2 * MB, seats: 1 }, BASIC, RATES);
    expect(fits).toEqual({ months: 1, lines: [], total: '0.00' });
  });

  it('an unlimited limit (Pro) has no line, and a rate set to nothing charges nothing', () => {
    const pro = overLimitFee(
      { products: 5000, storageBytes: 80 * MB, seats: 1 },
      { products: null, storageMb: 50, seats: null },
      RATES,
    );
    expect(pro.lines.map((line) => line.key)).toEqual(['storage_mb']);
    const free = overLimitFee({ products: 15, storageBytes: 80 * MB, seats: 3 }, BASIC, {
      product: '0',
      mb: 0,
      seat: '0.00',
    });
    expect(free).toEqual({ months: 1, lines: [], total: '0.00' });
  });
});

describe('OQ-D4, OQ-D5, RF-4 (decision 23): how the fee is paid', () => {
  it('credits that cover it pay it; the payment is the plan price alone', () => {
    expect(overLimitPayment('27.50', '43.50')).toEqual({ fromCredits: true, payTaka: '0.00' });
  });

  it('credits that cover it exactly pay it (the balance goes to 0)', () => {
    expect(overLimitPayment('27.50', '27.50')).toEqual({ fromCredits: true, payTaka: '0.00' });
  });

  it('short of credits: the whole fee joins the one payment, rounded up to a taka -- 149 + 27.50 -> 177', () => {
    const paid = overLimitPayment('27.50', '12.40');
    expect(paid).toEqual({ fromCredits: false, payTaka: '28.00' });
    expect(149 + Number(paid.payTaka)).toBe(177);
  });

  it('credits that cover part of it are never split: the whole fee goes into the payment', () => {
    expect(overLimitPayment('27.50', '27.49').payTaka).toBe('28.00');
    expect(overLimitPayment('27.50', '0').payTaka).toBe('28.00');
  });

  it('OQ-D7: a 3-month term short of credits: 420 + 82.50 -> 503', () => {
    const fee = overLimitFee({ products: 15, storageBytes: 80 * MB, seats: 1 }, BASIC, RATES, 3);
    const paid = overLimitPayment(fee.total, '12.40');
    expect(paid.payTaka).toBe('83.00');
    expect(420 + Number(paid.payTaka)).toBe(503);
  });

  it('a fee already a whole taka is not rounded, and nothing to pay is nothing', () => {
    expect(overLimitPayment('49.00', '0').payTaka).toBe('49.00');
    expect(overLimitPayment('0.00', '0')).toEqual({ fromCredits: true, payTaka: '0.00' });
  });

  it('a few paisa past a taka still rounds up to the next', () => {
    expect(overLimitPayment('0.50', '0.10').payTaka).toBe('1.00');
    expect(overLimitPayment('15.01', '0').payTaka).toBe('16.00');
  });
});

describe('OQ-D11: a limit the operator lowered leaves each shop what it held', () => {
  it('lowered below what the shop holds, it keeps what it holds past the new limit', () => {
    // Basic's 10 products made 8: a shop with 10 keeps 2 past the 8.
    expect(keptOnSwitch(10, 0, 8, 10)).toBe(2);
    // Holding fewer than the new limit, nothing is kept.
    expect(keptOnSwitch(10, 0, 8, 6)).toBe(0);
    // Unlimited made 10: all it holds past the 10.
    expect(keptOnSwitch(null, 0, 10, 50)).toBe(40);
    // Made unlimited, nothing is kept: there is no limit to keep past.
    expect(keptOnSwitch(10, 2, null, 12)).toBe(0);
  });

  it('a shop already past the old limit keeps only what the old limit held free, never its paid extra', () => {
    // 15 on the old 10 (5 paid as extra), lowered to 8: it keeps 2, so its 5 extra stay extra.
    expect(keptOnSwitch(10, 0, 8, 15)).toBe(2);
    // It kept 3 past an earlier 10 (13 free); a later version of 9 keeps it to 13 free, 4 past the 9.
    expect(keptOnSwitch(10, 3, 9, 20)).toBe(4);
    // A raise past what it holds keeps nothing.
    expect(keptOnSwitch(8, 2, 12, 10)).toBe(0);
  });

  it('the allowance never grows and deleting lowers it, down to the limit; unlimited stays unlimited', () => {
    expect(allowanceOf(8, 2, 10)).toBe(10);
    expect(allowanceOf(8, 2, 30)).toBe(10);
    expect(allowanceOf(8, 2, 9)).toBe(9);
    expect(allowanceOf(8, 2, 3)).toBe(8);
    expect(allowanceOf(8, 0, 30)).toBe(8);
    expect(allowanceOf(null, 2, 30)).toBeNull();
  });

  it('stored bytes count as whole MB, rounded up', () => {
    expect(heldMbOf(0)).toBe(0);
    expect(heldMbOf(1)).toBe(1);
    expect(heldMbOf(52 * MB)).toBe(52);
    expect(heldMbOf(52 * MB + 1)).toBe(53);
  });

  it('what is kept lies on top of the limits, after the add-ons; unlimited and the keys kept nothing past stay', () => {
    expect(
      withKept({ products: 508, storage_mb: 50, staff: null }, { products: 1, staff: 2 }),
    ).toEqual({
      products: 509,
      storage_mb: 50,
      staff: null,
    });
    const limits = { products: 10 };
    expect(withKept(limits, {})).toBe(limits);
    expect(withKept(limits, { products: 0 })).toBe(limits);
  });

  it('the limits a shop is held to now: what it keeps, lowered to what it holds', () => {
    const limits = { products: 8, storage_mb: 50, staff: 1 };
    expect(
      heldLimitsOf(
        limits,
        { products: 2, storage_mb: 3 },
        { products: 9, storage_mb: 60, staff: 3 },
      ),
    ).toEqual({ products: 9, storage_mb: 53, staff: 1 });
    expect(heldLimitsOf(limits, {}, { products: 20, storage_mb: 60, staff: 3 })).toBe(limits);
  });
});
