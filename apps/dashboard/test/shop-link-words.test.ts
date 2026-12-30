import { describe, expect, it } from 'vitest';
import type { ShopLinkCheck } from '@lytronix/validators';
import {
  linkToAsk,
  mayChangeNow,
  mayTake,
  nameFollowOf,
  nameSaveOf,
  verdictOf,
  type NameFollowInput,
} from '../src/views/settings/shop-link-words';

// SHOP-LINK-CHANGE-DESIGN §5: every case of the link box and of the line under a new shop name, as the dashboard reads
// them. The example is the sketch's: মেঘ ফ্যাশন, whose link meghfashion981-gmail-com becomes megh-fashion.

const NOW = 'meghfashion981-gmail-com';
const check = (
  state: ShopLinkCheck['state'],
  slug: string | null,
  suggestion: string | null = null,
) => ({
  state,
  slug,
  suggestion,
});

describe('what a typed name is asked about (SLC-7, SLC-8)', () => {
  it('is the link the name makes, when it is not the link now', () => {
    expect(linkToAsk('Megh Fashion', NOW)).toBe('megh-fashion');
    expect(linkToAsk('মেঘ ফ্যাশন', NOW)).toBe('megh-fashion');
    expect(linkToAsk('https://megh.lytro.app/p/shirt', NOW)).toBe('megh');
  });

  it('is nothing for what the box answers alone', () => {
    for (const typed of ['', '   ', 'mf', '★★★', 'meghfashion981@gmail.com', 'facebook.com/megh']) {
      expect(linkToAsk(typed, NOW), typed).toBeNull();
    }
    expect(linkToAsk('meghfashion981 gmail com', NOW)).toBeNull();
  });
});

describe('the line under a "লিংকের নাম" box (SLC-7)', () => {
  const settled = (typed: string, answer?: ShopLinkCheck) => verdictOf(typed, typed, NOW, answer);

  it('says nothing while the box is empty, and waits while it is being typed or asked', () => {
    expect(settled('')).toEqual({ state: 'empty' });
    expect(verdictOf('Megh Fashion', 'Megh Fashio', NOW, undefined)).toEqual({ state: 'pending' });
    expect(settled('Megh Fashion')).toEqual({ state: 'pending' });
    // An answer about another name is not this one's.
    expect(settled('Megh Fashion', check('free', 'megh'))).toEqual({ state: 'pending' });
  });

  it('answers the shapes that make no link at once: too short, nothing to make one from, an email or a web address', () => {
    expect(settled('mf')).toEqual({ state: 'short', slug: null, suggestion: null });
    expect(settled('★★★')).toEqual({ state: 'none', slug: null, suggestion: null });
    expect(settled('meghfashion981@gmail.com')).toEqual({
      state: 'email',
      slug: null,
      suggestion: null,
    });
    expect(settled('www.facebook.com/megh')).toEqual({
      state: 'email',
      slug: null,
      suggestion: null,
    });
  });

  it('knows the link the shop has now without asking', () => {
    expect(settled('meghfashion981 gmail com')).toEqual({
      state: 'same',
      slug: NOW,
      suggestion: null,
    });
  });

  it('carries the server’s verdict: free, the shop’s own old link, taken with one suggestion, reserved', () => {
    expect(settled('Megh Fashion', check('free', 'megh-fashion'))).toEqual(
      check('free', 'megh-fashion'),
    );
    expect(settled('Megh', check('taken', 'megh', 'megh-2'))).toEqual(
      check('taken', 'megh', 'megh-2'),
    );
    expect(settled('support', check('reserved', 'support'))).toEqual(check('reserved', 'support'));
    expect(settled('megh-fashion', check('own_old', 'megh-fashion'))).toEqual(
      check('own_old', 'megh-fashion'),
    );
  });

  it('lets Save go for a free link or the shop’s own old one only', () => {
    expect(mayTake(check('free', 'megh-fashion'))).toBe(true);
    expect(mayTake(check('own_old', 'megh-fashion'))).toBe(true);
    for (const state of ['same', 'taken', 'reserved', 'email', 'none', 'short'] as const) {
      expect(mayTake(check(state, state === 'same' ? NOW : null)), state).toBe(false);
    }
    expect(mayTake({ state: 'pending' })).toBe(false);
    expect(mayTake({ state: 'empty' })).toBe(false);
  });

  it('may change now only outside the wait (SLC-6)', () => {
    expect(mayChangeNow(null)).toBe(true);
    expect(mayChangeNow('2027-03-29')).toBe(false);
  });
});

describe('the link a new shop name takes along (SLC-19)', () => {
  const input = (given: Partial<NameFollowInput>): NameFollowInput => ({
    owner: true,
    savedName: 'মেঘ ফ্যাশন',
    name: 'মেঘ ফ্যাশন হাউস',
    settled: given.name ?? 'মেঘ ফ্যাশন হাউস',
    current: NOW,
    nextChangeOn: null,
    check: undefined,
    ...given,
  });

  it('shows nothing to staff, for the name as saved, an empty name, or a name that makes the link now', () => {
    expect(nameFollowOf(input({ owner: false }))).toEqual({ kind: 'none' });
    expect(nameFollowOf(input({ name: 'মেঘ ফ্যাশন' }))).toEqual({ kind: 'none' });
    expect(nameFollowOf(input({ name: ' মেঘ ফ্যাশন ' }))).toEqual({ kind: 'none' });
    expect(nameFollowOf(input({ name: '' }))).toEqual({ kind: 'none' });
    expect(nameFollowOf(input({ name: 'Meghfashion981 Gmail Com' }))).toEqual({ kind: 'none' });
  });

  it('says the link changes too when the name’s link is free, or is the shop’s own old one', () => {
    expect(nameFollowOf(input({ check: check('free', 'megh-fashion-house') }))).toEqual({
      kind: 'line',
      slug: 'megh-fashion-house',
    });
    expect(
      nameFollowOf(input({ name: 'Megh Fashion', check: check('own_old', 'megh-fashion') })),
    ).toEqual({ kind: 'line', slug: 'megh-fashion' });
  });

  it('waits while the name is typed or asked about', () => {
    expect(nameFollowOf(input({ settled: 'মেঘ ফ্যাশন হা' }))).toEqual({ kind: 'pending' });
    expect(nameFollowOf(input({}))).toEqual({ kind: 'pending' });
  });

  it('warns when the link can’t be taken, with the one suggestion the server gave', () => {
    expect(nameFollowOf(input({ name: 'মেঘ', check: check('taken', 'megh', 'megh-2') }))).toEqual({
      kind: 'warn',
      state: 'taken',
      suggestion: 'megh-2',
    });
    expect(nameFollowOf(input({ name: 'Support', check: check('reserved', 'support') }))).toEqual({
      kind: 'warn',
      state: 'reserved',
      suggestion: null,
    });
    // Nothing to make a link from, too short, an email: no suggestion, without asking.
    expect(nameFollowOf(input({ name: '★★★' }))).toEqual({
      kind: 'warn',
      state: 'none',
      suggestion: null,
    });
    expect(nameFollowOf(input({ name: 'mf' }))).toEqual({
      kind: 'warn',
      state: 'short',
      suggestion: null,
    });
    expect(nameFollowOf(input({ name: 'megh@gmail.com' }))).toEqual({
      kind: 'warn',
      state: 'email',
      suggestion: null,
    });
  });

  it('says the link won’t change inside the wait, whatever the name makes', () => {
    expect(nameFollowOf(input({ nextChangeOn: '2027-03-29' }))).toEqual({
      kind: 'wait',
      nextChangeOn: '2027-03-29',
    });
    expect(nameFollowOf(input({ name: '★★★', nextChangeOn: '2027-03-29' }))).toEqual({
      kind: 'wait',
      nextChangeOn: '2027-03-29',
    });
  });

  it('shows nothing when the server says the link is the one now', () => {
    expect(nameFollowOf(input({ check: check('same', 'megh-fashion-house') }))).toEqual({
      kind: 'none',
    });
  });
});

describe('the page’s one Save with a new name (SLC-19, Q9: nothing preselected)', () => {
  const empty = { state: 'empty' } as const;
  const line = { kind: 'line', slug: 'megh-fashion-house' } as const;
  const taken = { kind: 'warn', state: 'taken', suggestion: 'megh-2' } as const;

  it('saves the name alone when nothing about the link shows, and inside the wait', () => {
    expect(nameSaveOf({ kind: 'none' }, false, empty)).toEqual({ ready: true });
    expect(nameSaveOf({ kind: 'wait', nextChangeOn: '2027-03-29' }, false, empty)).toEqual({
      ready: true,
    });
  });

  it('takes a free link along unless the current one is kept', () => {
    expect(nameSaveOf(line, false, empty)).toEqual({ ready: true, address: 'megh-fashion-house' });
    expect(nameSaveOf(line, true, empty)).toEqual({ ready: true });
  });

  it('stays off for a link that can’t be taken until one is picked, typed free, or the current one kept', () => {
    expect(nameSaveOf(taken, false, empty)).toEqual({ ready: false });
    expect(nameSaveOf(taken, false, check('taken', 'megh', 'megh-2'))).toEqual({ ready: false });
    expect(nameSaveOf(taken, false, { state: 'pending' })).toEqual({ ready: false });
    expect(nameSaveOf(taken, false, check('free', 'megh-bd'))).toEqual({
      ready: true,
      address: 'megh-bd',
    });
    expect(nameSaveOf(taken, false, check('free', 'megh-2'))).toEqual({
      ready: true,
      address: 'megh-2',
    });
    expect(nameSaveOf(taken, true, check('free', 'megh-bd'))).toEqual({ ready: true });
  });

  it('waits while the name is asked about', () => {
    expect(nameSaveOf({ kind: 'pending' }, true, empty)).toEqual({ ready: false });
  });
});
