import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HubContext } from './hub/hub-context';
import type { Order } from './hub/model';
import { PREVIEW_HUB } from './hub/preview-hub';
import type { NoticeView, ActivityEntry } from './notices/model';
import { ActivityBody, NoticeBody, NoticesBody } from './notices/screens/notices';
import type { CourierPayout, ListenerPhones, PhoneReceipt, ShopPayment } from './payments/model';
import {
  PaymentBody,
  PayoutBody,
  PayoutsBody,
  ReceiptBody,
} from './payments/screens/payment-pages';
import { ApproveSheet, RejectSheet } from './payments/screens/payment-sheets';
import { PaymentsBody } from './payments/screens/payments';
import type { PaymentTab } from './payments/rules';
import { tabsFor } from './payments/rules';
import type {
  InventoryFigures,
  Purchase,
  PurchaseSummary,
  ShopBatch,
  Supplier,
} from './purchasing/model';
import { PurchaseForm, ReceiveSheet } from './purchasing/screens/purchase';
import { PurchasesBody } from './purchasing/screens/purchases';
import { ExpiringBody, StockValueBody } from './purchasing/screens/stock-pages';
import { SuppliersBody } from './purchasing/screens/suppliers';
import type { BestSeller, SalesBucketRow, SalesRead } from './sales/model';
import { ProductSalesBody } from './sales/screens/product-sales';
import { SalesBody } from './sales/screens/sales';
import type { PreviewScreenId } from './lib/preview-link';
import { color } from './ui/theme';

const nothing = (): void => undefined;
const never = (): Promise<void> => new Promise<void>(() => undefined);

/** The sketch's moment: 10:42 in Dhaka on 3 December (its status bar). */
const NOW = new Date('2026-12-03T04:42:00.000Z');

/** The sketch's customers of its orders (C22, W69): GET /payments names them since the polish. */
const CUSTOMERS: Readonly<Record<string, string>> = {
  '261203-0003': 'মারিয়া আহমেদ',
  '261202-0018': 'আরিফ রহমান',
  '261203-0001': 'আরিফ রহমান',
  '261202-0016': 'তানিয়া',
};

/** A payment as GET /payments gives it, the sketch's values. */
function payment(
  id: string,
  method: ShopPayment['method'],
  amount: string,
  sender: string,
  trx: string,
  orderNumber: string,
  at: string,
  status: ShopPayment['status'] = 'to_verify',
): ShopPayment {
  return {
    id,
    kind: 'session',
    status,
    order: { id: `o-${id}`, orderNumber, customerName: CUSTOMERS[orderNumber] ?? null },
    method,
    amount,
    senderNumber: sender,
    transactionId: trx,
    at,
    source: 'checkout',
    verificationLevel: status === 'verified' ? 'listener' : null,
    decidedBy: null,
    decidedAt: status === 'verified' ? at : null,
    rejectReason: null,
    note: null,
    test: false,
    reviewReason: null,
    receipt: null,
  };
}

const WAITING = [
  // The phone read its SMS, so no "no SMS yet" line under it (C-28 draws none).
  {
    ...payment(
      'p1',
      'bkash',
      '500',
      '01712345678',
      '9F7KQ2LM1A',
      '261203-0003',
      '2026-12-03T04:31:00.000Z',
    ),
    receipt: { amount: '500', senderNumber: '01712345678', receivedAt: '2026-12-03T04:31:00.000Z' },
  },
  payment(
    'p2',
    'nagad',
    '1000',
    '01912345678',
    '7H3P9XW2',
    '261202-0018',
    '2026-12-02T09:10:00.000Z',
  ),
];

/** One phone, seen a few minutes ago: the payments' line says it is online. */
const PHONES: ListenerPhones = {
  devices: [
    {
      id: 'ph1',
      name: 'Redmi Note 11',
      model: null,
      pairedAt: '2026-11-01T06:00:00.000Z',
      lastSeenAt: '2026-12-03T04:38:00.000Z',
      online: true,
      status: 'active',
    },
  ],
  active: 1,
  limit: 1,
};

/** C-28b: the waiting payments, and the tabs for someone who may verify. */
function Payments(props: {
  tab?: PaymentTab;
  payments?: ShopPayment[];
  receipts?: PhoneReceipt[];
}): React.JSX.Element {
  return (
    <PaymentsBody
      tab={props.tab ?? 'verify'}
      tabs={tabsFor(true)}
      waiting={4}
      payments={props.payments ?? WAITING}
      receipts={props.receipts ?? []}
      total={{ count: 12, amount: '18450' }}
      loading={false}
      failure={null}
      phones={PHONES}
      methods={[{ enabled: true, way: 'listener' }]}
      nothingYet={false}
      canDecide
      mayPair
      mayMethods
      searching={false}
      typed=""
      filtered={false}
      now={NOW}
      onBack={nothing}
      onTab={nothing}
      onSearch={nothing}
      onTyped={nothing}
      onFilter={nothing}
      onApprove={nothing}
      onReject={nothing}
      onOpen={nothing}
      onReceipt={nothing}
      onPhones={nothing}
      onAddAccount={nothing}
      onMore={nothing}
      onRetry={nothing}
    />
  );
}

/** The order the approve sheet reads: its customer and what is due. */
const MARIA = { customerName: 'মারিয়া আহমেদ', due: '500' } as unknown as Order;

const PAYOUTS: CourierPayout[] = [
  [
    'po1',
    'steadfast',
    'SF-PO-88213',
    '18240',
    '940',
    '19180',
    'bKash',
    '2026-12-02T06:00:00.000Z',
    14,
    12,
  ],
  ['po2', 'pathao', 'PT-PO-10233', '11605', null, null, 'ব্যাংক', '2026-11-30T06:00:00.000Z', 9, 9],
  [
    'po3',
    'steadfast',
    'SF-PO-87001',
    '14900',
    null,
    null,
    'bKash',
    '2026-11-28T06:00:00.000Z',
    11,
    10,
  ],
].map(([id, courierKey, payoutId, amount, charges, total, method, paidAt, parcels, ours]) => ({
  id: id as string,
  courierKey: courierKey as string,
  payoutId: payoutId as string,
  amount: amount as string,
  charges: charges as string | null,
  total: total as string | null,
  method: method as string,
  paidAt: paidAt as string,
  madeAt: '2026-12-01T06:00:00.000Z',
  parcels: parcels as number,
  ours: ours as number,
}));

const MONTHS = ['07', '08', '09', '10', '11', '12'];
const REVENUE = [62000, 78000, 91000, 84000, 102000, 124500];

function bucket(month: string, revenue: number, orders: number): SalesBucketRow {
  return {
    from: `2026-${month}-01`,
    to: `2026-${month}-28`,
    orders,
    units: [{ unit: 'piece', quantity: String(orders) }],
    revenue: String(revenue),
    tax: '0',
    deliveryCharges: '0',
    courierCharges: '0',
    unknownCourierCharges: 0,
  };
}

const SALES: SalesRead = {
  dateFrom: '2026-12-01',
  dateTo: '2026-12-03',
  bucket: 'month',
  productId: null,
  buckets: MONTHS.map((month, index) => bucket(month, REVENUE[index] ?? 0, 40 + index * 9)),
  totals: {
    orders: 86,
    units: [{ unit: 'piece', quantity: '120' }],
    revenue: '124500',
    tax: '0',
    deliveryCharges: '0',
    courierCharges: '0',
    unknownCourierCharges: 0,
    profit: { revenueLessTax: '124500', costOfGoods: '86300', profit: '38200', unknownCost: 0 },
  },
};

const BEST: BestSeller[] = [
  {
    productId: 'b1',
    name: 'চিকনকারি কুর্তি',
    kind: 'standard',
    stockUnit: 'piece',
    units: '18',
    revenue: '22500',
    orders: 16,
  },
  {
    productId: 'b2',
    name: 'সুতি শাড়ি',
    kind: 'standard',
    stockUnit: 'piece',
    units: '9',
    revenue: '22050',
    orders: 9,
  },
];

function notice(
  id: string,
  title: string,
  category: NoticeView['category'],
  severity: NoticeView['severity'],
  read: boolean,
  publishedAt: string,
  extra: Partial<NoticeView> = {},
): NoticeView {
  return {
    id,
    category,
    severity,
    title,
    body: 'প্রতি পার্ট **৳0.55** থেকে **৳0.50** হচ্ছে। আগে কেনা ব্যালেন্স আগের মতোই চলবে। নতুন রেট 1 জানুয়ারি রাত 12টা থেকে।',
    language: 'bn',
    pinned: false,
    requiresAck: false,
    acknowledgedAt: null,
    publishedAt,
    endsAt: null,
    editedAt: null,
    windowStartsAt: null,
    windowEndsAt: null,
    read,
    ...extra,
  };
}

const NOTICES: NoticeView[] = [
  notice(
    'n1',
    'SMS-এর রেট বদলাচ্ছে 1 জানুয়ারি থেকে',
    'rate_change',
    'important',
    false,
    '2026-12-02T06:00:00.000Z',
    {
      requiresAck: true,
    },
  ),
  notice(
    'n2',
    'রাত 2টায় মেইনটেন্যান্স',
    'maintenance',
    'info',
    false,
    '2026-12-01T06:00:00.000Z',
    {
      windowStartsAt: '2026-12-04T20:00:00.000Z',
      windowEndsAt: '2026-12-04T20:30:00.000Z',
    },
  ),
  notice('n3', 'অ্যাপে ভিডিও টিউটোরিয়াল', 'new_feature', 'info', true, '2026-11-27T06:00:00.000Z'),
];

function entry(
  id: string,
  actorName: string | null,
  action: string,
  summary: unknown,
  createdAt: string,
): ActivityEntry {
  return {
    id,
    actorType: actorName ? 'user' : 'system',
    actorId: null,
    actorName,
    action,
    targetType: null,
    targetId: null,
    result: 'success',
    summary,
    createdAt,
  };
}

const PURCHASES: PurchaseSummary[] = [
  ['pu1', 'রহমান টেক্সটাইল', 'ordered', 3, '28400', '2026-12-08', []],
  [
    'pu2',
    'নিউ মার্কেট হোলসেল',
    'partially_received',
    2,
    '9600',
    null,
    [{ unit: 'piece', quantity: '12' }],
  ],
  ['pu3', 'ঢাকা থ্রেড', 'received', 4, '15200', null, []],
].map(([id, name, status, items, total, expectedOn, outstanding], index) => ({
  id: id as string,
  number: 12 - index,
  status: status as PurchaseSummary['status'],
  supplier: { id: `s${String(index)}`, name: name as string },
  expectedOn: expectedOn as string | null,
  createdAt: '2026-12-01T06:00:00.000Z',
  orderedAt: '2026-12-01T06:00:00.000Z',
  items: items as number,
  units: [],
  outstanding: outstanding as PurchaseSummary['outstanding'],
  total: total as string,
}));

function purchaseItem(
  id: string,
  name: string,
  variant: string,
  ordered: string,
  cost: string,
): Purchase['items'][number] {
  return {
    id,
    productId: `p-${id}`,
    variantId: `v-${id}`,
    productName: name,
    optionIds: [`o-${id}`],
    stockUnit: 'piece',
    batchTracked: false,
    serialTracked: false,
    quantityOrdered: ordered,
    quantityReceived: '0',
    outstanding: ordered,
    unitCost: cost,
    total: String(Number(ordered) * Number(cost)),
  };
}

const RAHMAN: Purchase = {
  id: 'pu1',
  number: 12,
  status: 'ordered',
  supplier: { id: 's0', name: 'রহমান টেক্সটাইল' },
  expectedOn: '2026-12-08',
  notes: null,
  createdAt: '2026-12-01T06:00:00.000Z',
  updatedAt: '2026-12-01T06:00:00.000Z',
  orderedAt: '2026-12-01T06:00:00.000Z',
  closeReason: null,
  items: [
    purchaseItem('i1', 'চিকনকারি কুর্তি', 'সাদা M', '20', '720'),
    purchaseItem('i2', 'সুতি শাড়ি', 'নীল', '10', '1400'),
  ],
  products: [
    {
      productId: 'p-i1',
      splits: [{ attributeId: 'a1', name: 'রং', options: [{ id: 'o-i1', value: 'সাদা M' }] }],
    },
    {
      productId: 'p-i2',
      splits: [{ attributeId: 'a2', name: 'রং', options: [{ id: 'o-i2', value: 'নীল' }] }],
    },
  ],
  receipts: [],
  total: '28400',
};

const FIGURES: InventoryFigures = {
  dateFrom: '2026-12-01',
  dateTo: '2026-12-03',
  stockValue: {
    value: '61920',
    unknownCost: 2,
    units: [{ unit: 'piece', quantity: '86' }],
    byCategory: [],
  },
  losses: {
    value: '3910',
    byReason: [
      { reason: 'damaged', value: '1820', units: [{ unit: 'piece', quantity: '2' }] },
      { reason: 'lost', value: '650', units: [{ unit: 'piece', quantity: '1' }] },
      { reason: 'recount', value: '1440', units: [{ unit: 'piece', quantity: '2' }] },
    ],
  },
};

function batch(
  id: string,
  name: string,
  code: string,
  quantity: string,
  expiresOn: string,
  state: string,
): ShopBatch {
  return {
    id,
    productId: `p-${id}`,
    productName: name,
    variantId: `v-${id}`,
    optionIds: [],
    batchCode: code,
    expiresOn,
    quantity,
    state,
    stockUnit: 'piece',
    avgCost: '120',
  };
}

const BATCHES = {
  batches: [
    batch('b1', 'অ্যালোভেরা জেল', 'AV-2610', '4', '2026-12-01', 'expired'),
    batch('b2', 'ভিটামিন সি সিরাম', 'VC-0911', '6', '2026-12-09', 'expiring'),
    batch('b3', 'নিম ফেসওয়াশ', 'NF-1120', '12', '2026-12-24', 'expiring'),
  ],
  products: [],
};

const SUPPLIERS: Supplier[] = [
  ['রহমান টেক্সটাইল', '01712000111'],
  ['নিউ মার্কেট হোলসেল', '01819000222'],
  ['ঢাকা থ্রেড', '01911000333'],
].map(([name, phone], index) => ({
  id: `s${String(index)}`,
  name: name ?? '',
  phone: phone ?? null,
  email: null,
  postalAddress: null,
  notes: null,
  archived: false,
}));

function Purchases(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    // The শপ hub's tab bar under the section (76dp), as C2's previews leave room for it.
    <View style={{ flex: 1, paddingBottom: 76 + insets.bottom }}>
      <PurchasesBody
        segment="open"
        rows={PURCHASES}
        drafts={null}
        loading={false}
        failure={null}
        none={false}
        onSegment={nothing}
        onHub={nothing}
        onOpen={nothing}
        onSuppliers={nothing}
        onSearch={nothing}
        onAdd={nothing}
        onMore={nothing}
        onRetry={nothing}
      />
    </View>
  );
}

/** PR D's screens with the sketch's own values (LYTRO_PREVIEW builds only; nothing here talks to a server). */
function Screen(props: { id: DPreviewId }): React.JSX.Element {
  switch (props.id) {
    case 'C-28b':
      return <Payments />;
    case 'C-29b':
      return (
        <View style={{ flex: 1 }}>
          <Payments />
          <ApproveSheet
            payment={WAITING[0] as ShopPayment}
            now={NOW}
            order={MARIA}
            onClose={nothing}
            onReject={nothing}
            onApprove={never}
          />
        </View>
      );
    case 'C-72':
      return (
        <View style={{ flex: 1 }}>
          <Payments />
          <RejectSheet
            payment={WAITING[0] as ShopPayment}
            start={{ reason: 'other', note: '৳300 এসেছে, ৳500 নয়। বাকিটা পাঠান।', focused: true }}
            onClose={nothing}
            onReject={never}
          />
        </View>
      );
    case 'C-69b':
      return (
        <Payments
          tab="verified"
          payments={[
            payment(
              'v1',
              'bkash',
              '500',
              '01712345678',
              '9F7KQ2LM1A',
              '261203-0003',
              '2026-12-03T04:31:00.000Z',
              'verified',
            ),
            payment(
              'v2',
              'nagad',
              '1000',
              '01912345678',
              '7H3P9XW2',
              '261203-0001',
              '2026-12-03T03:00:00.000Z',
              'verified',
            ),
            payment(
              'v3',
              'bkash',
              '300',
              '01612345678',
              '8C1NQ7ZT0B',
              '261202-0016',
              '2026-12-02T09:00:00.000Z',
              'verified',
            ),
          ]}
        />
      );
    case 'C-71b':
      return (
        <PaymentBody
          payment={payment(
            'v1',
            'bkash',
            '500',
            '01712345678',
            '9F7KQ2LM1A',
            '261203-0003',
            '2026-12-03T04:31:00.000Z',
            'verified',
          )}
          now={NOW}
          onBack={nothing}
          onOrder={nothing}
        />
      );
    case 'C-74b':
      return (
        <ReceiptBody
          receipt={{
            id: 'r1',
            sender: 'bKash',
            method: 'bkash',
            amount: '1200',
            transactionId: '8D2WQ4NM7C',
            status: 'unmatched',
            orderNumber: null,
            receivedAt: '2026-12-03T03:12:00.000Z',
            senderNumber: '01819876543',
            deviceId: 'ph1',
            text: null,
          }}
          phone="Redmi Note 11"
          now={NOW}
          onBack={nothing}
        />
      );
    case 'C-75':
      return (
        <PayoutsBody
          rows={PAYOUTS}
          loading={false}
          failure={null}
          noCourier={false}
          mayConnect
          onBack={nothing}
          onOpen={nothing}
          onConnect={nothing}
          onMore={nothing}
          onRetry={nothing}
        />
      );
    case 'C-76':
      return (
        <PayoutBody
          payout={PAYOUTS[0] as CourierPayout}
          orders={[
            {
              orderId: 'o1',
              orderNumber: '261201-0004',
              cod: '1970',
              cashCollected: null,
              deliveryCharge: '60',
            },
            {
              orderId: 'o2',
              orderNumber: '261201-0002',
              cod: '720',
              cashCollected: null,
              deliveryCharge: '60',
            },
            {
              orderId: 'o3',
              orderNumber: '261130-0011',
              cod: '2520',
              cashCollected: null,
              deliveryCharge: '60',
            },
          ]}
          onBack={nothing}
          onOrder={nothing}
        />
      );
    case 'E-01':
      return (
        <SalesBody
          data={SALES}
          ever
          period={{ key: 'thisMonth', from: '2026-12-01', to: '2026-12-03' }}
          bucket="month"
          best={BEST}
          failure={null}
          onBack={nothing}
          onPeriod={nothing}
          onBucket={nothing}
          onAll={nothing}
          onProduct={nothing}
          onRetry={nothing}
        />
      );
    case 'E-03':
      return (
        <ProductSalesBody
          name="চিকনকারি কুর্তি"
          data={{
            ...SALES,
            buckets: MONTHS.map((month, index) => ({
              ...bucket(month, [8200, 11000, 9500, 15000, 18750, 22500][index] ?? 0, 10),
              units: [{ unit: 'piece', quantity: String([7, 9, 8, 12, 15, 18][index] ?? 0) }],
              profit: {
                revenueLessTax: '22500',
                costOfGoods: '12960',
                profit: '9540',
                unknownCost: 0,
              },
            })),
          }}
          failure={null}
          onBack={nothing}
          onRetry={nothing}
        />
      );
    case 'E-14':
      return (
        <NoticesBody
          rows={NOTICES}
          unread={2}
          loading={false}
          failure={null}
          isOwner
          lapsed={false}
          searching={false}
          typed=""
          onTyped={nothing}
          onSearch={nothing}
          onBack={nothing}
          onOpen={nothing}
          onMore={nothing}
          onRetry={nothing}
        />
      );
    case 'E-15':
      return (
        <NoticeBody
          notice={NOTICES[0] ?? null}
          failure={null}
          isOwner
          archived={false}
          busy={false}
          now={NOW}
          onBack={nothing}
          onRetry={nothing}
          onUnderstand={nothing}
        />
      );
    case 'E-16':
      return (
        <ActivityBody
          chip="all"
          entries={[
            entry(
              'a1',
              'রুমানা',
              'order_created',
              { name: '#261203-0007' },
              '2026-12-03T04:40:00.000Z',
            ),
            entry('a2', 'নাসির', 'payment_verified', {}, '2026-12-03T04:31:00.000Z'),
            entry('a3', null, 'plan_renewed', { amount: '649' }, '2026-12-02T06:00:00.000Z'),
          ]}
          loading={false}
          failure={null}
          more={false}
          retention={null}
          planName={null}
          now={NOW}
          onChip={nothing}
          onBack={nothing}
          onMore={nothing}
          onRetry={nothing}
        />
      );
    case 'E-17':
      return <Purchases />;
    case 'E-18':
      return (
        <PurchaseForm
          purchase={null}
          manage
          onBack={nothing}
          onDone={nothing}
          start={{
            supplier: 'রহমান টেক্সটাইল',
            expectedOn: '2026-12-08',
            items: [
              {
                variantId: 'v1',
                productId: 'p1',
                name: 'চিকনকারি কুর্তি · সাদা M',
                quantity: 20,
                cost: '720',
              },
              {
                variantId: 'v2',
                productId: 'p2',
                name: 'সুতি শাড়ি · নীল',
                quantity: 10,
                cost: '1400',
              },
            ],
          }}
        />
      );
    case 'E-19':
      return (
        <View style={{ flex: 1 }}>
          <Purchases />
          <ReceiveSheet
            open
            purchase={RAHMAN}
            now={NOW}
            manage
            start={[
              {
                itemId: 'i1',
                accepted: 20,
                rejected: 0,
                reason: '',
                code: '',
                expiresOn: '',
                serials: '',
              },
              {
                itemId: 'i2',
                accepted: 6,
                rejected: 0,
                reason: '',
                code: '',
                expiresOn: '',
                serials: '',
              },
            ]}
            onClose={nothing}
            onCloseShort={nothing}
            onReceive={never}
          />
        </View>
      );
    case 'E-20':
      return (
        <SuppliersBody
          rows={SUPPLIERS}
          failure={null}
          onBack={nothing}
          onCall={nothing}
          onAdd={nothing}
          onRetry={nothing}
        />
      );
    case 'E-21':
      return <StockValueBody figures={FIGURES} failure={null} onBack={nothing} onRetry={nothing} />;
    case 'E-22':
      return (
        <ExpiringBody
          page={BATCHES}
          failure={null}
          now={NOW}
          onBack={nothing}
          onWriteOff={nothing}
          onRetry={nothing}
        />
      );
  }
}

/** PR D's preview screens (lib/preview-link.ts lists them). */
export type DPreviewId = Extract<
  PreviewScreenId,
  | 'C-28b'
  | 'C-29b'
  | 'C-72'
  | 'C-69b'
  | 'C-71b'
  | 'C-74b'
  | 'C-75'
  | 'C-76'
  | 'E-01'
  | 'E-03'
  | 'E-14'
  | 'E-15'
  | 'E-16'
  | 'E-17'
  | 'E-18'
  | 'E-19'
  | 'E-20'
  | 'E-21'
  | 'E-22'
>;

/** PR D's previews in a shop with no server (the preview hub). */
export function DPreview(props: { id: DPreviewId }): React.JSX.Element {
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      <View style={{ flex: 1, backgroundColor: color.surface }}>
        <Screen id={props.id} />
      </View>
    </HubContext.Provider>
  );
}
