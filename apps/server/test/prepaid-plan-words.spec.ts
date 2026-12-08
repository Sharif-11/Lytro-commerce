import { InvoiceKind } from '@lytronix/validators';
import { describe, expect, it } from 'vitest';
import {
  prepaidCancelledWords,
  renewalReminderWords,
  trialEndingWords,
} from '../src/modules/billing/services/billing-notice-words';
import { unusedPlanValue } from '../src/modules/billing/services/plan-credit';
import type { InvoiceRecord } from '../src/modules/payments/types/invoice';

// PREPAID-PLAN PP-16, PP-17, §7 and §5.1: the reminders name the prepaid credits a lapse cancels; the trial's warnings say to
// choose a plan; an upgrade's credit for unused time counts only the fee part of a plan payment.
describe('prepaid plan wordings', () => {
  it('PP-16: a renewal reminder names the credits a lapse would cancel, and leaves the line out at 0', () => {
    expect(renewalReminderWords(7, '17.95').bn.body).toContain(
      'রিনিউ না করলে 1,795 ক্রেডিট বাতিল হবে।',
    );
    expect(renewalReminderWords(null, '17.95').en.body).toContain(
      '1,795 credits will be cancelled',
    );
    expect(renewalReminderWords(7, '0').bn.body).not.toContain('ক্রেডিট');
  });

  it('PP-17: the cancel notice says how many prepaid credits went, and that top-ups stay', () => {
    const words = prepaidCancelledWords('17.95');
    expect(words.bn.body).toContain('1,795 ক্রেডিট প্রিপেইড ক্রেডিট বাতিল হয়েছে');
    expect(words.en.body).toContain('topped-up credits stay');
  });

  it('§7: the trial warnings say to choose a plan, never pay-as-you-go', () => {
    expect(trialEndingWords(5).bn.body).toBe(
      '5 দিন পর ট্রায়াল শেষ হবে। শপ চালু রাখতে একটা প্ল্যান নিন।',
    );
    expect(trialEndingWords(1).en.body).not.toMatch(/pay-as-you-go|top up/i);
  });
});

describe('upgrade credit for unused time (§5.1)', () => {
  const now = new Date('2026-12-16T00:00:00Z');
  const invoice = (amount: string, prepaidCredit: string): InvoiceRecord =>
    ({
      id: 'i1',
      number: 1,
      kind: InvoiceKind.Purchase,
      amount,
      creditAmount: '0',
      prepaidCredit,
      periodStart: new Date('2026-12-01T00:00:00Z'),
      periodEnd: new Date('2026-12-31T00:00:00Z'),
      reversesInvoiceId: null,
    }) as unknown as InvoiceRecord;

  it('counts only the fee part of a Basic payment, the credits having been given already', () => {
    // ৳149 = ৳99 fee + ৳50 credits; 15 of 30 days left: half the ৳99 fee, not half of ৳149.
    expect(unusedPlanValue([invoice('149.00', '50.00')], now)).toBe(50);
    expect(unusedPlanValue([invoice('149.00', '0.00')], now)).toBe(75);
  });
});
