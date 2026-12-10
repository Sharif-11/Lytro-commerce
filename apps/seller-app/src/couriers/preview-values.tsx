import { View } from 'react-native';
import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import { color } from '../ui/theme';
import type { CourierAdapter, CourierConnection } from './model';
import { CouriersBody } from './screens/couriers';
import { ConnectSheetBody } from './screens/sheets';

const nothing = (): void => undefined;

/** The sketch's moment: 10:42 in Dhaka on 3 December (its status bar). */
const NOW = new Date('2026-12-03T04:42:00.000Z');

function adapter(
  change: Partial<CourierAdapter> & Pick<CourierAdapter, 'key' | 'name'>,
): CourierAdapter {
  return {
    credentialFields: [],
    needsArea: false,
    needsThana: false,
    hasStores: false,
    addsStores: false,
    hasPlaces: false,
    takesWeight: false,
    canCancel: false,
    retiring: false,
    ...change,
  };
}

/** The three couriers the server offers, with what each asks for. */
const ADAPTERS: CourierAdapter[] = [
  adapter({ key: 'steadfast', name: 'Steadfast', credentialFields: ['apiKey', 'secretKey'] }),
  adapter({
    key: 'pathao',
    name: 'Pathao',
    credentialFields: ['clientId', 'clientSecret', 'username', 'password'],
    hasStores: true,
    addsStores: true,
    hasPlaces: true,
    takesWeight: true,
    canCancel: true,
  }),
  adapter({
    key: 'redx',
    name: 'RedX',
    credentialFields: ['apiToken'],
    needsArea: true,
    hasStores: true,
  }),
];

function connection(
  change: Partial<CourierConnection> & Pick<CourierConnection, 'courierKey' | 'name'>,
): CourierConnection {
  return {
    isDefault: false,
    hasCredentials: true,
    state: 'active',
    connectedAt: '2026-11-20T06:00:00.000Z',
    messages: 'arriving',
    lastMessageAt: null,
    messagesMissedAt: null,
    pickupStore: null,
    retiring: false,
    suggestedKey: null,
    backSince: null,
    asksByOrderNumber: false,
    ...change,
  };
}

/** F-08: Steadfast the default, its last message 2 days ago; Pathao from মেঘ ফ্যাশন মিরপুর; RedX not connected. */
const CONNECTIONS: CourierConnection[] = [
  connection({
    courierKey: 'steadfast',
    name: 'Steadfast',
    isDefault: true,
    lastMessageAt: '2026-12-01T04:42:00.000Z',
    asksByOrderNumber: true,
  }),
  connection({
    courierKey: 'pathao',
    name: 'Pathao',
    lastMessageAt: '2026-12-03T03:42:00.000Z',
    pickupStore: { id: 's1', name: 'মেঘ ফ্যাশন মিরপুর' },
  }),
];

/** F-08 and F-09 (RedX's connect sheet, a token pasted) with the sketch's values; no server. */
export function CouriersPreview(props: { id: 'F-08' | 'F-09' }): React.JSX.Element {
  const redx = ADAPTERS[2] as CourierAdapter;
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      <View style={{ flex: 1, backgroundColor: color.surface }}>
        <CouriersBody
          connections={CONNECTIONS}
          adapters={ADAPTERS}
          loading={false}
          failure={null}
          manage
          inSetup={false}
          now={NOW}
          onRetry={nothing}
          onOpen={nothing}
          onConnect={nothing}
          sheets={
            props.id === 'F-09' ? (
              <ConnectSheetBody
                open
                adapter={redx}
                mode="connect"
                values={{ apiToken: 'eyJhbGciOi' }}
                onValue={nothing}
                busy={false}
                refusal={null}
                inSetup={false}
                onSend={nothing}
                onClose={nothing}
                focusLook
              />
            ) : null
          }
        />
      </View>
    </HubContext.Provider>
  );
}
