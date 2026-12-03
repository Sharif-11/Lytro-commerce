import type { Page } from '@playwright/test';
import { DAY_ONE, type Language, type ShopState } from './support/mock-api';
import { connectedMeta, META_STATE, offeredMeta } from './support/meta';

// FACEBOOK-CONNECT-PLAN FC-1 to FC-11 (the owner, 2026-12-02): each pair a screen of the sketch's "Facebook connect"
// group beside the dashboard showing the same. Meta's own window (`fc-dialog`) and the import screens (PR 2) have no
// built twin here. compare.spec.ts takes these.

export interface FacebookConnectPair {
  name: string;
  screen: string;
  device: 'phone' | 'desktop';
  language: Language;
  path: string;
  shop?: { drawn: string; state: ShopState };
  state?: ShopState;
  then?: (page: Page) => Promise<void>;
  scrollText?: RegExp;
}

const tap = (name: string | RegExp) => async (page: Page) => {
  await page.getByRole('main').getByRole('button', { name }).first().click();
  await page.waitForTimeout(300);
};

/** Meta's window sends the seller back with its code; the page hands it to the server. */
const comeBack = async (page: Page): Promise<void> => {
  await page.goto(`/auth/meta?code=meta-code&state=${encodeURIComponent(META_STATE)}`);
  await page.waitForLoadState('networkidle');
};

export function facebookConnectPairs(): FacebookConnectPair[] {
  const one = (
    screen: string,
    state: ShopState,
    more: Partial<FacebookConnectPair> = {},
  ): FacebookConnectPair => ({
    name: screen,
    screen,
    device: 'phone',
    language: 'bn',
    path: '/settings/meta',
    state,
    ...more,
  });
  return [
    one('fc-meta-start', { meta: offeredMeta() }),
    one('fc-meta-start', { meta: offeredMeta() }, { device: 'desktop' }),
    one('fc-meta-advanced', { meta: offeredMeta() }, { then: tap(/নিজে দিন/) }),
    one('fc-replace-pixel', { meta: offeredMeta(true) }, { then: tap(/Facebook দিয়ে কানেক্ট/) }),
    one('fc-meta-connected', { meta: connectedMeta() }),
    one('fc-meta-connected', { meta: connectedMeta() }, { device: 'desktop' }),
    one('fc-partial', { meta: { ...offeredMeta(), finishAs: 'partial' } }, { then: comeBack }),
    one(
      'fc-meta-down',
      { meta: { ...offeredMeta(), finishAs: 'link_failed' } },
      { then: comeBack },
    ),
    one('fc-page-taken', { meta: { ...offeredMeta(), finishAs: 'taken' } }, { then: comeBack }),
    one('fc-expired', { meta: connectedMeta({ status: 'ended', endedReason: 'expired' }) }),
    one('fc-disconnect', { meta: connectedMeta() }, { then: tap('ডিসকানেক্ট') }),
    {
      name: 'fc-home',
      screen: 'fc-home',
      device: 'phone',
      language: 'bn',
      path: '',
      shop: { drawn: 'new', state: { ...DAY_ONE, meta: offeredMeta() } },
      scrollText: /Facebook কানেক্ট করুন/,
    },
  ];
}
