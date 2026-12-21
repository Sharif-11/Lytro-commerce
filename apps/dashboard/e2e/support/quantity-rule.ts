import {
  OfferCutKind,
  OfferState,
  QuantityRuleKind,
  type OrderQuantityRule,
  type QuantityRule,
} from '@lytronix/validators';
import type { Offer } from '../../src/types/offers';
import type { ShopState } from './mock-api';
import type { RulesFixture } from './new-order';
import { drawnOffers, EID_ID } from './offers';
import { meghOrders, type OrdersFixture } from './orders';

// QUANTITY-DISCOUNT-DESIGN: the shop as the sketch's `qd-*` screens draw it -- the burka with ৳500 off at 4 or more, the
// T-shirt with free delivery at 3 or more, the order with both, and the offers that run on time.

export const BURKA_RULE: QuantityRule = {
  minQuantity: 4,
  kind: QuantityRuleKind.Taka,
  amount: 500,
};
export const TEE_RULE: QuantityRule = {
  minQuantity: 3,
  kind: QuantityRuleKind.FreeDelivery,
  amount: null,
};

/** New order's products with a rule (`qd-order-new`). */
export const PICKER_RULES: RulesFixture = { 'p-qd-burka': BURKA_RULE, 'p-tee': TEE_RULE };

const kept = (
  productId: string,
  productName: string,
  rule: QuantityRule,
  pieces: number,
  cut: number,
): OrderQuantityRule => ({
  productId,
  productName,
  minQuantity: rule.minQuantity,
  kind: rule.kind,
  amount: rule.amount ?? null,
  stockUnit: 'piece',
  pieces: pieces.toFixed(3),
  cut: cut.toFixed(2),
  met: true,
  removed: false,
});

/** `qd-order`: 4 burkas and 3 T-shirts, ৳500 off and delivery free; `returned` (`qd-order-returned`), 2 burkas back. */
export function ruledOrders(returned = false): OrdersFixture {
  const day = meghOrders();
  const order = day.orders[0];
  if (!order) throw new Error('the day has no order');
  order.items = [
    {
      name: ['ইরানি বোরকা', 'Irani burka'],
      variant: ['স্ট্রাইপ · 54', 'Stripe · 54'],
      design: true,
      sku: 'IB-ST-54',
      quantity: 4,
      unitPrice: 2450,
      productId: 'p-qd-burka',
      ...(returned ? { returned: 2 } : {}),
    },
    { name: ['বোরকা কম্বো', 'Burka combo'], quantity: 1, unitPrice: 1500, productId: 'p-combo' },
    {
      name: ['কটন টি-শার্ট', 'Cotton T-shirt'],
      variant: ['L · কালো', 'L · Black'],
      sku: 'TS-L-BL',
      quantity: 3,
      unitPrice: 500,
      productId: 'p-tee',
    },
  ];
  order.deliveryCharge = 0;
  order.deliveryWaived = 70;
  order.rules = [
    kept('p-qd-burka', 'ইরানি বোরকা', BURKA_RULE, 4, 500),
    kept('p-tee', 'কটন টি-শার্ট', TEE_RULE, 3, 0),
  ];
  if (returned) order.status = 'delivered';
  return day;
}

const timed = (offer: Offer, more: Partial<Offer>): Offer => ({ ...offer, ...more });

/** `qd-offers`: one with its end, a free delivery offer on every product, one kept off the list, one that waits. */
export function timedOffers(): ShopState['offers'] {
  const day = drawnOffers();
  const eid = day.offers.find((offer) => offer.id === EID_ID);
  if (!eid) throw new Error('the Eid offer is not drawn');
  const blank = { items: [], products: 0, designs: 0 };
  const running = timed(eid, { products: 14, endsAt: '2026-12-31T17:59:00.000Z' });
  return {
    ...day,
    offers: [
      running,
      timed(eid, {
        ...blank,
        id: 'free-1',
        name: 'ফ্রি ডেলিভারি',
        slug: 'free-delivery',
        cut: { kind: OfferCutKind.FreeDelivery },
        minOrder: '2000.00',
        wholeShop: true,
      }),
      timed(eid, {
        id: 'live-1',
        name: 'লাইভ অফার',
        slug: 'live-offer',
        products: 14,
        endsAt: null,
        startedAt: null,
        inSaleList: false,
      }),
      timed(eid, {
        id: 'winter-1',
        name: 'শীতের সেল',
        slug: 'winter-sale',
        state: OfferState.Waiting,
        cut: { kind: OfferCutKind.Percent, amount: 15 },
        products: 22,
        startedAt: null,
        startsAt: '2026-12-15T04:00:00.000Z',
        endsAt: '2026-12-31T17:59:00.000Z',
      }),
      ...day.offers.filter((offer) => offer.state !== OfferState.Running),
    ],
  };
}
