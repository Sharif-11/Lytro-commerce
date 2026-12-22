import type {
  CourierKey,
  CourierNewsSource,
  ParcelAttention,
  ParcelReading,
  ParcelState,
  DeliveryFreeBy,
  OrderQuantityRule,
} from '@lytronix/validators';
import type {
  LineAttributeSnapshot,
  LineCapturedSnapshot,
  LineModifierSnapshot,
  NewOrderLine,
  OrderRow,
  OrderSummaryRow,
  SelectOrder,
  SelectOrderCall,
  SelectOrderHistory,
  SelectOrderLine,
  SelectOrderPayment,
} from '@lytronix/db';
import type {
  CallOutcome,
  CancelReason,
  DeliveryMode,
  FulfillmentStatus,
  FulfilmentType,
  OrderHistoryField,
  OrderPaymentStatus,
  OrderAccess,
  OrderLockReason,
  OrderSource,
  OrderStatus,
  PaymentMethod,
  AttributeDataType,
  PaymentPolicy,
  ProductKind,
  SerialFormat,
  StatusOverride,
  StockUnit,
  PaymentSessionState,
  VerificationLevel,
} from '@lytronix/validators';
import type { ModifierGroupView } from '../../catalogue/types/catalogue';
import type { Bilingual, ThanaView } from '../../delivery/types/delivery';

// The stored rows, as aliases of the shared types (ENGINEERING-STANDARDS §4), never copies.
export type OrderRecord = OrderRow;
/** ORD-04: an order inside the transaction making it, before it takes its number. */
export type UnnumberedOrder = SelectOrder;
export type OrderLineRecord = SelectOrderLine;
export type OrderHistoryRecord = SelectOrderHistory;
export type OrderCallRecord = SelectOrderCall;
export type OrderPaymentRecord = SelectOrderPayment;
export type {
  LineAttributeSnapshot,
  LineCapturedSnapshot,
  LineModifierSnapshot,
  NewOrderLine,
  OrderSummaryRow,
};

/** A staff member named on an order (who made a call, who confirmed it), or null where the row has gone. */
export interface OrderPerson {
  id: string;
  name: string | null;
}

/** CRR-06, CRR-07, D6-11: the order's newest parcel as staff see it; the courier's refusal is for them alone. */
export interface OrderParcelView {
  courierKey: CourierKey;
  state: ParcelState;
  invoice: string;
  consignmentId: string | null;
  trackingCode: string | null;
  courierStatus: string | null;
  cod: string;
  note: string | null;
  weightKg: string | null;
  areaCode: string | null;
  deliveryCharge: string | null;
  /** Its courier's own short words, when it refused. */
  refusal: string | null;
  /** The order has taken it: moved, counted, charged and its stock out. */
  settled: boolean;
  /** The message key of a stock problem staff must clear before it can settle. */
  settleProblem: string | null;
  createdAt: Date;
  /** CRR-29: what its courier's status means here. */
  reading: ParcelReading | null;
  /** ORD-43: the cash its courier reports, and the COD if changed in its panel. */
  cashCollected: string | null;
  codAtCourier: string | null;
  lastNewsAt: Date | null;
  /** D6-4: asked after for 30 days with no change, so checks stopped; Sync starts them again. */
  noNews: boolean;
  /** Read agreed 2026-11-05: what staff should look at; nothing moved on its account. */
  attention: ParcelAttention | null;
  /** CRR-17 (Slice 6.5): when its courier said it paid the shop for it, and the payout that did where it named one. */
  paidAt: Date | null;
  payoutId: string | null;
  /** CRR-12: its news, newest first, in the courier's words. */
  news: {
    source: CourierNewsSource;
    rawStatus: string | null;
    message: { en: string | null; bn: string | null };
    at: Date;
  }[];
}

/**
 * DLV-06, DLV-07: what staff are told when an order goes where the shop does not deliver, or holds a product limited to
 * other zones. A staff order still saves; a public one is refused (Slice 4.2).
 */
export interface OrderWarning {
  code: 'zone_no_delivery' | 'product_not_delivered_here';
  zone: Bilingual;
  productName: string | null;
}

/** ORD-46: one item as the order shows it, from its own snapshot. */
export interface OrderItemView {
  id: string;
  /** INV-25 (ORDERS-BEYOND-STOCK OB-11): how many of it the line still waits for; "0.000" when none. */
  short: string;
  /**
   * OB-12: what older orders wait for on the same stock, which gets it first -- how many orders and how much, in this
   * line's unit; null when none waits ahead of it.
   */
  ahead: { orders: number; quantity: string } | null;
  productId: string | null;
  variantId: string | null;
  productName: string;
  sku: string | null;
  attributes: LineAttributeSnapshot[];
  captured: LineCapturedSnapshot[];
  /** ORD-47; fixes 2026-11-14: `largeUrl` is the same picture full size, for the seller to see it large. */
  thumbnail: { mediaId: string; url: string; largeUrl: string } | null;
  stockUnit: StockUnit;
  /** ATR-05: the variant's price when ordered, and the price charged; they differ when set by hand (ORD-06). */
  listPrice: string;
  unitPrice: string;
  quantity: string;
  packAmount: string | null;
  itemDiscount: string;
  /** QD-5, QD-6: its share of its product's rule cut. */
  ruleDiscount: string;
  itemTotal: string;
  weightKg: string | null;
  ownDeliveryCharge: string | null;
  deliveryMode: DeliveryMode;
  deliveryCharge: string;
  paymentPolicy: PaymentPolicy;
  advance: string;
  /** MNU-02 (Slice 4.6b): the modifier options chosen, as they stood, already in its unit price. */
  modifiers: LineModifierSnapshot[];
  /** TAX-02 (Slice 4.6a): the class and rate it was ordered under, or null for untaxed, and the tax its total includes. */
  taxClassName: string | null;
  taxRate: string | null;
  taxAmount: string;
  /** CMB-04: a combo line's components as ordered, each its units in one combo; empty for any other line. */
  components: OrderComponentView[];
  /** ORD-10 (Slice 4.8a): the units that came back, sellable or damaged; a combo line counts its combos. */
  returnedQuantity: string;
}

/** New order's Add an item (Slice 4.8a): a product found, with the units it has on sale (null: made to order). */
export interface OrderPickerItem {
  id: string;
  name: string;
  kind: ProductKind;
  minPrice: string;
  maxPrice: string;
  active: boolean;
  image: string | null;
  variantCount: number;
  /** Slice 4.8c: its option names, one list per attribute ("M · L · XL · Black, White"); empty for one with no options. */
  optionNames: string[][];
  available: string | null;
  /** UOM-01 (the owner, 2026-12-11): what it is counted in, so the picker says "5 পিস আছে", "2.5 কেজি আছে". */
  stockUnit: StockUnit;
}

export interface OrderPickerPage {
  products: OrderPickerItem[];
  page: number;
  pages: number;
  total: number;
}

/** New order's Add an item, one product: its variants and their units, a combo's parts, its add-on groups. */
export interface OrderPickerProduct {
  id: string;
  name: string;
  kind: ProductKind;
  active: boolean;
  /** UOM-03 (Slice 4.8c): a measured unit may go in a combo by part of one. */
  stockUnit: StockUnit;
  variants: {
    variantId: string;
    label: string;
    /** ATR-20 (PD-22): a design's variant shows its design's cover, so staff pick by photo; null for others. */
    image: string | null;
    /** ATR-20 (PD-22): its design, so staff see a product's variants grouped by design; null for others. */
    design: { id: string; name: string } | null;
    /** Its other values, without its design ("54"), as a design's group lists them; `label` for others. */
    restLabel: string;
    price: string;
    /** Slice 4.8c: it and its product are on sale; staff may still order one that isn't (PRD-06). */
    onSale: boolean;
    available: string | null;
  }[];
  parts: {
    position: number;
    quantity: string;
    variants: {
      variantId: string;
      productName: string;
      label: string;
      /** Not retired and its product not deleted. */
      onSale: boolean;
      available: string | null;
    }[];
  }[];
  modifierGroups: ModifierGroupView[];
  /** ATR-08 (agreed 2026-11-02): what the seller marked asked when ordering it. */
  asked: { attributeId: string; name: string; dataType: AttributeDataType }[];
}

/** INV-14 (Slice 4.8a): one serial-numbered part of an order -- a line, or a combo line's component. */
export interface OrderSerialItem {
  lineId: string;
  /** The variant whose units these are: a combo line's component, or the line's own. */
  variantId: string;
  productName: string;
  /** Its units on the order. */
  quantity: string;
  serialFormat: SerialFormat;
  /** While the order waits to go: the serials held in stock it can be sent with. */
  inStock: string[];
  /** Once it has gone: the serials it was sent with, not back yet. */
  sent: string[];
}

/** CMB-04: one component of a combo line, kept as it was ordered whatever later becomes of the product. */
export interface OrderComponentView {
  partPosition: number;
  productId: string | null;
  variantId: string | null;
  productName: string;
  attributes: LineAttributeSnapshot[];
  quantity: string;
  /**
   * The owner, 2026-11-19: its SKU, unit and photo as ordered; a component ordered before these were kept shows its
   * variant's current ones (or none, a variant gone, in pieces).
   */
  sku: string | null;
  stockUnit: StockUnit;
  thumbnail: { mediaId: string; url: string; largeUrl: string } | null;
}

/** ORD-51: one call to the customer. */
export interface OrderCallView {
  id: string;
  outcome: CallOutcome;
  callBackAt: Date | null;
  note: string | null;
  by: OrderPerson | null;
  at: Date;
}

/** ORD-08, ORD-14: one entry of the order's history. */
export interface OrderHistoryView {
  field: OrderHistoryField;
  from: string | null;
  to: string | null;
  note: string | null;
  by: OrderPerson | null;
  at: Date;
}

/** ORD-14: everything the order detail shows. */
export interface OrderView {
  id: string;
  orderNumber: string;
  trackingId: string;
  source: OrderSource;
  /** PYG-22 (PF-1 to PF-3): how much of a pay-as-you-go order from Lytro the shop has opened; open for every other. */
  access: OrderAccess;
  /** OVER-QUOTA-ORDERS-DESIGN §5: why it arrived locked -- pay-as-you-go or past the plan's quota; null if it never did. */
  lockReason: OrderLockReason | null;
  /** PYG-22 (PF-21): the district it goes to, which even a locked order shows; null for one at the counter. */
  district: { id: number; nameEn: string; nameBn: string } | null;
  /** ORD-41: worked out, never stored. */
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  override: StatusOverride | null;
  holdUntil: Date | null;
  confirmedAt: Date | null;
  confirmedBy: OrderPerson | null;
  fulfilmentType: FulfilmentType;
  customerId: string | null;
  /** CUS-01 (Slice 4.8a): how many orders the customer has, for the link to them; null with no customer. */
  customerOrders: number | null;
  /** CUS-09: its customer was deleted at a privacy request, so the name, phone and address are gone. */
  customerErased: boolean;
  customerName: string | null;
  customerPhone: string | null;
  location: (ThanaView & { zillaId: number }) | null;
  deliveryAddress: string | null;
  tableRef: string | null;
  deliveryZone: { id: string; name: Bilingual; charge: string } | null;
  extraChargePerKg: string;
  cancelReason: CancelReason | null;
  cancelNote: string | null;
  cancelledAt: Date | null;
  subtotal: string;
  deliveryCharge: string;
  deliveryChargeByHand: boolean;
  /** QD-7, QD-12: delivery made free, by what, and the copy of each rule the order was priced with. */
  deliveryWaived: string;
  deliveryFreeBy: DeliveryFreeBy | null;
  quantityRules: OrderQuantityRule[];
  discount: string;
  grandTotal: string;
  advanceDue: string;
  codAmount: string;
  due: string;
  /** TAX-03 (Slice 4.6a): what the grand total includes, a line per class and rate. */
  taxes: OrderTaxLine[];
  courierName: string | null;
  trackingCode: string | null;
  trackingLink: string | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  handledAt: Date | null;
  notes: string | null;
  /** LND-07: what the shopper wrote for the shop as they ordered; staff read it, never change it. */
  shopperNote: string | null;
  createdBy: OrderPerson | null;
  createdAt: Date;
  updatedAt: Date;
  items: OrderItemView[];
  /** INV-25 (OB-11): how many units its lines still wait for; while above zero it can't leave (OB-9). */
  short: string;
  calls: OrderCallView[];
  /** ORD-51: how many calls went unanswered. */
  unansweredCalls: number;
  history: OrderHistoryView[];
  /** ORD-15, ORD-22 (Slice 4.3): money recorded for it, oldest first. */
  payments: OrderPaymentView[];
  /** DLV-06, DLV-07: said when the order is entered or changed; empty when it is only read. */
  warnings: OrderWarning[];
  /** CRR-06 (Phase 6). */
  parcel: OrderParcelView | null;
  /** ORD-11: said when details changed on an order already booked: the courier's record is not changed with them. */
  courierRecordUnchanged: boolean;
  /**
   * QTA-03 (Slice 4.3): said when the order was just shipped or handed over past the period's handling limit, which
   * the operator's mode let through, so the owner is prompted to upgrade; null otherwise.
   */
  limitPrompt: { metric: 'orders_monthly'; limit: number } | null;
}

/** ORD-18 (Slice 4.4b): one of a signed-in shopper's orders -- its numbers, status and total, never a name or address. */
export interface ShopperOrderItem {
  orderNumber: string;
  trackingId: string;
  status: OrderStatus;
  grandTotal: string;
  createdAt: Date;
}

/** ORD-18: a page of a shopper's orders, with how many there are. */
export interface ShopperOrderPage {
  orders: ShopperOrderItem[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}

/** ORD-15, ORD-22: money that came in for an order, and who recorded it. */
export interface OrderPaymentView {
  id: string;
  method: PaymentMethod;
  amount: string;
  senderNumber: string | null;
  transactionId: string | null;
  verifiedBy: OrderPerson | null;
  verifiedAt: Date;
  /** Agreed 2026-10-30: recorded by mistake and voided -- who, when and why; it no longer counts toward what is paid. */
  voided: { by: OrderPerson | null; at: Date; reason: string } | null;
  /** PAY-20 (Slice 5.3): marked refunded -- who, when and the note; it no longer counts either. */
  refunded: { by: OrderPerson | null; at: Date; note: string } | null;
  /** VER-12 (Slice 5.3): how it was verified, and the payment session it came from, if any. */
  verificationLevel: VerificationLevel;
  sessionId: string | null;
}

/** ORD-13: one order as the list shows it. */
export interface OrderListItem {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  source: OrderSource;
  fulfilmentType: FulfilmentType;
  customerName: string | null;
  customerPhone: string | null;
  /** CUS-09: its customer was deleted at a privacy request. */
  customerErased: boolean;
  tableRef: string | null;
  items: number;
  grandTotal: string;
  codAmount: string;
  cancelReason: CancelReason | null;
  holdUntil: Date | null;
  createdAt: Date;
  /** PYG-22: how much of it the shop has opened. */
  access: OrderAccess;
  /** OQ-13: why it arrived locked; null if it never did. */
  lockReason: OrderLockReason | null;
  /** Slice 4.8a: where it goes, the thana and its zilla named; null for one at the counter. A locked order names its
   * zilla alone (PF-21). */
  area: OrderArea | null;
  /** ONBOARDING-FLOW-DESIGN §7.2: the zone a delivery with no thana was priced for (a shopper's inside or outside),
   * named; null for every other order. */
  zone: Bilingual | null;
  /** ORD-51 (Slice 4.8a): how many calls went unanswered, as the order shows it. */
  unansweredCalls: number;
  /** Slice 6.7 (read agreed 2026-11-06): where its live parcel stands, for the row's courier line. */
  parcel: { courierKey: CourierKey; state: ParcelState; reading: ParcelReading | null } | null;
  /** Slice 6.7: what a courier reported on one of its parcels that staff haven't marked seen. */
  attention: ParcelAttention | null;
  /** OB-20: the delivery address line (house, road, area); null at the counter, and on a locked order (PF-21). */
  deliveryAddress: string | null;
  /** INV-25 (OB-11): how many units its lines still wait for; "0.000" when none. */
  short: string;
  /** OB-20: the photos its first three lines were ordered with, in line order. */
  thumbs: string[];
  /** The seller app's row (C-12): its first line's product name ("চিকনকারি কুর্তি +1" with `items`). */
  firstItem: string | null;
}

/** A thana and the zilla it is in, both named in each language. */
export interface OrderArea {
  /** Null on a locked order, which names its zilla alone (PF-21). */
  thana: { id: number; nameEn: string; nameBn: string } | null;
  zilla: { id: number; nameEn: string; nameBn: string };
}

/** Slice 4.8b: Home's order figures -- orders:read. */
export interface OrderHomeView {
  toConfirm: number;
  callsDue: number;
  toShip: number;
  today: number;
  yesterday: number;
  /** This month's sales, the Sales page's own revenue (STA-01). */
  monthSales: string;
}

/** API-17: one page of orders, with how many match in all. */
export interface OrderPage {
  orders: OrderListItem[];
  /** PYG-22 (PF-25): how many of the shop's orders are still locked, whatever the filter. */
  locked: number;
  /** INV-25 (OB-11): how many of the shop's orders still wait for stock, whatever the filter. */
  short: number;
  page: number;
  limit: number;
  total: number;
  pages: number;
}

/** D4-9: an order priced before it is made -- the New order screen's totals. */
export interface OrderQuote {
  items: {
    variantId: string;
    productName: string;
    listPrice: string;
    unitPrice: string;
    quantity: string;
    /** MNU-02 (Slice 4.6b): the options chosen, priced in. */
    modifiers: LineModifierSnapshot[];
    itemTotal: string;
    deliveryCharge: string;
    advance: string;
    /** QD-5, QD-6: its share of its product's rule cut. */
    ruleDiscount: string;
  }[];
  deliveryZone: { id: string; name: Bilingual; charge: string } | null;
  subtotal: string;
  deliveryCharge: string;
  discount: string;
  grandTotal: string;
  advanceDue: string;
  codAmount: string;
  /** TAX-03: what the grand total includes, a line per class and rate. */
  taxes: OrderTaxLine[];
  warnings: OrderWarning[];
  /** QD-11 (§7.4): each product's rule as it applies, for New order's lines and their সরান. */
  quantityRules: OrderQuantityRule[];
  /** QD-7, OD-7: the delivery charge made free, and by what. */
  deliveryWaived: string;
  deliveryFreeBy: DeliveryFreeBy | null;
}

/** D4-8: an order made, or the reply stored for the same key earlier, replayed. */
export type OrderCreated =
  { replayed: false; order: OrderView } | { replayed: true; body: unknown };

/** ORD-17, LND-11: an item as the shopper sees it -- what it is and what it came to, never the shop's own figures. */
export interface ShopperItemView {
  variantId: string | null;
  productName: string;
  /** ATR-09: the values that make the variant (Size: L); never a design's name, which the photo shows (PD-6). */
  attributes: LineAttributeSnapshot[];
  /** ATR-20 (PD-6, PD-7): the photo the line was ordered with, a design's cover for a design; null for none. */
  thumbnail: string | null;
  quantity: string;
  stockUnit: StockUnit;
  unitPrice: string;
  itemTotal: string;
  /** QD-17: its share of its product's rule cut, already off `itemTotal`. */
  ruleDiscount: string;
  /** MNU-02 (Slice 4.6b): the options chosen ("Spice level: Hot +0"), already in the unit price. */
  modifiers: { groupName: string; optionName: string; priceChange: string }[];
}

/** The totals a shopper is shown, in TK. */
export interface ShopperTotals {
  subtotal: string;
  deliveryCharge: string;
  discount: string;
  grandTotal: string;
  /** PRD-08: what is paid on delivery. */
  codAmount: string;
  /** TAX-03 (Slice 4.6a): what the grand total includes, a line per class and rate. */
  taxes: OrderTaxLine[];
  /** QD-17: the rules that cut the order (its own lines on the placed and tracking pages), and delivery made free. */
  quantityRules: OrderQuantityRule[];
  deliveryWaived: string;
}

/** TAX-03: one class's tax an order's total includes ("includes ৳X VAT (15%)"). */
export interface OrderTaxLine {
  name: string;
  rate: string;
  amount: string;
}

/**
 * ORD-02, LND-11, SFT-06: a shopper's order as placed: its number and tracking ID for the confirmation, and the ID of
 * Meta's `Purchase` event, which the browser sends with the same ID so Meta counts the purchase once (LND-16).
 */
/** PAY-01 (Phase 5 Slice 5.2): an order's open payment -- the page's address, the amount and when it runs out. */
export interface OrderPaymentLink {
  paymentUrl: string;
  amount: string;
  expiresAt: Date;
}

export interface PlacedOrderView extends ShopperTotals {
  orderNumber: string;
  trackingId: string;
  status: OrderStatus;
  createdAt: Date;
  items: ShopperItemView[];
  purchaseEventId: string;
  /** LND-10, SFT-07 (Slice 5.2): where the shopper pays an advance; null for cash on delivery. */
  payment: OrderPaymentLink | null;
}

/** ORD-17 (agreed 2026-10-30): the steps a shopper is shown; calls, a hold and a review stay the shop's own. */
export type TrackingStepName = 'placed' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';

export interface TrackingStep {
  step: TrackingStepName;
  at: Date;
}

/** ORD-17 (Slice 4.8e): an item on the tracking page, with what the checkout showed of it. */
export interface TrackedItemView extends ShopperItemView {
  /** ATR-08: what the shopper answered ("Name on the cake": "Rafi"). */
  captured: { name: string; value: string }[];
  /** CMB-04: a combo's parts as ordered, each its units in one combo; empty for any other item. */
  components: { productName: string; attributes: LineAttributeSnapshot[]; quantity: string }[];
}

/**
 * ORD-17, SFT-08 (amended 2026-10-30, the storefront sketch's courier line): an order by its tracking ID: its status,
 * timeline, items and totals, and once it ships its courier and tracking link -- never its customer's address or phone.
 */
export interface TrackedOrderView extends ShopperTotals {
  orderNumber: string;
  trackingId: string;
  status: OrderStatus;
  timeline: TrackingStep[];
  items: TrackedItemView[];
  due: string;
  courier: { name: string | null; trackingCode: string | null; trackingLink: string | null } | null;
  /** CRR-12, read agreed 2026-11-05: its courier's latest words once shipped, in whichever language it gave, plain and cut short. */
  courierMessage: { en: string | null; bn: string | null; at: Date } | null;
  /** Slice 6.7: the courier says the parcel is going back to the shop, and the shop hasn't recorded its return yet. */
  courierReturning: boolean;
  /** Slice 5.2: an unverified order's open payment, to go back to; null for none. */
  payment: (OrderPaymentLink & { state: PaymentSessionState }) | null;
  /**
   * PFQ-5: the shop's phone for this order's tracking page, on a shop whose storefront hides it (PF-40), once the
   * seller has seen the shopper's phone; null otherwise (a shop that shows its contact shows it on every page anyway).
   */
  shopPhone: string | null;
}
