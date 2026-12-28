import type { Page } from '@playwright/test';
import type { Language, ShopState } from './support/mock-api';
import { connectedMeta } from './support/meta';
import { drawnLedger } from './support/payments';
import { doneRun, drawnImport, pausedRun, readingRun, storageRun } from './support/facebook-import';

// FACEBOOK-CONNECT-PLAN FC-20 to FC-67 (PR 2): each pair a screen of the sketch's "Facebook connect" import group beside
// the dashboard showing the same. compare.spec.ts takes these.

export interface FacebookImportPair {
  name: string;
  screen: string;
  device: 'phone' | 'desktop';
  language: Language;
  path: string;
  state?: ShopState;
  then?: (page: Page) => Promise<void>;
}

const tap = (name: string | RegExp) => async (page: Page) => {
  await page.getByRole('button', { name }).first().click();
  await page.waitForTimeout(400);
};

/** FC-67 (`fc-balance`): one import's twenty AI-read posts, ৳0.50 each, above the sketch's ledger. */
function aiLedger(): unknown[] {
  const run = doneRun().id;
  const at = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const rows = Array.from({ length: 20 }, (_, index) => ({
    id: 100 + index,
    type: 'ai',
    amount: '-0.50',
    units: '1',
    rateUsed: '0.50',
    reference: { kind: 'facebook_import', runId: run, postId: `p-${String(index)}` },
    balanceAfter: (402.5 + index * 0.5).toFixed(2),
    createdAt: at,
  }));
  return [...rows, ...drawnLedger()];
}

/**
 * OVER-QUOTA-ORDERS-DESIGN OQ-P3 (`oq-import`, `oq-import-low`): the import past Basic's 10 products -- 5 posts past them
 * and their 30 MB past the storage, 2,750 credits in all -- with `balance` credits (taka) to spend.
 */
function pastPlan(balance: string): ShopState {
  const fixture = drawnImport(null);
  const credits = Math.round(Number(balance) * 100);
  return {
    meta: connectedMeta(),
    money: { balance },
    facebookImport: {
      ...fixture,
      estimate: {
        ...fixture.estimate,
        overLimit: {
          limit: 10,
          products: 5,
          product: 1250,
          storageMb: 30,
          storage: 1500,
          limitMb: 50,
          total: 2750,
          balance: credits,
        },
      },
    },
  };
}

const startPastPlan = async (page: Page): Promise<void> => {
  await tap('পেজ থেকে প্রোডাক্ট আনুন')(page);
  await tap('শুরু করুন')(page);
};

export function facebookImportPairs(): FacebookImportPair[] {
  const one = (
    screen: string,
    path: string,
    state: ShopState,
    more: Partial<FacebookImportPair> = {},
  ): FacebookImportPair => ({
    name: screen,
    screen,
    device: 'phone',
    language: 'bn',
    path,
    state,
    ...more,
  });
  const run = doneRun();
  return [
    one(
      'fc-import-start',
      '/settings/meta',
      { meta: connectedMeta(), facebookImport: drawnImport(null) },
      { then: tap('পেজ থেকে প্রোডাক্ট আনুন') },
    ),
    one('oq-import', '/settings/meta', pastPlan('43.50'), { then: startPastPlan }),
    one('oq-import-low', '/settings/meta', pastPlan('12.40'), { then: startPastPlan }),
    one(
      'fc-import-start-trial',
      '/settings/meta',
      { meta: connectedMeta(), facebookImport: drawnImport(null, true) },
      { then: tap('পেজ থেকে প্রোডাক্ট আনুন') },
    ),
    one('fc-importing', '/products', { facebookImport: drawnImport(readingRun()) }),
    one('fc-import-topup', '/products', { facebookImport: drawnImport(pausedRun()) }),
    one('fc-storage-full', '/products', { facebookImport: drawnImport(storageRun()) }),
    one('fc-import-summary', `/products?fbRun=${run.id}`, { facebookImport: drawnImport(run) }),
    one('fc-price', '/products/facebook/prices', { facebookImport: drawnImport(run) }),
    one(
      'fc-price-two',
      '/products/facebook/prices',
      { facebookImport: drawnImport(run) },
      { then: tap('এখন না') },
    ),
    one(
      'fc-price-photo',
      '/products/facebook/prices',
      { facebookImport: drawnImport(run) },
      {
        then: async (page) => {
          await tap('এখন না')(page);
          await tap('এখন না')(page);
        },
      },
    ),
    one('fc-skipped', `/products/facebook/left-out?run=${run.id}`, {
      facebookImport: drawnImport(run),
    }),
    one(
      'fc-undo',
      `/products?fbRun=${run.id}`,
      { facebookImport: drawnImport(run) },
      { then: tap('এই ইমপোর্ট বাতিল করুন') },
    ),
    one('fc-balance', '/balance', { money: { ledger: aiLedger(), payments: [] } }),
    one(
      'fc-importing',
      '/products',
      { facebookImport: drawnImport(readingRun()) },
      { device: 'desktop' },
    ),
  ];
}
