import { FlatList, View } from 'react-native';
import { HubContext } from '../hub/hub-context';
import type { Order, OrderItem, OrderSummary } from '../hub/model';
import { PREVIEW_HUB } from '../hub/preview-hub';
import { OrderTabs } from '../hub/screens/orders';
import { color } from '../ui/theme';
import { labelFactsOf } from './facts';
import type { Paper } from './paper';
import { FindBody } from './screens/printer-find';
import { PaperBody } from './screens/printer-paper';
import { PrintBody } from './screens/print';
import { TestBody } from './screens/printer-test';
import { SelectBar, SelectFoot, SelectRow } from './screens/orders-select';

const nothing = (): void => undefined;

/** The sketch's moment: 11:05 in Dhaka on 3 December, as C-20 books the order. */
const PRINTED_AT = '2026-12-03T05:05:00.000Z';

function line(id: string, name: string, size: string, price: string): OrderItem {
  return {
    id,
    short: '0',
    productId: `p-${id}`,
    variantId: `v-${id}`,
    productName: name,
    attributes: [{ name: 'সাইজ', value: size, variantDefining: true }],
    thumbnail: null,
    unitPrice: price,
    quantity: '1',
    itemDiscount: '0',
    itemTotal: price,
    captured: [],
    modifiers: [],
    components: [],
    returnedQuantity: '0',
    weightKg: '0.400',
  };
}

/** C-20's order, booked with Steadfast (SF-81427316): রুমানা আক্তার, মিরপুর ১০, ৳1,970 cash on delivery. */
const BOOKED: Order = {
  id: 'p',
  orderNumber: '261203-0007',
  trackingId: 't',
  source: 'storefront',
  access: 'open',
  district: null,
  status: 'confirmed',
  fulfillmentStatus: 'processing',
  holdUntil: null,
  confirmedAt: '2026-12-03T04:52:00.000Z',
  fulfilmentType: 'delivery',
  customerOrders: null,
  customerErased: false,
  customerName: 'রুমানা আক্তার',
  customerPhone: '01711234567',
  location: null,
  deliveryAddress: 'বাসা ১২, রোড ৪, মিরপুর ১০, ঢাকা',
  deliveryZone: null,
  cancelReason: null,
  subtotal: '1900',
  deliveryCharge: '70',
  discount: '0',
  grandTotal: '1970',
  advanceDue: '0',
  codAmount: '1970',
  due: '1970',
  courierName: 'Steadfast',
  trackingCode: null,
  trackingLink: null,
  shippedAt: null,
  notes: null,
  createdAt: '2026-12-03T04:40:00.000Z',
  items: [line('a', 'চিকনকারি কুর্তি', 'M', '1250'), line('b', 'পোলো শার্ট', 'L', '650')],
  short: '0',
  calls: [],
  payments: [],
  parcel: {
    courierKey: 'steadfast',
    state: 'booked',
    consignmentId: 'SF-81427316',
    trackingCode: null,
    courierStatus: null,
    cod: '1970',
    deliveryCharge: '70',
    refusal: null,
    settled: true,
    settleProblem: null,
    createdAt: '2026-12-03T05:05:00.000Z',
    reading: null,
    lastNewsAt: null,
    news: [],
  },
};

const SHOP = { name: 'মেঘ ফ্যাশন', slug: 'megh-fashion', phone: '01711234567', logo: null };

function summary(id: string, name: string, orderNumber: string, grandTotal: string): OrderSummary {
  return {
    id,
    orderNumber,
    status: 'confirmed',
    fulfillmentStatus: 'processing',
    source: 'storefront',
    fulfilmentType: 'delivery',
    customerName: name,
    customerPhone: null,
    customerErased: false,
    items: 1,
    grandTotal,
    holdUntil: null,
    createdAt: '2026-12-03T04:40:00.000Z',
    access: 'open',
    unansweredCalls: 0,
    parcel: { courierKey: 'steadfast', state: 'booked', reading: null },
    deliveryAddress: null,
    area: null,
    short: '0',
    thumbs: [],
  };
}

/** C-53's rows: three of four picked. */
const PICKS: OrderSummary[] = [
  summary('1', 'রুমানা আক্তার', '261203-0007', '1970'),
  summary('2', 'মারিয়া আহমেদ', '261203-0003', '1850'),
  summary('3', 'আরিফ রহমান', '261202-0018', '720'),
  summary('4', 'সাদিয়া ইসলাম', '261202-0016', '2520'),
];

const COUNTS: Record<string, number> = { pending: 0, confirmed: 4, shipped: 5 };

/** LYTRO_PREVIEW builds only: label printing with the sketch's values (C-23, C-24, C-53…C-57). */
export function PrintPreview(props: { id: string }): React.JSX.Element | null {
  const print = (paper: Paper, printer: string, printed: number | null): React.JSX.Element => (
    <PrintBody
      facts={[labelFactsOf(BOOKED, SHOP, PRINTED_AT)]}
      loading={false}
      failed={null}
      onRetry={nothing}
      printer={printer}
      paper={paper}
      off={false}
      copies={1}
      busy={false}
      printed={printed}
      error={null}
      next="ship"
      menu={false}
      onBack={nothing}
      onMenu={nothing}
      onCloseMenu={nothing}
      onShare={nothing}
      onChangePaper={nothing}
      onChangePrinter={nothing}
      onTurnOn={nothing}
      onPaper={nothing}
      onCopies={nothing}
      onPrint={nothing}
      onNext={nothing}
    />
  );
  switch (props.id) {
    case 'C-23':
      return print('33', 'Xprinter XP-P323B', null);
    case 'C-24':
      return print('33', 'Xprinter XP-P323B', 1);
    case 'C-57':
      return print('roll58', 'MPT-II', null);
    case 'C-53': {
      const picked = ['1', '2', '4'];
      return (
        <HubContext.Provider value={PREVIEW_HUB}>
          <View style={{ flex: 1, backgroundColor: color.surface }}>
            <SelectBar count={picked.length} onClose={nothing} onAll={nothing} />
            <OrderTabs
              tabs={['pending', 'confirmed', 'processing', 'shipped', 'delivered']}
              tab="pending"
              countOf={(tab) => COUNTS[tab] ?? null}
              onTab={nothing}
            />
            <FlatList
              data={PICKS}
              keyExtractor={(order) => order.id}
              renderItem={({ item }) => (
                <SelectRow order={item} on={picked.includes(item.id)} onPress={nothing} />
              )}
            />
            <SelectFoot count={picked.length} onPrint={nothing} />
          </View>
        </HubContext.Provider>
      );
    }
    case 'C-54':
      return (
        <FindBody
          state="searching"
          paired={[{ address: 'A', name: 'Xprinter XP-P323B', major: 0x0600, bonded: true }]}
          nearby={[
            { address: 'B', name: 'MPT-II', major: 0x0600, bonded: false },
            { address: 'C', name: 'Printer_5C2A', major: 0x1f00, bonded: false },
          ]}
          pairing={null}
          error={null}
          canAskAgain
          onBack={nothing}
          onChoose={nothing}
          onAgain={nothing}
          onTurnOn={nothing}
          onAllow={nothing}
        />
      );
    case 'C-55':
      return (
        <PaperBody
          name="Xprinter XP-P323B"
          paper="33"
          onPaper={nothing}
          onTest={nothing}
          onBack={nothing}
        />
      );
    case 'C-56':
      return (
        <TestBody
          shopName="মেঘ ফ্যাশন"
          paper="33"
          phase="asking"
          error={null}
          onBack={nothing}
          onAnswer={nothing}
          onRetry={nothing}
          onOtherPrinter={nothing}
        />
      );
    default:
      return null;
  }
}

export const PRINT_PREVIEWS = ['C-23', 'C-24', 'C-53', 'C-54', 'C-55', 'C-56', 'C-57'] as const;
