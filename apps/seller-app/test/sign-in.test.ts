import { describe, expect, it } from 'vitest';
import { checkPassword, passesEveryRule } from '../src/lib/password-rules';
import { readyLines, tileColour } from '../src/screens/sign-in/rules';

// E2: the rest of sign-in -- a staff member's first password (G-35), the reset's (G-36), a shop Lytro set up (C-09,
// C-10) and the shop picker (C-08).

describe("a staff member's first password, and the reset's (G-35, G-36)", () => {
  it('passes 8 to 20 characters with a digit that are not a phone number', () => {
    expect(passesEveryRule(checkPassword('megh2026ab'))).toBe(true);
    expect(checkPassword('megh2026ab')).toEqual({ length: true, digit: true, notPhone: true });
  });

  it('holds a short one, a long one, and one without a digit', () => {
    expect(checkPassword('ab12').length).toBe(false);
    expect(checkPassword('a1234567890123456789x').length).toBe(false);
    expect(checkPassword('abcdefghij').digit).toBe(false);
    expect(passesEveryRule(checkPassword('abcdefghij'))).toBe(false);
  });

  it("holds a phone number, however it is written, the member's own included", () => {
    for (const phone of [
      '01711234567',
      '+8801711234567',
      '8801711234567',
      '1711234567',
      '017-1123-4567',
    ]) {
      expect(checkPassword(phone).notPhone).toBe(false);
    }
    // An empty box is no rule met yet.
    expect(checkPassword('').notPhone).toBe(false);
    expect(checkPassword('01711234567x').notPhone).toBe(true);
  });
});

describe('a shop Lytro set up (C-09)', () => {
  it('lists what is ready, the products and categories only when there are some', () => {
    expect(readyLines({ productCount: 12, categoryCount: 4 }).map((line) => line.text)).toEqual([
      '12টি প্রোডাক্ট, ছবি, দাম, সাইজ আর স্টকসহ',
      '4টি ক্যাটাগরি',
      'শপের ডিজাইন আর লোগো',
      'ডেলিভারি চার্জ',
    ]);
    expect(readyLines({ productCount: 0, categoryCount: 0 }).map((line) => line.icon)).toEqual([
      'storefront',
      'local-shipping',
    ]);
  });
});

describe('the shop picker (C-08)', () => {
  it('gives a shop the same tile colour every time', () => {
    expect(tileColour('megh')).toBe(tileColour('megh'));
    expect(tileColour('megh')).toMatch(/^#[0-9a-f]{6}$/);
  });
});
