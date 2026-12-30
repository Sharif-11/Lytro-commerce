import type { Page } from '@playwright/test';
import type { Language, ShopState } from './support/mock-api';
import { drawnSettings } from './support/settings';
import { drawnShopLink, SLC_OLD, type ShopLinkFixture } from './support/shop-link';

// SHOP-LINK-CHANGE-DESIGN (approved by the owner 2026-12-29): each screen of the sketch's "Shop link change (sketch
// 2026-12-29)" group (`slc-*`) beside the dashboard showing the same, each reached as the owner (or staff) reaches it --
// opened by the shop's old address where the drawing's link differs, which the dashboard moves to the shop's link
// (TEN-31). compare.spec.ts takes these.

export interface ShopLinkPair {
  name: string;
  screen: string;
  device: 'phone' | 'desktop';
  language: Language;
  path: string;
  state?: ShopState;
  then?: (page: Page) => Promise<void>;
}

const main = (page: Page) => page.getByRole('main');
const sheet = (page: Page) => page.getByRole('dialog').first();

/**
 * The drawn shop details (`ux-shop-contact`, phones as built): the WhatsApp number, Messenger and the Facebook page
 * beside the support phone.
 */
function contactSettings(language: Language): ShopState['settings'] {
  return {
    ...drawnSettings(language),
    whatsapp: '+8801711234567',
    messenger: 'meghfashion',
    facebookPage: 'https://www.facebook.com/meghfashion',
    whatsappOffer: null,
  };
}

/** Each pair's own copy: a change made in one never shows in another. */
const before = (): ShopLinkFixture => drawnShopLink(SLC_OLD);
const after = (): ShopLinkFixture =>
  drawnShopLink('megh-fashion', {
    olds: [{ slug: SLC_OLD, lastDay: '2027-01-28' }],
    nextChangeOn: '2027-03-29',
  });
const movedOn = (): ShopLinkFixture =>
  drawnShopLink('megh-fashion-bd', {
    olds: [{ slug: 'megh-fashion', lastDay: '2027-01-28' }],
    nextChangeOn: '2027-03-29',
  });

/**
 * Where the sketch puts the page (its `render` for `slc-*`): the scrolling page from its top, then -- when the card (or
 * the note under the name) runs past the bottom -- scrolled so it starts 16 px below the top.
 */
async function place(page: Page, selector: string): Promise<void> {
  await page.evaluate((at) => {
    const scroller = document.querySelector('main');
    const target = document.querySelector(at);
    if (!scroller || !target) return;
    scroller.scrollTop = 0;
    const box = target.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    if (box.bottom > view.bottom) scroller.scrollTop += box.top - view.top - 16;
  }, selector);
}

const CARD = '[data-testid="shop-link-card"]';
const NOTE = '[data-testid="name-follow"]';

/** The words each language's buttons carry. */
const WORDS = {
  bn: {
    change: 'শপের লিংক পরিবর্তন করুন',
    save: 'সেভ করুন',
    yes: 'হ্যাঁ, বদলান',
    back: 'ফিরিয়ে আনুন',
  },
  en: { change: 'Change the shop link', save: 'Save', yes: 'Yes, change it', back: 'Take it back' },
};

/** The sheet opened from the card, with `typed` in its box (the box emptied for `slc-edit-empty`) and its line shown. */
const typing =
  (language: Language, typed: string) =>
  async (page: Page): Promise<void> => {
    await main(page).getByRole('button', { name: WORDS[language].change }).click();
    const box = sheet(page).locator('input[name="linkName"]');
    await box.fill(typed);
    if (typed !== '') await sheet(page).getByTestId('link-verdict').first().waitFor();
    // The drawing has no caret or focus ring in the box.
    await box.blur();
    await page.waitForTimeout(150);
    await place(page, CARD);
  };

/** The sheet's Save: the confirm (`slc-confirm`). */
const confirming =
  (language: Language) =>
  async (page: Page): Promise<void> => {
    await typing(language, 'Megh Fashion')(page);
    await sheet(page).getByRole('button', { name: WORDS[language].save }).click();
    await page.getByRole('dialog').filter({ hasText: 'megh-fashion.lytro.app' }).waitFor();
    await place(page, CARD);
  };

/** The change made: the toast, and the card on the new link (`slc-done`). */
const changed =
  (language: Language) =>
  async (page: Page): Promise<void> => {
    await confirming(language)(page);
    await page.getByRole('button', { name: WORDS[language].yes }).click();
    await page.waitForURL(/\/megh-fashion\/settings\/shop$/);
    await page
      .getByRole('status')
      .filter({ hasText: language === 'bn' ? 'লিংক বদলানো' : 'Link changed' })
      .waitFor();
    await place(page, CARD);
  };

/** A new shop name typed, and the note under it shown (`slc-name-*`). */
const naming =
  (name: string, own?: string) =>
  async (page: Page): Promise<void> => {
    await main(page).locator('input[name="shopName"]').fill(name);
    await main(page).getByTestId('name-follow').waitFor();
    if (own !== undefined) {
      await main(page).getByTestId('name-follow').locator('input[name="linkName"]').fill(own);
      await main(page).getByTestId('name-follow').getByTestId('link-verdict').first().waitFor();
    }
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur();
    });
    await page.waitForTimeout(150);
    await place(page, NOTE);
  };

/** The name saved with its link (`slc-name-saved`): the toast, and the card on the new link. */
const nameSaved =
  (language: Language, name: string) =>
  async (page: Page): Promise<void> => {
    await naming(name)(page);
    await main(page).getByRole('button', { name: WORDS[language].save }).first().click();
    await page.waitForURL(/\/megh-fashion-house\/settings\/shop$/);
    await page.getByRole('status').filter({ hasText: 'megh-fashion-house.lytro.app' }).waitFor();
    await place(page, CARD);
  };

const placed = async (page: Page): Promise<void> => {
  await place(page, CARD);
};

/** Every `slc-*` screen in the languages asked for, on a phone and a desktop. */
export function shopLinkPairs(languages: readonly Language[] = ['bn']): ShopLinkPair[] {
  const pairs: ShopLinkPair[] = [];
  for (const language of languages) {
    const house = language === 'bn' ? 'মেঘ ফ্যাশন হাউস' : 'Megh Fashion House';
    const megh = language === 'bn' ? 'মেঘ' : 'Megh';
    const owner = (link: () => ShopLinkFixture) => (): ShopState => ({
      settings: contactSettings(language),
      shopLink: link(),
    });
    const screens: [string, () => ShopState, (page: Page) => Promise<void>][] = [
      ['slc-details', owner(before), placed],
      ['slc-edit-empty', owner(before), typing(language, '')],
      ['slc-edit', owner(before), typing(language, 'Megh Fashion')],
      ['slc-edit-taken', owner(before), typing(language, 'Megh')],
      ['slc-edit-reserved', owner(before), typing(language, 'support')],
      ['slc-edit-short', owner(before), typing(language, 'mf')],
      ['slc-edit-none', owner(before), typing(language, '★★★')],
      ['slc-edit-email', owner(before), typing(language, 'meghfashion981@gmail.com')],
      ['slc-edit-bangla', owner(before), typing(language, 'মেঘ ফ্যাশন')],
      ['slc-edit-same', owner(before), typing(language, 'meghfashion981 gmail com')],
      ['slc-confirm', owner(before), confirming(language)],
      ['slc-done', owner(before), changed(language)],
      ['slc-locked', owner(after), placed],
      ['slc-undo-card', owner(movedOn), placed],
      [
        'slc-undo',
        owner(movedOn),
        async (page) => {
          await main(page).getByRole('button', { name: WORDS[language].back }).click();
          await page.getByRole('dialog').waitFor();
          await place(page, CARD);
        },
      ],
      [
        'slc-staff',
        () => ({
          settings: contactSettings(language),
          shopLink: before(),
          isOwner: false,
          signIn: 'staff',
          permissions: ['settings:manage'],
        }),
        placed,
      ],
      ['slc-name-follow', owner(before), naming(house)],
      ['slc-name-saved', owner(before), nameSaved(language, house)],
      ['slc-name-taken', owner(before), naming(megh)],
      ['slc-name-typed', owner(before), naming(megh, 'Megh BD')],
      ['slc-name-wait', owner(after), naming(house)],
    ];
    for (const [screen, state, then] of screens) {
      for (const device of ['phone', 'desktop'] as const) {
        pairs.push({
          name: screen,
          screen,
          device,
          language,
          path: '/settings/shop',
          get state() {
            return state();
          },
          then,
        });
      }
    }
  }
  return pairs;
}
