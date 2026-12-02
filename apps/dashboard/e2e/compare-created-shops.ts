import { basename, resolve } from 'node:path';
import type { Page, Route } from '@playwright/test';
import type { Language, ShopState } from './support/mock-api';
import { refusal, SLUG } from './support/mock-api';
import type { Journey } from './support/onboarding-api';

// OPERATOR-CREATED-SHOPS-PLAN: each screen of the sketch's "Shops Lytro creates" group beside the dashboard showing the
// same: setup mode's bar and a refused action, then the seller's first sign-in. compare.spec.ts takes these.

export interface CreatedShopPair {
  name: string;
  screen: string;
  device: 'phone' | 'desktop';
  language: Language;
  path: string;
  state?: ShopState;
  journey?: Journey;
  before?: (page: Page) => Promise<void>;
  then?: (page: Page) => Promise<void>;
}

/** The sketch's moment: a setup session with 7 h 40 min left. */
export const SETUP_NOW = new Date('2026-11-30T10:00:00+06:00');
export const SETUP_STATE: ShopState = {
  setup: {
    operator: 'Sharif',
    endsAt: new Date(SETUP_NOW.getTime() + (7 * 60 + 40) * 60_000 + 30_000).toISOString(),
  },
};

const PHOTOS = '/__cs-photos/';

/** What Lytro set up, as the sketch's `cs-first` draws it: Nodi Fashion House, 12 products, 3 categories. */
export const NODI_WELCOME = {
  shopName: 'Nodi Fashion House',
  slug: 'nodi-fashion',
  logo: null,
  photos: [1, 2, 3, 4, 5].map((n) => `${PHOTOS}fashion-${String(n)}.jpg`),
  productCount: 12,
  categoryCount: 3,
  termsOwed: true,
};

/** Serves the sketch's own sample photos for the welcome's thumbnails. */
export async function servePhotos(page: Page): Promise<void> {
  await page.route(`**${PHOTOS}**`, (route: Route) =>
    route.fulfill({
      path: resolve(
        import.meta.dirname,
        '../../../docs/brand/sample-photos/builder',
        basename(new URL(route.request().url()).pathname),
      ),
    }),
  );
}

const stillClock = async (page: Page): Promise<void> => {
  await page.clock.setFixedTime(SETUP_NOW);
};

/**
 * Small-fixes batch 4 (CS-6): the server answers the setup session's next read with the reason it ended, as the
 * guard does once its hours are up or the seller has signed in, and the dialog shows.
 */
export const setupEnds =
  (reason: 'expired' | 'seller_signed_in') =>
  async (page: Page): Promise<void> => {
    await page.route('**/api/v1/products**', (route: Route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: refusal('unauthenticated', 'সেটআপ মোড শেষ হয়েছে।', { setup: reason }),
      }),
    );
    await page.reload();
    await page.getByRole('dialog').waitFor();
  };

export function createdShopPairs(): CreatedShopPair[] {
  const first: Journey = { signedIn: true, hasShop: true, handover: NODI_WELCOME };
  return [
    {
      name: 'cs-setup',
      screen: 'cs-setup',
      device: 'phone',
      language: 'bn',
      path: '/products',
      state: SETUP_STATE,
      before: stillClock,
    },
    {
      name: 'cs-setup',
      screen: 'cs-setup',
      device: 'desktop',
      language: 'bn',
      path: '/products',
      state: SETUP_STATE,
      before: stillClock,
    },
    {
      name: 'cs-setup-refused',
      screen: 'cs-setup-refused',
      device: 'phone',
      language: 'bn',
      path: '/settings/payment-methods',
      state: SETUP_STATE,
      before: stillClock,
      then: async (page) => {
        await page
          .getByRole('main')
          .getByRole('button', { name: 'অ্যাকাউন্ট যোগ করুন' })
          .first()
          .click();
      },
    },
    {
      name: 'cs-setup-ended',
      screen: 'cs-setup-ended',
      device: 'phone',
      language: 'bn',
      path: '/products',
      state: SETUP_STATE,
      before: stillClock,
      then: setupEnds('expired'),
    },
    {
      name: 'cs-setup-seller-in',
      screen: 'cs-setup-seller-in',
      device: 'phone',
      language: 'bn',
      path: '/products',
      state: SETUP_STATE,
      before: stillClock,
      then: setupEnds('seller_signed_in'),
    },
    {
      name: 'cs-first',
      screen: 'cs-first',
      device: 'phone',
      language: 'bn',
      path: '/set-password?required=true',
      journey: first,
      before: servePhotos,
    },
    {
      name: 'cs-first-terms',
      screen: 'cs-first-terms',
      device: 'phone',
      language: 'bn',
      path: '/set-password?required=true',
      journey: first,
      before: servePhotos,
      then: async (page) => {
        await page.getByRole('button', { name: 'শুরু করুন' }).click();
        await page.getByLabel('নতুন পাসওয়ার্ড').fill('nodi2026x');
      },
    },
    {
      name: 'cs-first-home',
      screen: 'cs-first-home',
      device: 'phone',
      language: 'bn',
      path: '',
      before: async (page) => {
        await page.addInitScript((slug: string) => {
          sessionStorage.setItem('lytro.handover.welcome', slug);
        }, SLUG);
      },
    },
  ];
}
