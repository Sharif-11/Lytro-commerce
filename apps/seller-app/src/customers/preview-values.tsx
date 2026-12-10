import { View } from 'react-native';
import type { OrderStatus, OrderSummary } from '../hub/model';
import { color } from '../ui/theme';
import type { Customer, CustomerSummary } from './model';
import { CustomerBody, EraseDialog } from './screens/customer';
import { CustomersBody } from './screens/customers';
import { SearchBody } from './screens/search';

const nothing = (): void => undefined;

/** The sketch's moment: 10:42 in Dhaka on 3 December (its status bar). */
const NOW = new Date('2026-12-03T04:42:00.000Z');

/** The sketch's four customers (D-28), their last orders today, yesterday, 2 and 5 days ago. */
const CUSTOMERS: CustomerSummary[] = (
  [
    ['রুমানা আক্তার', '01711234567', 7, '11420', '2026-12-03T04:10:00.000Z', true],
    ['মারিয়া আহমেদ', '01819876543', 3, '3750', '2026-12-02T09:00:00.000Z', false],
    ['আরিফ রহমান', '01912345678', 1, '1250', '2026-12-01T09:00:00.000Z', false],
    ['সাদিয়া ইসলাম', '01611223344', 12, '18600', '2026-11-28T09:00:00.000Z', true],
  ] as const
).map(([name, phone, orderCount, totalSpent, lastOrderAt, hasAccount], index) => ({
  id: `c${String(index)}`,
  name,
  phone,
  orderCount,
  totalSpent,
  lastOrderAt,
  firstOrderAt: '2026-08-12T06:00:00.000Z',
  hasAccount,
}));

const RUMANA: Customer = {
  ...(CUSTOMERS[0] as CustomerSummary),
  lastAddress: { locationId: null, deliveryAddress: 'বাসা ১২, রোড ৪, মিরপুর ১০' },
  account: { createdAt: '2026-08-12T06:00:00.000Z' },
};

/** An order row as the list gives it, the sketch's values. */
function order(
  id: string,
  orderNumber: string,
  status: OrderStatus,
  grandTotal: string,
  createdAt: string,
): OrderSummary {
  return {
    id,
    orderNumber,
    status,
    fulfillmentStatus: 'unfulfilled',
    source: 'storefront',
    fulfilmentType: 'delivery',
    customerName: 'রুমানা আক্তার',
    customerPhone: '01711234567',
    customerErased: false,
    items: 1,
    grandTotal,
    holdUntil: null,
    createdAt,
    access: 'open',
    unansweredCalls: 0,
    parcel: null,
    deliveryAddress: null,
    area: null,
    short: '0',
    thumbs: [],
  };
}

const ORDERS: OrderSummary[] = [
  order('o1', '261203-0007', 'pending', '1970', '2026-12-03T04:40:00.000Z'),
  order('o2', '261128-0011', 'delivered', '2520', '2026-11-28T08:00:00.000Z'),
];

function Customer29(): React.JSX.Element {
  return (
    <CustomerBody
      customer={RUMANA}
      address={RUMANA.lastAddress?.deliveryAddress ?? null}
      orders={ORDERS}
      ordersLoading={false}
      moreOrders={false}
      now={NOW}
      onBack={nothing}
      onMenu={nothing}
      onCall={nothing}
      onWhatsapp={nothing}
      onOrder={nothing}
      onMoreOrders={nothing}
    />
  );
}

/** D-28…D-31 with the sketch's values (রুমানা আক্তার and her orders); photos are grey tiles. */
export function PeoplePreview(props: { id: 'D-28' | 'D-29' | 'D-30' | 'D-31' }): React.JSX.Element {
  switch (props.id) {
    case 'D-28':
      return (
        <CustomersBody
          rows={CUSTOMERS}
          loading={false}
          failure={null}
          q=""
          typed=""
          now={NOW}
          onTyped={nothing}
          onBack={nothing}
          onOpen={nothing}
          onMore={nothing}
          onRetry={nothing}
        />
      );
    case 'D-29':
      return <Customer29 />;
    case 'D-30':
      return (
        <View style={{ flex: 1, backgroundColor: color.surface }}>
          <Customer29 />
          <EraseDialog
            open
            name="রুমানা আক্তার"
            busy={false}
            error={null}
            onErase={nothing}
            onClose={nothing}
          />
        </View>
      );
    case 'D-31':
      return (
        <SearchBody
          typed="রুমানা"
          q="রুমানা"
          viewer={{ isOwner: true, permissions: [] }}
          found={{
            orders: { rows: ORDERS.slice(0, 1), total: 1 },
            customers: { rows: CUSTOMERS.slice(0, 1), total: 1 },
            products: { rows: [], total: 0 },
          }}
          loading={false}
          failed={null}
          onTyped={nothing}
          onBack={nothing}
          onOrder={nothing}
          onCustomer={nothing}
          onProduct={nothing}
          onSeeAll={nothing}
        />
      );
  }
}
