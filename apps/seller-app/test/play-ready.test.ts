import { describe, expect, it } from 'vitest';
import { deletionDay, shopsLine } from '../src/account/deletion-rules';
import { planCardOf, playPlanCardOf, type PlanCardInput } from '../src/billing/rules';
import { sellsIn } from '../src/channel';

// PLAY-RELEASE-PLAN §2 (the owner's "Status only"): the Play build's money words never sell, and §1's deletion words.
const BUY_WORDS = /টপ-আপ|কিনুন|রিনিউ করুন|আপগ্রেড|পেমেন্ট করুন|প্ল্যান নিন|প্ল্যান দেখুন|৳/;
const NOW = new Date('2026-12-15T06:00:00.000Z');

function input(state: string, periodEnd: string | null): PlanCardInput {
  return {
    state,
    planName: 'বেসিক',
    periodEnd,
    lapseStages: null,
    onTrialPlan: state === 'trial',
    prepaid: '17.95',
    renewal: '149',
    cheapest: { name: 'বেসিক', price: '149' },
  };
}

describe('the Play build (PL-06 to PL-08)', () => {
  it('only the download sells', () => {
    expect(sellsIn('direct')).toBe(true);
    expect(sellsIn('play')).toBe(false);
  });

  it.each([
    ['trial', '2026-12-17T18:00:00.000Z'],
    ['active', '2026-12-17T18:00:00.000Z'],
    ['grace', '2026-12-13T18:00:00.000Z'],
    ['read_only', '2026-12-01T18:00:00.000Z'],
  ])('a %s card states the date and what follows, never a price or a buy', (state, end) => {
    const direct = planCardOf(input(state, end), NOW);
    const play = playPlanCardOf(input(state, end), NOW);
    expect(direct).not.toBeNull();
    expect(play).not.toBeNull();
    expect(`${play?.title ?? ''} ${play?.body ?? ''} ${play?.button ?? ''}`).not.toMatch(BUY_WORDS);
    expect(['none', 'support']).toContain(play?.action);
  });

  it('a stuck shop gets Lytro support, one still running gets no button (decision 5)', () => {
    expect(playPlanCardOf(input('read_only', '2026-12-01T18:00:00.000Z'), NOW)?.button).toBe(
      'লিট্রো সাপোর্টে যোগাযোগ করুন',
    );
    expect(playPlanCardOf(input('trial', '2026-12-17T18:00:00.000Z'), NOW)?.button).toBe('');
  });
});

describe('the deletion words (DL-03 to DL-08)', () => {
  it('names the day in Dhaka', () => {
    expect(deletionDay('2026-12-21T19:00:00.000Z')).toBe('22 ডিসেম্বর');
  });

  it('joins the shops in one line', () => {
    expect(shopsLine([{ name: 'মেঘ ফ্যাশন' }, { name: 'রুমানা কালেকশন' }])).toBe(
      'মেঘ ফ্যাশন আর রুমানা কালেকশন',
    );
  });
});
