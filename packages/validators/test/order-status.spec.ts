import { describe, expect, it } from 'vitest';
import {
  bdMobileNumber,
  createOrderSchema,
  DeliveryChoice,
  deliveryEstimateSchema,
  FulfilmentType,
  fulfilmentProblems,
  publicOrderSchema,
  FulfillmentStatus,
  OrderPaymentStatus,
  OrderStatus,
  StatusOverride,
  visibleOrderStatus,
} from '../src';

// ORD-41: the one lookup, over every combination of the two axes, the confirming call and the overrides; MNU-04's
// rules for each order type; and the phone form orders keep.
describe('the status an order shows (ORD-41)', () => {
  const expected = (
    payment: OrderPaymentStatus,
    fulfillment: FulfillmentStatus,
    confirmed: boolean,
  ): OrderStatus => {
    if (fulfillment === FulfillmentStatus.Returned) return OrderStatus.Returned;
    if (payment === OrderPaymentStatus.Refunded) return OrderStatus.Refunded;
    if (payment === OrderPaymentStatus.PaymentFailed) return OrderStatus.Rejected;
    if (fulfillment === FulfillmentStatus.Delivered) return OrderStatus.Delivered;
    if (
      fulfillment === FulfillmentStatus.PartiallyDelivered ||
      fulfillment === FulfillmentStatus.PartiallyShipped
    ) {
      return OrderStatus.PartialDelivered;
    }
    if (fulfillment === FulfillmentStatus.Shipped) return OrderStatus.Shipped;
    if (fulfillment === FulfillmentStatus.Processing) return OrderStatus.Processing;
    if (payment === OrderPaymentStatus.PendingVerification) return OrderStatus.Unverified;
    return confirmed ? OrderStatus.Confirmed : OrderStatus.Pending;
  };

  it('gives every combination one status, an override always showing instead', () => {
    let combinations = 0;
    for (const paymentStatus of Object.values(OrderPaymentStatus)) {
      for (const fulfillmentStatus of Object.values(FulfillmentStatus)) {
        for (const confirmed of [false, true]) {
          expect(
            visibleOrderStatus({ paymentStatus, fulfillmentStatus, confirmed, override: null }),
            `${paymentStatus}/${fulfillmentStatus}/${String(confirmed)}`,
          ).toBe(expected(paymentStatus, fulfillmentStatus, confirmed));
          for (const override of Object.values(StatusOverride)) {
            expect(
              visibleOrderStatus({ paymentStatus, fulfillmentStatus, confirmed, override }),
            ).toBe(override);
          }
          combinations += 1;
        }
      }
    }
    expect(combinations).toBe(84);
  });

  it("follows ORD-41's examples", () => {
    expect(
      visibleOrderStatus({
        paymentStatus: OrderPaymentStatus.PartiallyPaid,
        fulfillmentStatus: FulfillmentStatus.PartiallyShipped,
        confirmed: true,
        override: null,
      }),
    ).toBe(OrderStatus.PartialDelivered);
    expect(
      visibleOrderStatus({
        paymentStatus: OrderPaymentStatus.Unverified,
        fulfillmentStatus: FulfillmentStatus.Unfulfilled,
        confirmed: true,
        override: null,
      }),
    ).toBe(OrderStatus.Confirmed);
  });
});

describe('what each order type needs (MNU-04, amended 2026-10-29)', () => {
  const item = { variantId: '7b0d2f62-8f0e-4d55-9a8e-3c2a7a0c9e11', quantity: 1 };
  const fieldsOf = (value: unknown): string[] => {
    const result = createOrderSchema.safeParse(value);
    return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
  };

  it('needs a delivery to have its customer, thana and address', () => {
    expect(fieldsOf({ items: [item] }).sort()).toEqual([
      'customerName',
      'deliveryAddress',
      'locationId',
      'phone',
    ]);
  });

  it('needs a takeaway to have its customer and no address, and a dine-in only its table', () => {
    expect(
      fieldsOf({
        fulfilmentType: 'takeaway',
        customerName: 'A',
        phone: '01711000000',
        items: [item],
      }),
    ).toEqual([]);
    expect(
      fieldsOf({
        fulfilmentType: 'takeaway',
        customerName: 'A',
        phone: '01711000000',
        locationId: 5,
        items: [item],
      }),
    ).toEqual(['locationId']);
    expect(fieldsOf({ fulfilmentType: 'dine_in', tableRef: 'T4', items: [item] })).toEqual([]);
    expect(fieldsOf({ fulfilmentType: 'dine_in', items: [item] })).toEqual(['tableRef']);
  });
});

describe("where a shopper's order goes: a thana, or inside or outside (ONBOARDING-FLOW-DESIGN §7.2)", () => {
  const item = { variantId: '7b0d2f62-8f0e-4d55-9a8e-3c2a7a0c9e11', quantity: 1 };
  const order = {
    customerName: 'A',
    phone: '01711000000',
    deliveryAddress: 'House 1',
    items: [item],
  };
  const fieldsOf = (value: unknown): string[] => {
    const result = publicOrderSchema.safeParse(value);
    return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
  };

  it('takes one destination, a thana or a choice, never both or neither', () => {
    expect(fieldsOf({ ...order, deliveryChoice: DeliveryChoice.Outside })).toEqual([]);
    expect(fieldsOf({ ...order, locationId: 162 })).toEqual([]);
    expect(fieldsOf(order)).toEqual(['deliveryChoice']);
    expect(fieldsOf({ ...order, locationId: 162, deliveryChoice: DeliveryChoice.Inside })).toEqual([
      'deliveryChoice',
    ]);
    expect(fieldsOf({ ...order, deliveryChoice: 'nearby' })).toEqual(['deliveryChoice']);
  });

  it('prices an estimate by either, or by neither for the range', () => {
    const ok = (value: unknown) => deliveryEstimateSchema.safeParse(value).success;
    expect(ok({ items: [item] })).toBe(true);
    expect(ok({ items: [item], deliveryChoice: DeliveryChoice.Inside })).toBe(true);
    expect(ok({ items: [item], locationId: 1, deliveryChoice: DeliveryChoice.Inside })).toBe(false);
  });

  it('lets a delivery that holds its zone stay without a thana when edited', () => {
    const held = {
      customerName: 'A',
      phone: '01711000000',
      fulfilmentType: FulfilmentType.Delivery,
      locationId: null,
      deliveryAddress: 'House 1',
      tableRef: null,
      deliveryCharge: null,
    };
    expect(fulfilmentProblems({ ...held, deliveryZoneId: 'z' })).toEqual([]);
    expect(fulfilmentProblems(held).map((each) => each.field)).toEqual(['locationId']);
  });
});

describe('a Bangladeshi mobile number (AUTH-02, ORD-01)', () => {
  it('keeps the local form, and refuses anything else', () => {
    expect(bdMobileNumber('+880 1711-000000')).toBe('01711000000');
    expect(bdMobileNumber('8801711000000')).toBe('01711000000');
    // The owner, 2026-11-25: a number with its 0 left off still reads, however it is spaced.
    expect(bdMobileNumber('1711000000')).toBe('01711000000');
    expect(bdMobileNumber('1711 000 000')).toBe('01711000000');
    expect(bdMobileNumber('1211000000')).toBeNull();
    expect(bdMobileNumber('171100000')).toBeNull();
    expect(bdMobileNumber('01211000000')).toBeNull();
  });
});
