import { describe, expect, it } from 'vitest';
import type { OperatorShopLinkCheck } from '@lytronix/validators';
import {
  changedToday,
  lastDayIfChangedOn,
  linkHost,
  linkLine,
  readTyped,
  renamePlan,
} from '../src/lib/shop-link';
import { SETTING_SHAPES, SHOP_LINK_GROUP } from '../src/lib/setting-shapes';

// SHOP-LINK-CHANGE-DESIGN SLC-16 (sketch `slc-op-*`): what the console's link and rename sheets read, show and send.

const JUNK = 'rahimfashion1987-gmail-com';

const answer = (
  state: OperatorShopLinkCheck['state'],
  slug: string | null,
  more: Partial<OperatorShopLinkCheck> = {},
): OperatorShopLinkCheck => ({ state, slug, suggestion: null, holder: null, ...more });

describe('the old link’s last day if changed today', () => {
  it('is today plus the hold, as the sketch counts it (29 Dec 2026 + 30 days)', () => {
    expect(lastDayIfChangedOn('2026-12-29', 30)).toBe('2027-01-28');
  });

  it('runs over months, years and a leap day', () => {
    expect(lastDayIfChangedOn('2027-01-31', 1)).toBe('2027-02-01');
    expect(lastDayIfChangedOn('2028-02-28', 1)).toBe('2028-02-29');
    expect(lastDayIfChangedOn('2026-10-21', 90)).toBe('2027-01-19');
  });
});

describe('a typed name, read before the server is asked', () => {
  it('asks only for a link other than the shop’s own', () => {
    expect(readTyped('Rahim Fashion', JUNK)).toEqual({ ask: true, slug: 'rahim-fashion' });
    expect(readTyped('rahimfashion1987 gmail com', JUNK)).toEqual({ ask: false, state: 'same' });
    expect(readTyped(`https://${JUNK}.lytro.app/p/12`, JUNK)).toEqual({
      ask: false,
      state: 'same',
    });
  });

  it('answers the shapes that make no link itself, in the seller’s states', () => {
    expect(readTyped('', JUNK)).toEqual({ ask: false, state: 'empty' });
    expect(readTyped('rahim@gmail.com', JUNK)).toEqual({ ask: false, state: 'email' });
    expect(readTyped('facebook.com/rahim', JUNK)).toEqual({ ask: false, state: 'email' });
    expect(readTyped('★★★', JUNK)).toEqual({ ask: false, state: 'none' });
    expect(readTyped('mf', JUNK)).toEqual({ ask: false, state: 'short' });
  });

  it('writes Bangla in English letters, as sign-up does', () => {
    expect(readTyped('মেঘ ফ্যাশন', JUNK)).toEqual({ ask: true, slug: 'megh-fashion' });
  });
});

describe('the line under the link box', () => {
  const asked = readTyped('Rahim', JUNK);

  it('waits for the server’s answer', () => {
    expect(linkLine(asked, undefined)).toEqual({ kind: 'pending' });
  });

  it('offers a free name and the shop’s own old link alike', () => {
    expect(linkLine(asked, answer('free', 'rahim'))).toEqual({ kind: 'free', slug: 'rahim' });
    expect(linkLine(asked, answer('own_old', 'rahim'))).toEqual({ kind: 'free', slug: 'rahim' });
  });

  it('names the shop holding a taken name, with the one free suggestion', () => {
    const holder = { shopName: 'Rahim Electronics', slug: 'rahim' };
    expect(linkLine(asked, answer('taken', 'rahim', { suggestion: 'rahim-2', holder }))).toEqual({
      kind: 'taken',
      holder,
      suggestion: 'rahim-2',
    });
  });

  it('refuses Lytro’s own names and the format states in the seller’s words', () => {
    expect(linkLine(readTyped('support', JUNK), answer('reserved', null))).toEqual({
      kind: 'refused',
      state: 'reserved',
    });
    expect(linkLine(readTyped('mf', JUNK), undefined)).toEqual({ kind: 'refused', state: 'short' });
    expect(linkLine(readTyped('', JUNK), undefined)).toEqual({ kind: 'empty' });
    expect(linkLine(readTyped(JUNK, JUNK), undefined)).toEqual({ kind: 'same' });
  });
});

describe('the rename sheet', () => {
  const base = { currentName: 'Rahim Fashion', currentSlug: JUNK, keep: false };

  it('saves nothing until the name changes', () => {
    expect(renamePlan({ ...base, name: 'Rahim Fashion ', check: undefined })).toEqual({
      line: null,
      address: null,
      canSave: false,
    });
    expect(renamePlan({ ...base, name: '  ', check: undefined }).canSave).toBe(false);
  });

  it('waits for the check before Save, so what it sends is what the sheet said', () => {
    expect(renamePlan({ ...base, name: 'Rahim Fashion House', check: undefined })).toEqual({
      line: { kind: 'pending' },
      address: null,
      canSave: false,
    });
  });

  it('takes a free link along, the name typed as the address', () => {
    const check = answer('free', 'rahim-fashion-house');
    expect(renamePlan({ ...base, name: 'Rahim Fashion House', check })).toEqual({
      line: { kind: 'free', slug: 'rahim-fashion-house' },
      address: 'Rahim Fashion House',
      canSave: true,
    });
  });

  it('keeps the current link when ticked, the line still shown', () => {
    const check = answer('free', 'rahim-fashion-house');
    expect(renamePlan({ ...base, keep: true, name: 'Rahim Fashion House', check })).toEqual({
      line: { kind: 'free', slug: 'rahim-fashion-house' },
      address: null,
      canSave: true,
    });
  });

  it('saves the name alone when its link is taken, reserved or makes none', () => {
    const holder = { shopName: 'Rahim Electronics', slug: 'rahim' };
    const taken = renamePlan({
      ...base,
      name: 'Rahim',
      check: answer('taken', 'rahim', { suggestion: 'rahim-2', holder }),
    });
    expect(taken).toEqual({
      line: { kind: 'taken', holder, suggestion: 'rahim-2' },
      address: null,
      canSave: true,
    });
    expect(renamePlan({ ...base, name: '★★★', check: undefined })).toEqual({
      line: { kind: 'refused', state: 'none' },
      address: null,
      canSave: true,
    });
  });

  it('says nothing about the link when the new name makes the link the shop has', () => {
    expect(
      renamePlan({
        currentName: 'Megh',
        currentSlug: 'megh-fashion',
        keep: false,
        name: 'MEGH  Fashion!',
        check: undefined,
      }),
    ).toEqual({ line: null, address: null, canSave: true });
  });
});

describe('the account card’s link row', () => {
  it('writes a link whole', () => {
    expect(linkHost('rahim-fashion')).toBe('rahim-fashion.lytro.app');
  });

  it('says "today" by the Dhaka day', () => {
    const now = new Date('2026-12-29T20:00:00Z'); // 30 Dec, 02:00 in Dhaka
    expect(changedToday('2026-12-29T19:00:00Z', now)).toBe(true);
    expect(changedToday('2026-12-29T17:00:00Z', now)).toBe(false);
  });
});

describe('Settings › Shop links', () => {
  it('holds the two settings in days, in their own group', () => {
    expect(SETTING_SHAPES.filter((shape) => shape.group === SHOP_LINK_GROUP)).toEqual([
      { key: 'shop_link_hold_days', group: SHOP_LINK_GROUP, unit: 'days' },
      { key: 'shop_link_change_wait_days', group: SHOP_LINK_GROUP, unit: 'days' },
    ]);
  });
});
