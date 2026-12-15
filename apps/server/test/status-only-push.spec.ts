import { describe, expect, it } from 'vitest';
import { statusOnlyPush } from '../src/modules/notifications/services/status-only-push';

// PLAY-RELEASE-PLAN decision 11: the phones' push states the position and never asks to pay.
const base = { title: 'প্ল্যান', url: '/megh/plan', tag: 'billing', id: null };

describe('statusOnlyPush', () => {
  it('drops the sentence that asks to renew, keeps the rest', () => {
    const push = statusOnlyPush({
      ...base,
      body: '3 দিন পর আপনার প্ল্যান রিনিউ হবে। কোনো বাধা এড়াতে এখনই রিনিউ করুন। রিনিউ না করলে 1,795 ক্রেডিট বাতিল হবে।',
    });
    expect(push.body).toBe(
      '3 দিন পর আপনার প্ল্যান রিনিউ হবে। রিনিউ না করলে 1,795 ক্রেডিট বাতিল হবে।',
    );
  });

  it('drops English asks too, and leaves a push that asks nothing as it was', () => {
    expect(
      statusOnlyPush({ ...base, body: 'Your plan ends in 3 days. Renew now to keep selling.' })
        .body,
    ).toBe('Your plan ends in 3 days.');
    const order = { ...base, body: 'রুমানা আক্তার · ৳1,320 · চিকনকারি কুর্তি' };
    expect(statusOnlyPush(order)).toBe(order);
  });
});
