import { describe, expect, it, vi } from 'vitest';

// The plan pill on Home (C-11, C-11b; the owner 2026-12-12): which look and which words, case by case.
vi.mock('../src/i18n', () => ({ currentLanguage: () => 'bn' }));

const { planPillOf } = await import('../src/billing/rules');
const { hw } = await import('../src/hub/words');

const NOW = new Date('2026-12-13T10:00:00+06:00');
const shop = (state: string, planName: string | null, periodEnd: string | null = null) => ({
  state,
  planName,
  periodEnd,
});

describe('the plan pill', () => {
  it('has none while the shop is not known', () => {
    expect(planPillOf(null, NOW)).toBeNull();
  });

  it('counts a trial in whole days, and says today on its last calendar day', () => {
    expect(planPillOf(shop('trial', 'Trial', '2026-12-15T10:00:00+06:00'), NOW)).toEqual({
      kind: 'trial',
      name: 'Trial',
      days: 2,
    });
    expect(planPillOf(shop('trial', 'Trial', '2026-12-14T09:00:00+06:00'), NOW)?.days).toBe(1);
    expect(planPillOf(shop('trial', 'Trial', '2026-12-13T22:00:00+06:00'), NOW)?.days).toBe(0);
    expect(planPillOf(shop('trial', null, null), NOW)).toEqual({
      kind: 'trial',
      name: '',
      days: 0,
    });
  });

  it('gives Basic, Starter, Growth and Pro their own looks by name, in either language and any case', () => {
    expect(planPillOf(shop('active', 'Basic'), NOW)?.kind).toBe('basic');
    expect(planPillOf(shop('active', 'starter'), NOW)?.kind).toBe('starter');
    expect(planPillOf(shop('active', ' Growth '), NOW)).toEqual({
      kind: 'growth',
      name: 'Growth',
      days: 0,
    });
    expect(planPillOf(shop('active', 'PRO'), NOW)?.kind).toBe('pro');
    expect(planPillOf(shop('active', 'বেসিক'), NOW)?.kind).toBe('basic');
    expect(planPillOf(shop('active', 'প্রো'), NOW)?.kind).toBe('pro');
  });

  it('gives any other plan the plain look with its own name', () => {
    expect(planPillOf(shop('active', 'Pilot'), NOW)).toEqual({
      kind: 'other',
      name: 'Pilot',
      days: 0,
    });
    expect(planPillOf(shop('active', 'Lytronix'), NOW)?.kind).toBe('other');
  });

  it('shows a lapsed shop as expired, whatever its plan', () => {
    for (const state of ['grace', 'read_only', 'locked'])
      expect(planPillOf(shop(state, 'Growth'), NOW)?.kind).toBe('ended');
  });

  it('has none for a paid shop with no plan name yet', () => {
    expect(planPillOf(shop('active', null), NOW)).toBeNull();
    expect(planPillOf(shop('active', '  '), NOW)).toBeNull();
  });

  it('says the trial and the lapse in the words of the sketch', () => {
    expect(hw('planTrialDays', { count: 2 })).toBe('ফ্রি ট্রায়াল · 2 দিন বাকি');
    expect(hw('planTrialToday')).toBe('ফ্রি ট্রায়াল · আজ শেষ');
    expect(hw('planEnded')).toBe('মেয়াদ শেষ');
  });
});
