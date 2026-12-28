import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FormPreview } from '../catalogue/preview-values';
import { CategoriesPreview } from '../categories/preview-values';
import { HubContext, type Hub } from '../hub/hub-context';
import type { HubApi } from '../hub/hub-api';
import type { Order, OrderPage, OrderSummary } from '../hub/model';
import { PREVIEW_HUB } from '../hub/preview-hub';
import { ocSample } from '../hub/preview-oc';
import { HomePreview, OrderPreview } from '../hub/preview-values';
import { choicesOf } from '../hub/rules';
import { OrderBody } from '../hub/screens/order';
import { OrdersScreen } from '../hub/screens/orders';
import { Btn } from '../hub/ui/kit';
import { color } from '../ui/theme';
import type { LimitSheet, OverQuotaView } from './model';
import {
  addonLine,
  homeCardOf,
  ownerOnlyView,
  sheetViewOf,
  trialSheetOf,
  unlockAsk,
  unlockLabel,
} from './rules';
import {
  HomeLockCard,
  LimitSheetModal,
  LockCard,
  OpenLockBtn,
  OwnerOnlySheet,
  TrialLimitSheet,
  UnlockSheet,
} from './ui';
import { FilesBody } from './files';
import type { BiggestFile } from './model';
import { ow } from './words';

const nothing = (): void => undefined;

/** The over-quota sketch's screens the preview build draws (OVER-QUOTA-ORDERS-DESIGN §6; the Play ones wait). */
export const OQ_PREVIEWS = [
  'OQ-01',
  'OQ-02',
  'OQ-03',
  'OQ-04',
  'OQ-05',
  'OQ-06',
  'OQ-07',
  'OQ-08',
  'OQ-P1',
  'OQ-P2',
  'OQ-P3',
  'OQ-P4',
  'OQ-S1',
  // A trial past its products or storage (the owner, 2026-12-25): a plan only.
  'OQ-P5',
  'OQ-S4',
] as const;
export type OqPreviewId = (typeof OQ_PREVIEWS)[number];

/** A Basic shop's month (`oq-*`): 5 orders a month, 7 received, 2 locked, 4,350 credits, 1,000 an unlock. */
const BASIC: OverQuotaView = {
  orders: { quota: 5, received: 7, locked: 2, trial: false, cycleEnd: '2027-01-03T18:00:00.000Z' },
  rates: { unlock: '10.00', product: '2.50', mb: '0.50', seat: '49.00' },
  credits: '43.50',
  autoUnlock: false,
  autoPayStorage: false,
  canPay: true,
};
const TRIAL: OverQuotaView = { ...BASIC, orders: { ...BASIC.orders, trial: true } };
const SHORT: OverQuotaView = { ...BASIC, credits: '4.00' };

/** The sketch's moment (C-12's list): 10:42 in Dhaka on 3 December. */
const NOW = '2026-12-03T04:42:00.000Z';

/** OQ-01's rows: ORD[0] and ORD[1] locked (the closed padlock and the masked phone), the typed one open. */
function row(input: {
  id: string;
  name: string;
  total: string;
  item: string;
  minutes: number;
  locked: boolean;
}): OrderSummary {
  return {
    id: input.id,
    orderNumber: `261203-000${input.id}`,
    status: 'pending',
    fulfillmentStatus: 'unfulfilled',
    source: input.locked ? 'storefront' : 'dashboard',
    fulfilmentType: 'delivery',
    customerName: input.locked ? input.name.slice(0, 1) + '•••' : input.name,
    customerPhone: input.locked ? '017•••••567' : '01711234567',
    customerErased: false,
    items: 1,
    grandTotal: input.total,
    holdUntil: null,
    createdAt: new Date(Date.parse(NOW) - input.minutes * 60_000).toISOString(),
    access: input.locked ? 'locked' : 'open',
    lockReason: input.locked ? 'quota' : null,
    unansweredCalls: 0,
    parcel: null,
    deliveryAddress: null,
    area: null,
    short: '0',
    thumbs: [],
    firstItem: input.item,
  };
}

const ROWS = [
  row({
    id: '7',
    name: 'রুমানা আক্তার',
    total: '1320',
    item: 'চিকনকারি কুর্তি · M',
    minutes: 2,
    locked: true,
  }),
  row({
    id: '6',
    name: 'সাদিয়া ইসলাম',
    total: '2450',
    item: 'শাড়ি · ফ্রি সাইজ',
    minutes: 18,
    locked: true,
  }),
  row({
    id: '3',
    name: 'মারিয়া আহমেদ',
    total: '1850',
    item: 'পাঞ্জাবি · XL · নিজে লেখা',
    minutes: 40,
    locked: false,
  }),
];

/** ordTabs()'s counts: 2 to confirm, 3 confirmed, 5 shipped. */
const COUNTS: Readonly<Record<string, number>> = { pending: 2, confirmed: 3, shipped: 5 };

/** A shop whose orders answer with OQ-01's rows and whose month answers as `view` (nothing else answers). */
function ordersHub(view: OverQuotaView): Hub {
  const never = (): Promise<never> => new Promise<never>(() => undefined);
  return {
    ...PREVIEW_HUB,
    api: new Proxy(
      {},
      {
        get:
          (_, name) =>
          (query?: string): Promise<unknown> => {
            if (name === 'incomplete') return Promise.resolve([]);
            if (name !== 'orders') return never();
            const status = new URLSearchParams(query ?? '').get('status') ?? '';
            const page: OrderPage = {
              orders: ROWS,
              page: 1,
              limit: 20,
              total: COUNTS[status] ?? 0,
              pages: 1,
            };
            return Promise.resolve(page);
          },
      },
    ) as HubApi,
    client: new Proxy(
      {},
      {
        get:
          (_, name) =>
          (path?: string): Promise<unknown> =>
            name === 'get' && path === '/over-quota' ? Promise.resolve(view) : never(),
      },
    ) as Hub['client'],
  };
}

const Stack = createNativeStackNavigator();

/** OQ-01, OQ-08: the real Orders tab, two orders locked past the month's (or the trial's) 5. */
function OrdersPreview(props: { view: OverQuotaView }): React.JSX.Element {
  return (
    <HubContext.Provider value={ordersHub(props.view)}>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Orders" component={OrdersScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </HubContext.Provider>
  );
}

/** OQ-02's order: C-15's #261203-0007 with OC's chips, from the shop at 10:40, masked (`oqCust`). */
const LOCKED: Order = {
  ...ocSample(),
  source: 'storefront',
  access: 'locked',
  lockReason: 'quota',
  customerName: 'র•••',
  customerPhone: '017•••••567',
  deliveryAddress: null,
  district: { id: 1, nameEn: 'Dhaka', nameBn: 'ঢাকা' },
};

/** OQ-02, OQ-05, OQ-06 (and OQ-03 under its sheet): the locked order, its card on top, the card's first way at its foot. */
function LockedOrder(props: { view: OverQuotaView; sheet?: boolean }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const way = props.view.orders.trial ? 'trial' : props.view === SHORT ? 'short' : 'pay';
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      <View style={{ flex: 1, backgroundColor: color.surface }}>
        <OrderBody
          order={LOCKED}
          can={choicesOf(LOCKED, { isOwner: true, permissions: [] })}
          now={new Date('2026-12-15T05:00:00.000Z')}
          onBack={nothing}
          onMenu={nothing}
          onCall={nothing}
          onWhatsapp={nothing}
          onCheck={nothing}
          onCopy={nothing}
          onSync={nothing}
          top={
            <LockCard
              view={props.view}
              onUnlock={nothing}
              onUpgrade={nothing}
              onTopUp={nothing}
              onPlan={nothing}
            />
          }
        />
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            paddingTop: 12,
            paddingHorizontal: 16,
            paddingBottom: 30 + insets.bottom - Math.min(insets.bottom, 20),
            backgroundColor: color.surfaceContainer,
            flexDirection: 'row',
            gap: 10,
            alignItems: 'center',
          }}
        >
          {way === 'trial' ? (
            <Btn label={ow('choosePlan')} onPress={nothing} style={{ flex: 1 }} />
          ) : way === 'short' ? (
            <Btn label={ow('topUp')} onPress={nothing} style={{ flex: 1 }} />
          ) : (
            <OpenLockBtn
              label={unlockLabel(props.view.rates.unlock)}
              onPress={nothing}
              style={{ flex: 1, alignSelf: 'auto', paddingHorizontal: 14 }}
            />
          )}
        </View>
        {props.sheet ? (
          <UnlockSheet
            open
            ask={unlockAsk(props.view.rates.unlock, props.view.credits)}
            label={unlockLabel(props.view.rates.unlock)}
            busy={false}
            failure={null}
            onUnlock={nothing}
            onClose={nothing}
          />
        ) : null}
      </View>
    </HubContext.Provider>
  );
}

/** OQ-P1…OQ-P4's sheets: the product and its photos past the limits (400), short (100 of 400), editing (150). */
const PRODUCT_SHEET: LimitSheet = {
  kind: 'product',
  products: 10,
  product: 250,
  storageMb: 3,
  storage: 150,
  limitMb: 50,
  total: 400,
  balance: 4350,
};
const EDIT_SHEET: LimitSheet = {
  kind: 'product',
  products: null,
  product: 0,
  storageMb: 3,
  storage: 150,
  limitMb: 50,
  total: 150,
  balance: 4350,
};
/** OQ-S1: a category's picture, 2 MB past the storage, 100 credits. */
const STORAGE_SHEET: LimitSheet = {
  kind: 'storage',
  limitMb: 50,
  mb: 2,
  total: 100,
  balance: 4350,
};
/** The add-ons on sale, as the console sells them: +500 products ৳149, +1,024 MB ৳29. */
const ADDONS = {
  products: addonLine('products', 500, '149'),
  storage: addonLine('storage', 1024, '29'),
};

function Sheet(props: { sheet: LimitSheet; edit?: boolean }): React.JSX.Element {
  return (
    <LimitSheetModal
      open
      view={sheetViewOf(props.sheet, props.edit === true)}
      busy={false}
      failure={null}
      addons={ADDONS}
      askOnce={props.sheet.kind === 'storage' ? { on: false, onChange: nothing } : null}
      onUse={nothing}
      onUpgrade={nothing}
      onTopUp={nothing}
      onAddons={nothing}
      onClose={nothing}
    />
  );
}

/**
 * LYTRO_PREVIEW builds only (compare/): OVER-QUOTA-ORDERS-DESIGN's screens with the sketch's values -- the orders
 * locked past a Basic shop's 5 a month (and a trial's), unlocking them, Home's card, and the limits' sheets.
 */
export function OqPreview(props: { id: OqPreviewId }): React.JSX.Element {
  switch (props.id) {
    case 'OQ-01':
      return <OrdersPreview view={BASIC} />;
    case 'OQ-08':
      return <OrdersPreview view={TRIAL} />;
    case 'OQ-02':
      return <LockedOrder view={BASIC} />;
    case 'OQ-03':
      return <LockedOrder view={BASIC} sheet />;
    case 'OQ-05':
      return <LockedOrder view={TRIAL} />;
    case 'OQ-06':
      return <LockedOrder view={SHORT} />;
    case 'OQ-07':
      return (
        <OrderPreview
          toast={ow('unlocked', { credits: unlockAsk(BASIC.rates.unlock, '0').take })}
        />
      );
    case 'OQ-04': {
      const card = homeCardOf(BASIC);
      return (
        <HomePreview
          pill={{ kind: 'basic', name: 'বেসিক', days: 0 }}
          balance={BASIC.credits}
          sales="4850"
          quota={
            card ? (
              <HomeLockCard
                view={BASIC}
                {...card}
                onUnlockAll={nothing}
                onUpgrade={nothing}
                onTopUp={nothing}
                onPlan={nothing}
              />
            ) : null
          }
        />
      );
    }
    case 'OQ-P1':
      return (
        <View style={{ flex: 1 }}>
          <FormPreview />
          <Sheet sheet={PRODUCT_SHEET} />
        </View>
      );
    case 'OQ-P2':
      return (
        <View style={{ flex: 1 }}>
          <FormPreview />
          <Sheet sheet={{ ...PRODUCT_SHEET, balance: 100 }} />
        </View>
      );
    case 'OQ-P3': {
      const owner = ownerOnlyView('product', 10);
      return (
        <View style={{ flex: 1 }}>
          <FormPreview />
          <OwnerOnlySheet open title={owner.title} sub={owner.sub} onClose={nothing} />
        </View>
      );
    }
    case 'OQ-P4':
      return (
        <View style={{ flex: 1 }}>
          <FormPreview edit />
          <Sheet sheet={EDIT_SHEET} edit />
        </View>
      );
    case 'OQ-P5': {
      // A trial's 25 products full: a plan only; what was typed stays on the form.
      const trial = trialSheetOf({ kind: 'product', count: 25 });
      return (
        <View style={{ flex: 1 }}>
          <FormPreview />
          <TrialLimitSheet open {...trial} onPlan={nothing} onClose={nothing} />
        </View>
      );
    }
    case 'OQ-S4': {
      // A category's picture past the trial's 500 MB.
      const trial = trialSheetOf({ kind: 'storage', count: 500 });
      return (
        <View style={{ flex: 1 }}>
          <CategoriesPreview />
          <TrialLimitSheet open {...trial} onPlan={nothing} onClose={nothing} />
        </View>
      );
    }
    case 'OQ-S1':
      return (
        <View style={{ flex: 1 }}>
          <CategoriesPreview />
          <HubContext.Provider value={PREVIEW_HUB}>
            <Sheet sheet={STORAGE_SHEET} />
          </HubContext.Provider>
        </View>
      );
  }
}

const MB_BYTES = 1024 * 1024;
/** A file as GET /media/biggest answers it, with the sketch's figures. */
function file(
  id: string,
  mb: number,
  kind: 'image' | 'video',
  usedBy: { name: string; photo: number | null } | null,
  logo = false,
): BiggestFile {
  return {
    id,
    kind,
    bytes: Math.round(mb * MB_BYTES),
    urls: null,
    uses: {
      products: kind === 'image' && !logo ? 1 : 0,
      videos: kind === 'video' ? 1 : 0,
      categories: 0,
      swatches: 0,
      sizeCharts: 0,
      logo,
      brand: false,
    },
    usedBy,
  };
}

/** OQ-F1, OQ-F2 with the sketch's values: Basic leaves 30 MB extra, 1,500 a month; 80 MB of Basic's 50; six files. */
const FILES: BiggestFile[] = [
  file('f1', 21.4, 'video', { name: 'কটন পাঞ্জাবি', photo: null }),
  file('f2', 16.2, 'video', { name: 'জামদানি শাড়ি', photo: null }),
  file('f3', 6.4, 'image', { name: 'চিকনকারি কুর্তি', photo: 1 }),
  file('f4', 5.9, 'image', { name: 'পোলো শার্ট', photo: 3 }),
  file('f5', 5.1, 'image', { name: 'প্রিন্টেড শার্ট', photo: 1 }),
  file('f6', 0.4, 'image', null, true),
];

/** OQ-F1 (the list) and OQ-F2 (deleting the biggest asks first). */
export function FilesPreview(props: { deleting?: boolean }): React.JSX.Element {
  return (
    <FilesBody
      extra={{ planName: 'বেসিক', extraMb: 30, monthly: 1500, limitMb: 50 }}
      usedBytes={80 * MB_BYTES}
      files={FILES}
      deleting={props.deleting ? (FILES[0] ?? null) : null}
      busy={false}
      onDelete={nothing}
      onKeep={nothing}
      onConfirm={nothing}
    />
  );
}
