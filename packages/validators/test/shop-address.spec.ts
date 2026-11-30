import { describe, expect, it } from 'vitest';
import { usableShopAddress } from '../src/common/shop-address';

// AUTH-11, ONBOARDING-FLOW-DESIGN §7.2: the link made from a shop's name never stops the seller.
describe('usableShopAddress', () => {
  it('keeps a wish that is already a link', () => {
    expect(usableShopAddress('megh-fashion', '0427')).toBe('megh-fashion');
  });

  it('cleans a claimed or typed wish into a link', () => {
    expect(usableShopAddress('Megh  Fashion!', '0427')).toBe('megh-fashion');
    expect(usableShopAddress('-megh-', '0427')).toBe('megh');
  });

  it('finishes one or two letters with -shop', () => {
    expect(usableShopAddress('ab', '0427')).toBe('ab-shop');
    expect(usableShopAddress('a', '0427')).toBe('a-shop');
    expect(usableShopAddress('7', '0427')).toBe('7-shop');
  });

  it('makes shop- and the four digits from a name with nothing usable', () => {
    expect(usableShopAddress('', '0427')).toBe('shop-0427');
    expect(usableShopAddress('!!!', '9001')).toBe('shop-9001');
  });

  it('never runs past the longest link', () => {
    const made = usableShopAddress('a'.repeat(40), '0427');
    expect(made.length).toBeLessThanOrEqual(30);
    expect(made).toMatch(/^[a-z0-9]([a-z0-9-]{1,28}[a-z0-9])$/);
  });
});
