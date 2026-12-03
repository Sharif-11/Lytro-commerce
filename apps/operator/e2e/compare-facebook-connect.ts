import { RAHIM } from './support/console-data';
import { metaSettings, rahimConnection } from './support/meta-mock';
import type { ConsoleState } from './support/mock-api';

// FACEBOOK-CONNECT-PLAN FC-40, FC-41: the sketch's console screens of "Facebook connect" beside the console showing the
// same: Settings › Meta app and the shop page's Facebook card. compare.spec.ts takes these.

export interface FacebookConnectConsolePair {
  screen: string;
  path: string;
  state?: ConsoleState;
  only?: ('phone' | 'tablet' | 'desktop')[];
}

export const FACEBOOK_CONNECT_PAIRS: FacebookConnectConsolePair[] = [
  { screen: 'fcc-settings', path: '/settings/meta-app', state: { settings: metaSettings() } },
  {
    screen: 'fcc-shop',
    path: `/shops/${RAHIM}`,
    state: { metaConnections: { [RAHIM]: rahimConnection() } },
    only: ['desktop', 'phone'],
  },
];
