import { describe, expect, it } from 'vitest';
import { OrderSource, TenantState } from '@lytronix/validators';
import { orderPlacedText } from '../src/modules/notifications/notification-words';
import { quotaGrows } from '../src/modules/orders/services/quota-locks';

// OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22): the pure rules of orders past a plan's quota -- when a plan
// change opens the orders locked past the old one's (OQ-7), and what a locked order's notice says (OQ-11).
describe('OQ-7: a plan change that gives a bigger quota', () => {
  const basic = { orders_handled_monthly: 5 };
  const starter = { orders_handled_monthly: 300 };

  it('the first plan after a trial always does, whatever its quota', () => {
    const trial = { state: TenantState.Trial, planLimits: { orders_total: 5 } };
    expect(quotaGrows(trial, { planLimits: basic })).toBe(true);
    expect(quotaGrows(trial, { planLimits: { orders_handled_monthly: 1 } })).toBe(true);
  });

  it('a plan with more orders a month does (Basic 5 -> Starter 300), and unlimited is more than any', () => {
    const on = { state: TenantState.Active, planLimits: basic };
    expect(quotaGrows(on, { planLimits: starter })).toBe(true);
    expect(quotaGrows(on, { planLimits: { orders_handled_monthly: null } })).toBe(true);
    // A plan that sets no monthly quota has none (PLN-19: unset is unlimited).
    expect(quotaGrows(on, { planLimits: {} })).toBe(true);
  });

  it('a renewal of the same plan, a smaller plan, or a shop that had no quota never does', () => {
    expect(
      quotaGrows({ state: TenantState.Active, planLimits: basic }, { planLimits: basic }),
    ).toBe(false);
    expect(
      quotaGrows({ state: TenantState.Active, planLimits: starter }, { planLimits: basic }),
    ).toBe(false);
    expect(
      quotaGrows(
        { state: TenantState.Active, planLimits: { orders_handled_monthly: null } },
        { planLimits: starter },
      ),
    ).toBe(false);
    expect(
      quotaGrows({ state: TenantState.Grace, planLimits: null }, { planLimits: starter }),
    ).toBe(false);
  });
});

describe("OQ-11: a locked order's notice", () => {
  const order = {
    orderNumber: '261031-0006',
    customerName: null,
    grandTotal: '1250.00',
    source: OrderSource.Storefront,
  };
  const district = { bn: 'ঢাকা', en: 'Dhaka' };

  it("past the month's quota says so, with no name, phone or unlock price", () => {
    const text = orderPlacedText({ ...order, locked: { district, fee: '10.00', quota: 'month' } });
    expect(text.bn.title).toBe('নতুন অর্ডার 261031-0006');
    expect(text.bn.body.endsWith(' · লক করা, এই মাসের কোটা শেষ')).toBe(true);
    expect(text.en.body.endsWith(" · Locked, this month's quota is used up")).toBe(true);
    expect(text.bn.body).not.toContain('খুলতে');
    expect(text.en.body).not.toContain('TK to open');
  });

  it("past a trial's orders says the trial's are used up", () => {
    const text = orderPlacedText({ ...order, locked: { district, fee: '10.00', quota: 'trial' } });
    expect(text.bn.body.endsWith(' · লক করা, ট্রায়ালের অর্ডার শেষ')).toBe(true);
    expect(text.en.body.endsWith(" · Locked, the trial's orders are used up")).toBe(true);
  });

  it("a pay-as-you-go lock keeps its opening price, and the quota's words come before a stock note", () => {
    const payg = orderPlacedText({ ...order, locked: { district, fee: '7.00', quota: null } });
    expect(payg.bn.body.endsWith(' · খুলতে ৳7')).toBe(true);
    const short = orderPlacedText({
      ...order,
      locked: { district, fee: '10.00', quota: 'month' },
      short: true,
    });
    expect(short.bn.body.endsWith(' · লক করা, এই মাসের কোটা শেষ · স্টক কম')).toBe(true);
  });
});
