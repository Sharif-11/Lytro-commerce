import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { withHang } from '../src/ui/hang';

// The owner, 2026-12-15 ("there is such character clipping issues in many places"): every text ends in a hanging space,
// so Android's pixel-narrower layout never drops its last word (ui/text.tsx).
describe('the hanging space at the end of every text', () => {
  it('ends a string, once', () => {
    expect(withHang('শপ চালু আছে')).toBe('শপ চালু আছে ');
    expect(withHang('শপ চালু আছে ')).toBe('শপ চালু আছে ');
    expect(withHang(42)).toBe('42 ');
  });

  it("keeps a pill's hair space as it is", () => {
    expect(withHang('চালু\u200a')).toBe('চালু\u200a');
  });

  it('ends a line built from pieces after its last piece', () => {
    // G-05's plan card: "৳149" and "/মাস" -- মাস was the word cut.
    expect(withHang(['৳149', '/মাস'])).toEqual(['৳149', '/মাস ']);
    expect(withHang(['এখন আছে ', 1240, ' ক্রেডিট', null])).toEqual(['এখন আছে ', 1240, ' ক্রেডিট ']);
  });

  it('ends words that wrap onto several lines', () => {
    expect(withHang('লিট্রোর এই সংস্করণ আর চলে না।\nনতুন সংস্করণ নিয়ে আবার খুলুন।')).toBe(
      'লিট্রোর এই সংস্করণ আর চলে না।\nনতুন সংস্করণ নিয়ে আবার খুলুন। ',
    );
  });

  it('puts the space after a span that ends the line, never inside it', () => {
    const bold = createElement('b', null, 'বেসিক');
    const hung = withHang(['প্ল্যান: ', bold]) as unknown[];
    expect(hung).toHaveLength(3);
    expect(hung[2]).toBe(' ');
  });

  it('leaves nothing as nothing', () => {
    expect(withHang(null)).toBeNull();
    expect(withHang('')).toBe('');
  });
});
