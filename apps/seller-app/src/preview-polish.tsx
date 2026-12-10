import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HubContext, type Failure, type Hub } from './hub/hub-context';
import type { HubApi } from './hub/hub-api';
import type { OrderPage, OrderSummary } from './hub/model';
import { B2Preview } from './hub/preview-b2';
import { PREVIEW_HUB } from './hub/preview-hub';
import { HomePreview } from './hub/preview-values';
import { OrdersScreen } from './hub/screens/orders';
import { UpdateReady } from './hub/ui/update-ready';
import { hw } from './hub/words';
import { NetContext, NetProvider, previewNet } from './lib/net';
import { PayoutsBody } from './payments/screens/payment-pages';

const nothing = (): void => undefined;

/** The sketch's moment, as the other previews keep it (10:42 in Dhaka on 3 December). */
const NOW = '2026-12-03T04:42:00.000Z';

/** W94's three orders waiting to be confirmed (its photos are grey tiles in the comparison). */
function order(
  id: string,
  name: string,
  total: string,
  item: string,
  minutes: number,
): OrderSummary {
  return {
    id,
    orderNumber: `261203-000${id}`,
    status: 'pending',
    fulfillmentStatus: 'unfulfilled',
    source: 'storefront',
    fulfilmentType: 'delivery',
    customerName: name,
    customerPhone: '01711234567',
    customerErased: false,
    items: 1,
    grandTotal: total,
    holdUntil: null,
    createdAt: new Date(Date.parse(NOW) - minutes * 60_000).toISOString(),
    access: 'open',
    unansweredCalls: 0,
    parcel: null,
    deliveryAddress: null,
    area: null,
    short: '0',
    thumbs: [],
    firstItem: item,
  };
}

const WAITING = [
  order('7', 'রুমানা আক্তার', '1970', 'চিকনকারি কুর্তি', 2),
  order('5', 'মারিয়া আহমেদ', '1850', 'পাঞ্জাবি · XL', 40),
  order('4', 'আরিফ রহমান', '720', 'পোলো শার্ট', 75),
];

/** ordTabs()'s counts: 2 to confirm, 3 confirmed, 5 shipped. */
const COUNTS: Readonly<Record<string, number>> = { pending: 2, confirmed: 3, shipped: 5 };

/** A shop whose orders answer with W94's, read before the connection went (nothing else answers). */
const ORDERS_HUB: Hub = {
  ...PREVIEW_HUB,
  api: new Proxy(
    {},
    {
      get:
        (_, name) =>
        (query?: string): Promise<unknown> => {
          if (name === 'incomplete') return Promise.resolve([]);
          if (name !== 'orders') return new Promise<never>(() => undefined);
          const status = new URLSearchParams(query ?? '').get('status') ?? '';
          const page: OrderPage = {
            orders: WAITING,
            page: 1,
            limit: 20,
            total: COUNTS[status] ?? 0,
            pages: 1,
          };
          return Promise.resolve(page);
        },
    },
  ) as HubApi,
};

const Stack = createNativeStackNavigator();

/** C-94, C-95: the real Orders tab, its list read before the phone went offline, then just back. */
function OrdersPreview(props: { state: 'offline' | 'back' }): React.JSX.Element {
  return (
    <NetContext.Provider value={previewNet(props.state)}>
      <HubContext.Provider value={ORDERS_HUB}>
        <NavigationContainer>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Orders" component={OrdersScreen} />
          </Stack.Navigator>
        </NavigationContainer>
      </HubContext.Provider>
    </NetContext.Provider>
  );
}

/** C-96: the couriers' payouts, never loaded, no internet. */
const OFFLINE: Failure = {
  offline: true,
  text: hw('offlineTap'),
  code: null,
  requestId: null,
  details: {},
};

/** C-92: Home with a newer Lytro downloaded, its card just above the tab bar (76dp, as the sketch's nav). */
function UpdatePreview(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <HomePreview />
      <UpdateReady bottom={insets.bottom + 76} onUpdate={nothing} />
    </View>
  );
}

export const POLISH_PREVIEWS = ['C-92', 'C-94', 'C-95', 'C-96', 'C-97'] as const;
export type PolishPreviewId = (typeof POLISH_PREVIEWS)[number];

/** LYTRO_PREVIEW builds only (compare/): the polish's new screens with the sketch's values. */
export function PolishPreview(props: { id: PolishPreviewId }): React.JSX.Element {
  switch (props.id) {
    case 'C-92':
      return <UpdatePreview />;
    case 'C-94':
      return <OrdersPreview state="offline" />;
    case 'C-95':
      return <OrdersPreview state="back" />;
    case 'C-96':
      // The app's own provider, offline: the never-loaded page keeps the page's bar away (C-96).
      return (
        <NetProvider online={false} pageBars>
          <HubContext.Provider value={PREVIEW_HUB}>
            <PayoutsBody
              rows={[]}
              loading={false}
              failure={OFFLINE}
              noCourier={false}
              mayConnect
              onBack={nothing}
              onOpen={nothing}
              onConnect={nothing}
              onMore={nothing}
              onRetry={nothing}
            />
          </HubContext.Provider>
        </NetProvider>
      );
    case 'C-97':
      // C-61's sheet as built (the method, the sender, the due line), typed in, with no internet; the page under it
      // drawn without its own bar, as W97 draws it.
      return (
        <NetContext.Provider value={{ ...previewNet('offline'), pageBars: false }}>
          <B2Preview id="C-61" />
        </NetContext.Provider>
      );
  }
}
