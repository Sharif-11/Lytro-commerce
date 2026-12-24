import type { DeliveryFreeBy, OrderQuantityRule } from '@lytronix/validators';
import type { LockReason } from '../over-quota/model';

/**
 * The dashboard API's order, home, bell and chat answers, as the app reads them (apps/dashboard/src/types/orders.ts,
 * home.ts, couriers.ts; packages/validators' enums). The app keeps its own copy of the shapes it uses, as it does for
 * `/me`, so it carries no server code; the values are the server's own strings.
 */

export type OrderStatus =
  | 'unverified'
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'partial_delivered'
  | 'completed'
  | 'cancelled'
  | 'hold'
  | 'in_review'
  | 'refunded'
  | 'returned';

export type FulfillmentStatus =
  | 'unfulfilled'
  | 'processing'
  | 'partially_shipped'
  | 'shipped'
  | 'partially_delivered'
  | 'delivered'
  | 'returned';

export type CallOutcome = 'confirmed' | 'no_answer' | 'call_back_later' | 'cancelled';

/** ORD-52's reasons, in the order the web's cancel sheet lists them. */
export const CANCEL_REASONS = [
  'customer_cancelled',
  'fake_order',
  'unreachable',
  'out_of_stock',
  'duplicate',
  'advance_not_paid',
  'other',
] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

export type OrderAccess = 'open' | 'locked' | 'phone' | 'confirmed';
export type FulfilmentType = 'delivery' | 'takeaway' | 'dine_in';
export type OrderSource = 'dashboard' | 'api' | 'storefront' | 'landing_page';
export type CourierKey = 'steadfast' | 'pathao' | 'redx';
export type ParcelState = 'booking' | 'booked' | 'unknown' | 'refused' | 'cancelled';
/** CRR-08: the states in which a parcel stands for its order. */
export const LIVE_PARCEL_STATES: readonly ParcelState[] = ['booking', 'booked', 'unknown'];
export type ParcelReading =
  | 'booked'
  | 'with_courier'
  | 'unconfirmed'
  | 'hold'
  | 'delivered'
  | 'partly_delivered'
  | 'returning'
  | 'problem';

/** The permissions the native screens ask about (STF-11). The owner holds every one. */
export type Permission =
  | 'orders:read'
  | 'orders:manage'
  | 'orders:delete'
  | 'payments:read'
  | 'payments:manage'
  | 'inventory:read'
  | 'inventory:manage'
  | 'products:read'
  | 'products:manage'
  | 'customers:read'
  | 'customers:manage'
  // PR F: the wallet's own (a top-up is the balance's).
  | 'balance:read'
  | 'balance:manage'
  // PR D: deciding a payment, the listener phones, the wallets' page and the couriers'.
  | 'payments:verify'
  | 'listener:read'
  | 'listener:manage'
  | 'wallets:read'
  | 'couriers:manage'
  | 'audit:read'
  | 'notices:read'
  // E1: the menu's and the settings' (the web's shell/hubs and settings rows).
  | 'staff:read'
  | 'staff:manage'
  | 'chat:read'
  | 'settings:manage'
  | 'wallets:manage'
  | 'sms:read'
  | 'sms:manage'
  | 'fraud:read'
  | 'fraud:manage'
  | 'keys:manage';

export interface Viewer {
  isOwner: boolean;
  permissions: readonly string[];
  /** C-89: a read-only shop changes nothing of its orders or stock until a plan is taken. */
  readOnly?: boolean;
}

export interface Named {
  id: number;
  nameEn: string;
  nameBn: string;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  fulfillmentStatus: FulfillmentStatus;
  source: OrderSource;
  fulfilmentType: FulfilmentType;
  customerName: string | null;
  customerPhone: string | null;
  customerErased: boolean;
  items: number;
  grandTotal: string;
  holdUntil: string | null;
  createdAt: string;
  access: OrderAccess;
  /** OVER-QUOTA-ORDERS-DESIGN OQ-2: why a locked order is locked (past the plan's quota); absent from older servers. */
  lockReason?: LockReason | null;
  unansweredCalls: number;
  parcel: { courierKey: CourierKey; state: ParcelState; reading: ParcelReading | null } | null;
  deliveryAddress: string | null;
  area: { thana: Named | null; zilla: Named } | null;
  short: string;
  thumbs: string[];
  /** The row's first item (absent from a server before B). */
  firstItem?: string | null;
}

export interface OrderPage {
  orders: OrderSummary[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface LineAttribute {
  name: string;
  value: string;
  variantDefining: boolean;
  design?: true;
}

export interface OrderItem {
  id: string;
  short: string;
  /** OB-12: what older orders wait for on the same stock, which gets it first; null when none (absent before #448). */
  ahead?: { orders: number; quantity: string } | null;
  productId: string | null;
  variantId: string | null;
  productName: string;
  attributes: LineAttribute[];
  thumbnail: { mediaId: string; url: string; largeUrl?: string } | null;
  unitPrice: string;
  quantity: string;
  itemDiscount: string;
  itemTotal: string;
  captured: { attributeId: string; name: string; value: string }[];
  /** MNU-02: the add-ons chosen, already in the unit price; their names and prices as ordered (OC-02). */
  modifiers: {
    groupId: string;
    optionId: string;
    optionName: string;
    groupName?: string;
    priceChange?: string;
  }[];
  components: OrderComponent[];
  returnedQuantity: string;
  /** QD-5, QD-6: its share of its product's rule cut (absent from an older server). */
  ruleDiscount?: string;
  /** UOM-01: the unit the line is counted in (OC-06); absent from a server before it, read as পিস. */
  stockUnit?: string;
  /** A pack's amount of its unit in one piece ("5" litres a bottle), or null (OC-06's "মোট 10 লিটার"). */
  packAmount?: string | null;
  /** Its weight as ordered, for the courier's weight (null when the product has none). */
  weightKg?: string | null;
  /** PD-9: a design's line prints its SKU on the label (C-23). */
  sku?: string | null;
}

/** CMB-04: one item inside a combo line, its units in one combo. */
export interface OrderComponent {
  partPosition: number;
  variantId: string | null;
  productName: string;
  attributes?: LineAttribute[];
  quantity?: string;
  /** The owner, 2026-11-19: its SKU, unit and photo as ordered (OC-03's chips inside a combo). */
  sku?: string | null;
  stockUnit?: string;
  thumbnail?: { mediaId: string; url: string; largeUrl?: string } | null;
}

export interface OrderCall {
  id: string;
  outcome: CallOutcome;
  callBackAt: string | null;
  note: string | null;
  at: string;
}

export interface ParcelNews {
  source: string;
  rawStatus: string | null;
  message: { en: string | null; bn: string | null };
  at: string;
}

export interface OrderParcel {
  courierKey: CourierKey;
  state: ParcelState;
  consignmentId: string | null;
  trackingCode: string | null;
  courierStatus: string | null;
  cod: string;
  deliveryCharge: string | null;
  refusal: string | null;
  settled: boolean;
  settleProblem: string | null;
  createdAt: string;
  reading: ParcelReading | null;
  lastNewsAt: string | null;
  news: ParcelNews[];
  /** The weight sent with the booking, kg: the label's Weight row (C-23); absent from an older answer. */
  weightKg?: string | null;
}

export type PaymentMethod =
  'cash_on_delivery' | 'cash' | 'bkash' | 'nagad' | 'rocket' | 'upay' | 'bank';

/** VER-02: how a payment was verified; only a manual one can be voided. */
export type VerificationLevel = 'manual' | 'listener' | 'gateway';

/** ORD-15, PAY-20: money in for an order, voided or marked refunded once. */
export interface OrderPayment {
  id: string;
  method: PaymentMethod;
  amount: string;
  senderNumber: string | null;
  transactionId: string | null;
  verifiedBy: { name: string } | null;
  verifiedAt: string;
  voided: { at: string; reason: string } | null;
  refunded: { by: { name: string } | null; at: string; note: string } | null;
  verificationLevel: VerificationLevel;
}

/** POST /orders/:id/payment-link (PAY-24): the page the customer pays on, open 24 hours. */
export interface PaymentLink {
  paymentUrl: string;
  amount: string;
  expiresAt: string;
}

/** INV-14: one serial-numbered part of an order (GET /orders/:id/serials), a line or a combo's component. */
export interface OrderSerialItem {
  lineId: string;
  variantId: string;
  productName: string;
  quantity: string;
  serialFormat: string;
  /** While the order waits: the serials it can be sent with. */
  inStock: string[];
  /** Once it has gone: the serials it was sent with, not back yet. */
  sent: string[];
}

/** The serials a serial-numbered line, or a combo's component (by its variant), is sent with (INV-14). */
export interface SentSerials {
  lineId: string;
  variantId?: string;
  serials: string[];
}

/** POST /orders/:id/returns (ORD-10): one item back, sellable into stock and damaged written off. */
export interface ReturnedItem {
  lineId: string;
  sellable: number;
  damaged: number;
  serials?: { sellable: string[]; damaged: string[] };
  components?: {
    variantId: string;
    damaged: number;
    serials?: { sellable: string[]; damaged: string[] };
  }[];
}

/** GET /couriers/adapters (CRR-01): what each courier needs to book. */
export interface CourierAdapter {
  key: CourierKey;
  name: string;
  needsArea: boolean;
  hasPlaces: boolean;
  takesWeight: boolean;
  canCancel: boolean;
}

/** GET /couriers/:key/areas (CUS-12): one of the courier's areas, a likely match marked. */
export interface CourierAreaChoice {
  areaCode: string;
  name: string;
  suggested: boolean;
}

/** GET /couriers/:key/places: Pathao's city, zone or area. */
export interface CourierPlace {
  id: string;
  name: string;
}

/** GET /couriers/:key/last-place: where this courier last took the customer's parcel. */
export interface LastCourierPlace {
  areaCode: string;
  name: string | null;
  zillaId: number | null;
  cityId: string | null;
  zoneId: string | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  trackingId: string;
  source: OrderSource;
  access: OrderAccess;
  /** OQ-2: past the plan's quota, masked until unlocked (OQ-3). */
  lockReason?: LockReason | null;
  district: Named | null;
  status: OrderStatus;
  fulfillmentStatus: FulfillmentStatus;
  holdUntil: string | null;
  confirmedAt: string | null;
  fulfilmentType: FulfilmentType;
  customerOrders: number | null;
  customerErased: boolean;
  customerName: string | null;
  customerPhone: string | null;
  location: (Named & { zillaId: number }) | null;
  deliveryAddress: string | null;
  deliveryZone: { id: string; name: { en: string; bn: string }; charge: string } | null;
  cancelReason: CancelReason | null;
  subtotal: string;
  deliveryCharge: string;
  discount: string;
  grandTotal: string;
  advanceDue: string;
  codAmount: string;
  due: string;
  courierName: string | null;
  trackingCode: string | null;
  trackingLink: string | null;
  shippedAt: string | null;
  notes: string | null;
  createdAt: string;
  items: OrderItem[];
  /** QD-7, QD-12: delivery made free, by what, and the copy of each rule (absent from an older server). */
  deliveryWaived?: string;
  deliveryFreeBy?: DeliveryFreeBy | null;
  quantityRules?: OrderQuantityRule[];
  short: string;
  calls: OrderCall[];
  payments: OrderPayment[];
  parcel: OrderParcel | null;
}

export interface CourierConnection {
  courierKey: CourierKey;
  name: string;
  isDefault: boolean;
  retiring: boolean;
  /** A refused Pathao login is `login_refused` (C-44); absent from an older answer. */
  state?: string;
  /** D6-11: a lost answer is asked again by the order's number (Steadfast today). */
  asksByOrderNumber?: boolean;
}

export interface PickerItem {
  id: string;
  name: string;
  minPrice: string;
  maxPrice: string;
  image: string | null;
  variantCount: number;
  available: string | null;
  /** UOM-01, the owner's fixes (item 18): its unit; absent from a server before them. */
  stockUnit?: string;
}

export interface PickerPage {
  products: PickerItem[];
  page: number;
  pages: number;
}

export interface PickerProduct {
  id: string;
  name: string;
  kind: string;
  /** UOM-01: what its stock is counted in (item 18 names it beside what is left). */
  stockUnit?: string;
  variants: {
    variantId: string;
    label: string;
    image: string | null;
    design: { id: string; name: string } | null;
    restLabel: string;
    price: string;
    available: string | null;
  }[];
  /** CMB-03: a combo's parts; one with a single variant is fixed, one with more is chosen for each unit. */
  parts: PickerPart[];
  /** MNU-02: its add-on groups. */
  modifierGroups: PickerModifierGroup[];
  /** ATR-08: what the seller asks when it is ordered. */
  asked: PickerAsked[];
}

/** One line of an order being made or edited, with what the screens show of it. */
export interface DraftLine {
  variantId: string;
  quantity: number;
  productName: string;
  label: string;
  /** Each one's price: the variant's with its add-ons. */
  price: string;
  image: string | null;
  /** CMB-03 (C-38): a combo's choice parts, a variant for each unit of one combo. */
  choices?: { part: number; variantIds: string[] }[];
  /** MNU-02 (C-38): the options chosen in each add-on group. */
  modifiers?: { groupId: string; optionIds: string[] }[];
  /** ATR-08: the answers given. */
  captured?: { attributeId: string; value: string }[];
  /** A combo's choices, as the line says them ("ওড়না · লাল"). */
  choiceText?: string;
  /** MNU-02: the add-ons chosen, each with its price for one; the line says them with its count (addOnsLine). */
  addOns?: { name: string; price: string }[];
}

export interface PickerPart {
  position: number;
  quantity: string;
  variants: {
    variantId: string;
    productName: string;
    label: string;
    onSale: boolean;
    available: string | null;
  }[];
}

export interface PickerModifierGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: { id: string; name: string; priceChange: string; isDefault: boolean }[];
}

export interface PickerAsked {
  attributeId: string;
  name: string;
  dataType: string;
}

export interface OrderQuote {
  subtotal: string;
  deliveryCharge: string;
  discount: string;
  grandTotal: string;
  /** QD-11, QD-14: each product's rule as it applies, and delivery made free (absent from an older server). */
  quantityRules?: OrderQuantityRule[];
  deliveryWaived?: string;
  deliveryZone: { id: string; name: { en: string; bn: string }; charge: string } | null;
}

export interface Locations {
  zillas: (Named & { thanas: Named[] })[];
}

export type AddressFieldState = 'found' | 'check' | 'missing';

/** POST /orders/read-address (ORD-30…34): what a message gave. */
export interface AddressRead {
  draft: {
    customerName: string | null;
    phone: string | null;
    zillaId: number | null;
    locationId: number | null;
    deliveryAddress: string | null;
    notes: string | null;
  };
  fields: Record<
    'customerName' | 'phone' | 'zilla' | 'thana' | 'deliveryAddress' | 'notes',
    AddressFieldState
  >;
  written: { phone: string | null; zilla: string | null; thana: string | null };
  charged: {
    paidFrom: 'balance' | 'allowance';
    amount: string;
    allowanceLeft: number | null;
  } | null;
}

export interface HomeView {
  stock: { low: number; out: number; expiringBatches: number; short?: number } | null;
  orders: {
    toConfirm: number;
    callsDue: number;
    toShip: number;
    today: number;
    yesterday: number;
    monthSales: string;
  } | null;
  balance: { amount: string; low: boolean } | null;
  topUpsBeingChecked: { count: number; amount: string } | null;
  paymentsBeingChecked: { count: number; amount: string } | null;
  paymentsToVerify: number | null;
  paymentNeedingYou: {
    id: string;
    kind: string;
    amount: string;
    state: string;
    trusted?: boolean;
  } | null;
  staffWithoutPassword: number | null;
  /** The owner's set-up checklist (C-84's facts too); staff get none. */
  checklist:
    | ({ whatsapp: boolean; whatsappOffer: string | null } & import('../account/rules').SetupFacts)
    | null;
  /** #477 (MORE-ORDERS-PLAN MO-4): absent from a server without it. */
  incompleteOrders?: number | null;
  funnel?: {
    today: FunnelFigures;
    week: FunnelFigures;
    topChannel: string | null;
  } | null;
}

export interface FunnelFigures {
  people: number;
  form: number;
  phone: number;
  confirm: number;
  orders: number;
}

/** What `/me` answers that B's screens read, beyond the shop list. */
export interface MeShop {
  isOwner: boolean;
  permissions: string[];
  /** E1 (F-01): the person's own name in this shop, and the roles they hold (none for the owner). */
  name?: string | null;
  roles?: string[];
  /** E1 (F-01): every shop the person may open; more than one offers বদলান. */
  shops?: { slug: string; shopName: string; role: 'owner' | 'staff' }[];
  /** C-88: Lytro's email to the owner bounces. */
  emailBounced?: boolean;
  tenant: {
    slug: string;
    shopName: string;
    state: string;
    suspended: boolean;
    periodEnd: string | null;
    logo: { urls: { thumbnail: string } } | null;
    /** PR F: the plan and its term, and how a lapse runs (G-16…G-21, Billing, Plans). */
    planName?: string | null;
    billingTerm?: { id: string; labelEn: string; labelBn: string; months: number } | null;
    lapseStages?: { grace: number; readOnly: number; locked: number; archived: number } | null;
    /** Slice 13: the shop's own domain while it serves; its product links use it (PR C). */
    ownDomain?: string | null;
    /** ONBOARDING-FLOW-DESIGN §7.2: still showing its sample products (D-37). */
    sampleProducts?: boolean;
    /** PREPAID-PLAN PP-15: the plan charges usage fees (Basic); absent from a server before it. */
    usageFees?: boolean;
  } | null;
  /** CS-4: a Lytro setup session; null for a person's own. */
  setup?: { operator: string | null; endsAt: string } | null;
}

/** GET /balance: the shop's credits as taka (1 taka = 100 credits), what open checkouts hold, and a frozen one. */
export interface BalanceView {
  amount: string;
  held: string;
  frozen: boolean;
}

/** GET /balance/current-rates: one of Lytro's prices, by its key. */
export interface RateValue {
  key: string;
  value: string;
}

export interface NotificationView {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  createdAt: string;
  read: boolean;
}

export interface NotificationPage {
  items: NotificationView[];
  unread: number;
  next: string | null;
}

export interface ChatMessage {
  id: string;
  senderKind: 'owner' | 'staff' | 'lytro' | 'system';
  senderName: string | null;
  systemKind: string | null;
  body: string;
  photos: { id: string; removed: boolean }[];
  createdAt: string;
}

/** POST /chat/photos (LC-8): where one photo goes, and its key for the message. */
export interface ChatPhotoUpload {
  key: string;
  upload: { url: string; method: 'PUT'; headers: Record<string, string>; expiresAt: string };
}

export interface ChatView {
  enabled: boolean;
  messages: ChatMessage[];
  unread: number;
  hours: { opensHour: number; closesHour: number; open: boolean };
  whatsapp: string | null;
}

/** #477 (MO-4): one incomplete order. */
export interface IncompleteOrder {
  id: string;
  phone: string;
  name: string | null;
  delivery: 'inside' | 'outside' | null;
  address: string | null;
  lines: {
    variantId: string;
    productId: string;
    productName: string;
    label: string;
    price: string;
    quantity: number;
    image: string | null;
  }[];
  total: string;
  pageKind: 'product' | 'landing' | 'checkout';
  channel: string;
  stoppedAt: 'phone' | 'details' | 'confirm';
  updatedAt: string;
}

/** GET /customers (CUS-02): one customer as the list gives it. */
export interface CustomerSummary {
  id: string;
  name: string | null;
  phone: string | null;
  orderCount: number;
}

/** GET /fraud-checks?phone= and POST /fraud-checks (FRD-01): a phone's delivery record. */
export interface FraudCheck {
  id: string;
  phone: string;
  checkedAt: string;
  sources: {
    source: 'steadfast' | 'own_orders';
    state: 'answered' | 'not_connected' | 'failed';
    cached: boolean;
  }[];
  steadfast: {
    deliveredPercent: number | null;
    cancelledPercent: number | null;
    returnedPercent: number | null;
    reports: number;
    doubtful: boolean;
  } | null;
  ownOrders: { delivered: number; returned: number; cancelled: number };
  cost: string;
}
