import type { ConsoleState } from './support/mock-api';

// VISIT-COUNTER-PLAN VC-10: the sketch's "Visit counter" group beside the console showing the same: the shop list's
// visit columns and filter, and a shop's visits card, with visits and with none. compare.spec.ts takes these.
// MORE-ORDERS-PLAN MO-6 (PR 2): the card now opens with the funnel, so the shop with visits pairs with `mo2-vc-shop`.

export interface VisitPair {
  screen: string;
  path: string;
  state?: ConsoleState;
  only?: ('phone' | 'tablet' | 'desktop')[];
}

export const VISIT_PAIRS: VisitPair[] = [
  { screen: 'vc-shops', path: '/shops' },
  { screen: 'vc-shops-some', path: '/shops?visits=some', only: ['desktop'] },
  { screen: 'vc-shops-none-f', path: '/shops?visits=none', only: ['desktop'] },
  { screen: 'mo2-vc-shop', path: '/shops/ten-0001' },
  { screen: 'vc-shop-none', path: '/shops/ten-0012', only: ['desktop', 'phone'] },
];
