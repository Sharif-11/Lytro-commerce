import { describe, expect, it } from 'vitest';
import {
  readShopLinkName,
  shopLinkDate,
  shopLinkFromName,
  shopLinkLastDay,
  shopLinkNamePart,
  SHOP_LINK_REMINDER_MIN_HOLD_DAYS,
} from '../src/common/shop-link';
import { changeShopLinkSchema, operatorShopRenameSchema } from '../src/api/shops/shop-link';
import { updateShopSettingsSchema } from '../src/api/shops/shop-settings';

// SHOP-LINK-CHANGE-DESIGN SLC-7, SLC-8 (approved by the owner 2026-12-29): the seller types a name; the link is made
// from it by sign-up's rule, the same on every screen and on the server.
describe('a link made from a name (SLC-8, #458)', () => {
  it.each([
    ['Megh Fashion', 'megh-fashion'],
    ['মেঘ ফ্যাশন', 'megh-fashion'],
    ['মেঘ ফ্যাশন হাউস', 'megh-fashion-house'],
    ['meghfashion981 gmail com', 'meghfashion981-gmail-com'],
    ['  MEGH  BD!! ', 'megh-bd'],
    ['Côte Shop', 'cote-shop'],
    ['354', '354'],
    ['★★★', ''],
  ])('%s makes %s', (name, link) => {
    expect(shopLinkFromName(name)).toBe(link);
  });

  it('cuts a long name at a word, within 30 letters', () => {
    const made = shopLinkFromName('abcdefghij klmnopqrst uvwxyzabcd efgh');
    expect(made).toBe('abcdefghij-klmnopqrst');
    expect(made.length).toBeLessThanOrEqual(30);
  });
});

describe('a typed link name (SLC-7)', () => {
  it('reads nothing typed as empty', () => {
    expect(readShopLinkName('   ')).toEqual({ state: 'empty' });
  });

  it('makes the link from a name, Bangla in English letters', () => {
    expect(readShopLinkName('Megh Fashion')).toEqual({ state: 'ok', slug: 'megh-fashion' });
    expect(readShopLinkName('মেঘ ফ্যাশন')).toEqual({ state: 'ok', slug: 'megh-fashion' });
  });

  it('refuses an email or a web address', () => {
    for (const typed of [
      'meghfashion981@gmail.com',
      'https://www.facebook.com/profile.php?id=1',
      'www.megh.com',
      'facebook.com/megh',
      'm.me/megh',
      'http://megh.com',
    ]) {
      expect(readShopLinkName(typed)).toEqual({ state: 'email' });
    }
  });

  it('keeps only the name part of a pasted Lytro link, silently (SLC-8)', () => {
    expect(readShopLinkName('megh.lytro.app')).toEqual({ state: 'ok', slug: 'megh' });
    expect(readShopLinkName('https://megh-bd.lytro.app/p/123?v=2')).toEqual({
      state: 'ok',
      slug: 'megh-bd',
    });
    expect(shopLinkNamePart('http://megh.localhost:3001/', 'localhost')).toBe('megh');
    expect(shopLinkNamePart('Megh Fashion')).toBe('Megh Fashion');
  });

  it('says too short under 3 letters, and nothing to make a link from', () => {
    expect(readShopLinkName('mf')).toEqual({ state: 'short' });
    expect(readShopLinkName('★★★')).toEqual({ state: 'none' });
  });

  it('allows digits only', () => {
    expect(readShopLinkName('354')).toEqual({ state: 'ok', slug: '354' });
  });
});

describe('the dates and numbers the lines say', () => {
  it('writes a day as the owner approved: "28 Jan 2027", in both languages', () => {
    expect(shopLinkDate('2027-01-28')).toBe('28 Jan 2027');
    expect(shopLinkDate('2027-03-09')).toBe('9 Mar 2027');
  });

  it("counts an old link's last day from the change's Dhaka day (SLC-3)", () => {
    expect(shopLinkLastDay('2026-12-29', 30)).toBe('2027-01-28');
    expect(shopLinkLastDay('2027-02-27', 2)).toBe('2027-03-01');
  });

  it('sends no reminder for a hold under 8 days (Q4)', () => {
    expect(SHOP_LINK_REMINDER_MIN_HOLD_DAYS).toBe(8);
  });
});

describe('the requests', () => {
  it('take a typed name, and the console a reason', () => {
    expect(changeShopLinkSchema.parse({ address: ' Megh Fashion ' })).toEqual({
      address: 'Megh Fashion',
    });
    expect(
      operatorShopRenameSchema.safeParse({ shopName: 'Rahim', address: null, reason: '' }).success,
    ).toBe(false);
  });

  it('let the shop details save take the link along, or leave it out to keep the current one', () => {
    expect(updateShopSettingsSchema.parse({ shopName: 'মেঘ', address: 'Megh BD' })).toEqual({
      shopName: 'মেঘ',
      address: 'Megh BD',
    });
    expect(updateShopSettingsSchema.parse({ shopName: 'মেঘ' })).toEqual({ shopName: 'মেঘ' });
  });
});
