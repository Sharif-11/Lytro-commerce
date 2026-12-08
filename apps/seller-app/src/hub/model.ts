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

/** The permissions B's screens ask about (STF-11). The owner holds every one. */
export type Permission =
  | 'orders:read'
  | 'orders:manage'
  | 'orders:delete'
  | 'payments:read'
  | 'payments:manage'
  | 'inventory:manage'
  // PR F: the wallet's own (a top-up is the balance's).
  | 'balance:read'
  | 'balance:manage';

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
  productId: string | null;
  variantId: string | null;
  productName: string;
  attributes: LineAttribute[];
  thumbnail: { mediaId: string; url: string; largeUrl?: string } | null;
  unitPrice: string;
  quantity: string;
  itemDiscount: string;
  itemTotal: string;
  captured: unknown[];
  modifiers: { groupId: string; optionId: string; optionName: string }[];
  components: { partPosition: number; variantId: string | null; productName: string }[];
  returnedQuantity: string;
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
}

export interface OrderPayment {
  id: string;
  voided: unknown;
}

export interface Order {
  id: string;
  orderNumber: string;
  trackingId: string;
  source: OrderSource;
  access: OrderAccess;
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
}

export interface PickerItem {
  id: string;
  name: string;
  minPrice: string;
  maxPrice: string;
  image: string | null;
  variantCount: number;
  available: string | null;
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
  variants: {
    variantId: string;
    label: string;
    image: string | null;
    design: { id: string; name: string } | null;
    restLabel: string;
    price: string;
    available: string | null;
  }[];
  parts: unknown[];
  modifierGroups: { minSelect: number }[];
  asked: unknown[];
}

export interface OrderQuote {
  subtotal: string;
  deliveryCharge: string;
  discount: string;
  grandTotal: string;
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
  } | null;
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
