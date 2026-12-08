import type { Page } from '@playwright/test';
import { drawnIncomplete, homeFunnel, INCOMPLETE_FIRST } from './support/incomplete-orders';
import type { Language, ShopState } from './support/mock-api';

// MORE-ORDERS-PLAN MO-4 and MO-6 (PR 2, sketch 2026-12-07): each pair a screen of the sketch's "Incomplete orders +
// funnel" group beside the dashboard showing the same, over the sketch's three incomplete orders. compare.spec.ts takes
// these.

export interface IncompletePair {
  name: string;
  screen: string;
  device: 'phone' | 'tablet' | 'desktop';
  language: Language;
  path: string;
  state?: ShopState;
  then?: (page: Page) => Promise<void>;
  scrollText?: RegExp;
}

const FUNNEL = /থেকে অর্ডার|from visit to order|এখনো কেউ|Nobody has opened/;

export function incompletePairs(): IncompletePair[] {
  const pair = (
    screen: string,
    path: string,
    more: Omit<Partial<IncompletePair>, 'state'> & {
      state?: ShopState | ((language: Language) => ShopState);
    } = {},
  ): IncompletePair[] => {
    const at = (device: IncompletePair['device'], language: Language): IncompletePair => ({
      ...more,
      name: more.name ?? screen,
      screen,
      device,
      language,
      path,
      state: {
        incomplete: drawnIncomplete(language),
        ...(typeof more.state === 'function' ? more.state(language) : more.state),
      },
    });
    return [at('phone', 'bn'), at('desktop', 'en')];
  };
  const today = async (page: Page) => {
    await page
      .getByRole('main')
      .getByRole('button', { name: /^(আজ|Today)$/ })
      .click();
  };
  return [
    ...pair('mo2-orders', '/orders'),
    ...pair('mo2-incomplete', '/orders/incomplete'),
    ...pair('mo2-incomplete-none', '/orders/incomplete', { state: { incomplete: { items: [] } } }),
    ...pair('mo2-one', `/orders/incomplete/${INCOMPLETE_FIRST}`),
    ...pair('mo2-one-staff', `/orders/incomplete/${INCOMPLETE_FIRST}`, {
      state: { isOwner: false, signIn: 'staff', permissions: ['orders:read'] },
    }),
    ...pair('mo2-prefilled', `/orders/new?from=${INCOMPLETE_FIRST}`),
    // The order made from Nusrat's: it has left the list.
    ...pair('mo2-made', '/orders/incomplete?made=261207-0012', {
      state: (language) => ({
        incomplete: {
          items: drawnIncomplete(language).items.filter((each) => each.id !== INCOMPLETE_FIRST),
        },
      }),
    }),
    ...pair('mo2-home', '', { state: { home: homeFunnel('forms') } }),
    ...pair('mo2-home', '', {
      name: 'mo2-home-card',
      state: { home: homeFunnel('forms') },
      scrollText: FUNNEL,
    }),
    ...pair('mo2-home-phones', '', { state: { home: homeFunnel('phones') }, scrollText: FUNNEL }),
    ...pair('mo2-home-today', '', {
      state: { home: homeFunnel('today', 0) },
      then: today,
      scrollText: FUNNEL,
    }),
    ...pair('mo2-home-none', '', { state: { home: homeFunnel('none', 0) }, scrollText: FUNNEL }),
  ];
}
