import type { ApiClient } from '@lytronix/api-client';
import type {
  AddressRead,
  BalanceView,
  CallOutcome,
  CancelReason,
  ChatMessage,
  ChatView,
  ChatPhotoUpload,
  CourierAdapter,
  CourierAreaChoice,
  CourierConnection,
  CourierPlace,
  CustomerSummary,
  FraudCheck,
  CourierKey,
  HomeView,
  IncompleteOrder,
  LastCourierPlace,
  Locations,
  MeShop,
  NotificationPage,
  Order,
  OrderPage,
  OrderQuote,
  OrderSerialItem,
  OrderSource,
  PaymentLink,
  RateValue,
  PaymentMethod,
  PickerPage,
  PickerProduct,
  ReturnedItem,
  SentSerials,
} from './model';
import { isoDay } from './rules';

/** The Orders list's tabs, the day's work first (the dashboard's ORDER_TABS, then the More ones). */
export const LIST_TABS = [
  'pending',
  'confirmed',
  'processing',
  'hold',
  'shipped',
  'all',
  'delivered',
  'returned',
  'cancelled',
] as const;
export type ListTab = (typeof LIST_TABS)[number];

/** C-13's courier chips: booked with one of them, or shipped by hand (GET /orders `courier`). */
export const COURIER_FILTERS = ['steadfast', 'pathao', 'redx', 'hand'] as const;
export type CourierFilter = (typeof COURIER_FILTERS)[number];

/** C-13's payment chips: cash on delivery, an advance taken, a TrxID to verify (GET /orders `payment`). */
export const PAYMENT_FILTERS = ['cod', 'advance', 'to_verify'] as const;
export type PaymentFilter = (typeof PAYMENT_FILTERS)[number];

/** C-13's filter: a span of days, where the order came from, its courier, its payment, the orders still waiting for stock. */
export interface ListFilter {
  q: string;
  span: 'today' | 'week' | 'month' | null;
  source: OrderSource | null;
  courier: CourierFilter | null;
  payment: PaymentFilter | null;
  short: boolean;
  /** OQ-13: the orders locked past the plan's quota (GET /orders `access=locked`). */
  locked: boolean;
  /** C-68: the days picked (YYYY-MM-DD in Dhaka), in place of a span; `to` null for one day. */
  from: string | null;
  to: string | null;
}

export const NO_FILTER: ListFilter = {
  q: '',
  span: null,
  source: null,
  courier: null,
  payment: null,
  short: false,
  locked: false,
  from: null,
  to: null,
};

/** GET /orders's query for a tab, a filter and a page (the dashboard's `query`). */
export function listQuery(
  tab: ListTab,
  filter: ListFilter,
  page: number,
  now: Date,
  limit = 20,
): string {
  const params = new URLSearchParams();
  if (tab !== 'all') params.set('status', tab);
  if (filter.q.trim() !== '') params.set('q', filter.q.trim());
  if (filter.from !== null) {
    params.set('dateFrom', filter.from);
    params.set('dateTo', filter.to ?? filter.from);
  } else if (filter.span !== null) {
    const from = new Date(now);
    if (filter.span === 'week') from.setTime(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    if (filter.span === 'month') {
      const day = isoDay(now);
      params.set('dateFrom', `${day.slice(0, 8)}01`);
    } else {
      params.set('dateFrom', isoDay(from));
    }
    params.set('dateTo', isoDay(now));
  }
  if (filter.source !== null) params.set('source', filter.source);
  if (filter.courier !== null) params.set('courier', filter.courier);
  if (filter.payment !== null) params.set('payment', filter.payment);
  if (filter.short) params.set('short', 'yes');
  if (filter.locked) params.set('access', 'locked');
  params.set('page', String(page));
  params.set('limit', String(limit));
  return params.toString();
}

/** A call's outcome as POST /orders/:id/calls takes it (ORD-51). */
export type CallBody =
  | { outcome: Extract<CallOutcome, 'confirmed' | 'no_answer'>; note?: string }
  | { outcome: 'call_back_later'; callBackAt: string; note?: string }
  | { outcome: 'cancelled'; reason: CancelReason; note?: string };

/** One line of a new or edited order (orderItemSchema). */
export interface LineInput {
  /** ORD-11: a line the order already has, keeping its price, combo picks and add-ons unless set again. */
  lineId?: string;
  variantId: string;
  quantity: number;
  /** ORD-06 (C-40): the price for each set by hand. */
  unitPrice?: number;
  itemDiscount?: number;
  /** CMB-03 (C-38): a variant for each unit of each choice part, for every combo of the line. */
  choices?: { part: number; variantIds: string[] }[];
  /** MNU-02 (C-38): the options chosen in each add-on group. */
  modifiers?: { groupId: string; optionIds: string[] }[];
  /** ATR-08: the answers to what the product asks. */
  captured?: { attributeId: string; value: string }[];
}

/** POST /orders and POST /orders/quote's body, as the app sends it (createOrderSchema). */
export interface OrderInput {
  customerName?: string;
  phone?: string;
  fulfilmentType: 'delivery';
  locationId?: number;
  deliveryAddress?: string;
  notes?: string;
  status?: 'pending' | 'confirmed';
  payment?: {
    method: 'cash' | 'bkash' | 'nagad' | 'rocket' | 'upay';
    amount: number;
    senderNumber?: string;
    transactionId?: string;
  };
  items: LineInput[];
  /** #477 (G-26): the incomplete order this one was made from, which then leaves the list. */
  fromIncompleteId?: string;
  /** QUANTITY-DISCOUNT-DESIGN QD-11: the products whose rule is removed on this order (QD-15's সরান). */
  removedRules?: string[];
}

/** POST /orders/:id/book: the courier, and what RedX's area or Pathao's places and the IMEIs need (CRR-05…CRR-10). */
export interface BookInput {
  courierKey: CourierKey;
  areaCode?: string;
  cityId?: string;
  zoneId?: string;
  serials?: SentSerials[];
}

/** POST /orders/:id/payments (ORD-15, ORD-22): how it came, the amount, and the wallet's or bank's details. */
export interface PaymentInput {
  method: Exclude<PaymentMethod, 'cash_on_delivery'>;
  amount: string;
  senderNumber?: string;
  transactionId?: string;
}

/** POST /orders/:id/ship (ORD-09): the courier, a tracking code or link, and each serial-numbered unit's serial. */
export interface ShipInput {
  courierName: string;
  trackingCode?: string;
  trackingLink?: string;
  serials?: SentSerials[];
}

/** POST /orders/:id/parcel/settle (D6-11): a lost answer settled from the courier's panel. */
export type SettleInput =
  | { outcome: 'booked'; consignmentId: string; trackingCode?: string }
  | { outcome: 'not_booked' }
  | { outcome: 'retry' };

/** PATCH /orders/:id: the customer's details and the lines, as C-35 changes them. */
export interface OrderEdit {
  customerName?: string;
  phone?: string;
  deliveryAddress?: string;
  notes?: string | null;
  items?: LineInput[];
}

/**
 * The dashboard API calls Home and Orders make (PR B), through the app's session: its cookie, anti-CSRF token, shop
 * and language. No route is new; each is the one the dashboard calls for the same screen.
 */
export class HubApi {
  constructor(private readonly api: ApiClient) {}

  me(): Promise<MeShop> {
    return this.api.get<MeShop>('/me');
  }

  home(): Promise<HomeView> {
    return this.api.get<HomeView>('/home');
  }

  saveWhatsapp(phone: string): Promise<unknown> {
    return this.api.patch('/shop-settings', { whatsapp: phone });
  }

  orders(query: string): Promise<OrderPage> {
    return this.api.get<OrderPage>(`/orders?${query}`);
  }

  order(id: string): Promise<Order> {
    return this.api.get<Order>(`/orders/${encodeURIComponent(id)}`);
  }

  logCall(id: string, body: CallBody): Promise<Order> {
    return this.api.post<Order>(`/orders/${encodeURIComponent(id)}/calls`, body);
  }

  cancel(id: string, reason: CancelReason, note?: string): Promise<Order> {
    return this.api.post<Order>(`/orders/${encodeURIComponent(id)}/cancel`, {
      reason,
      ...(note ? { note } : {}),
    });
  }

  /** ORD-41: a hold put on (`hold`) or released (null). */
  setHold(id: string, hold: boolean): Promise<Order> {
    return this.api.post<Order>(`/orders/${encodeURIComponent(id)}/override`, {
      override: hold ? 'hold' : null,
    });
  }

  update(id: string, edit: OrderEdit): Promise<Order> {
    return this.api.patch<Order>(`/orders/${encodeURIComponent(id)}`, edit);
  }

  picker(search: string): Promise<PickerPage> {
    const params = new URLSearchParams({ page: '1' });
    if (search.trim() !== '') params.set('search', search.trim());
    return this.api.get<PickerPage>(`/orders/picker?${params.toString()}`);
  }

  pickerProduct(productId: string): Promise<PickerProduct> {
    return this.api.get<PickerProduct>(`/orders/picker/${encodeURIComponent(productId)}`);
  }

  quote(
    body: Omit<OrderInput, 'customerName' | 'phone' | 'notes' | 'status' | 'payment'>,
  ): Promise<OrderQuote> {
    return this.api.post<OrderQuote>('/orders/quote', body);
  }

  /** POST /orders: the key keeps a retried order from being made twice (ORD-01, D4-8); the server refuses one without. */
  create(body: OrderInput, key: string): Promise<Order> {
    return this.api.request<Order>('/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify(body),
    });
  }

  readAddress(text: string): Promise<AddressRead> {
    return this.api.post<AddressRead>('/orders/read-address', { text });
  }

  locations(): Promise<Locations> {
    return this.api.get<Locations>('/locations');
  }

  couriers(): Promise<CourierConnection[]> {
    return this.api
      .get<{ connections: CourierConnection[] }>('/couriers/connections')
      .then((found) => found.connections);
  }

  /** POST /orders/:id/book: once per tap, the key keeps a retried request from booking twice (CRR-07). */
  book(id: string, body: BookInput, key: string): Promise<Order> {
    return this.api.request<Order>(`/orders/${encodeURIComponent(id)}/book`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify(body),
    });
  }

  /** GET /balance (PREPAID-PLAN): the credits, what checkouts hold, and whether they are frozen. */
  balance(): Promise<BalanceView> {
    return this.api.get<BalanceView>('/balance');
  }

  /** GET /balance/current-rates: Lytro's prices now (the order fee's minimum and percentage). */
  currentRates(): Promise<RateValue[]> {
    return this.api.get<RateValue[]>('/balance/current-rates');
  }

  /** GET /couriers/adapters (CRR-01): what each courier needs to book (an area, places, a cancel call). */
  adapters(): Promise<CourierAdapter[]> {
    return this.api
      .get<{ adapters: CourierAdapter[] }>('/couriers/adapters')
      .then((found) => found.adapters);
  }

  /** GET /couriers/:key/areas (CUS-12): the order's thana's areas first, then the district's matching a search. */
  courierAreas(
    key: CourierKey,
    orderId: string,
    q: string,
    zillaId: number | null,
  ): Promise<{ thana: CourierAreaChoice[]; zilla: CourierAreaChoice[] }> {
    const params = new URLSearchParams({ orderId });
    if (q.trim() !== '') params.set('q', q.trim());
    if (zillaId !== null) params.set('zillaId', String(zillaId));
    return this.api.get(`/couriers/${key}/areas?${params.toString()}`);
  }

  /** GET /couriers/:key/places: Pathao's cities; a city's zones; a zone's areas. */
  courierPlaces(
    key: CourierKey,
    orderId: string,
    which: { cityId?: string; zoneId?: string },
  ): Promise<CourierPlace[]> {
    const params = new URLSearchParams({ orderId });
    if (which.zoneId) params.set('zoneId', which.zoneId);
    else if (which.cityId) params.set('cityId', which.cityId);
    return this.api
      .get<{ places: CourierPlace[] }>(`/couriers/${key}/places?${params.toString()}`)
      .then((found) => found.places);
  }

  /** GET /couriers/:key/last-place: where this courier last took this customer's parcel. */
  lastCourierPlace(key: CourierKey, orderId: string): Promise<LastCourierPlace | null> {
    const params = new URLSearchParams({ orderId });
    return this.api
      .get<{ place: LastCourierPlace | null }>(`/couriers/${key}/last-place?${params.toString()}`)
      .then((found) => found.place);
  }

  /** POST /orders/:id/parcel/settle (D6-11, CRR-18): a lost answer settled, or a stuck one tried again. */
  settleParcel(id: string, body: SettleInput): Promise<Order> {
    return this.api.post<Order>(`/orders/${encodeURIComponent(id)}/parcel/settle`, body);
  }

  /** POST /orders/:id/parcel/cancel (CRR-28): only the booking goes; the order stays to book again or ship by hand. */
  cancelBooking(id: string, courierCancelled: boolean): Promise<Order> {
    return this.api.post<Order>(
      `/orders/${encodeURIComponent(id)}/parcel/cancel`,
      courierCancelled ? { courierCancelled: true } : {},
    );
  }

  /** GET /orders/couriers (ORD-09): the couriers the shop has shipped with by hand, the most recent first. */
  shippedWith(): Promise<string[]> {
    return this.api.get<{ couriers: string[] }>('/orders/couriers').then((found) => found.couriers);
  }

  /** GET /orders/:id/serials (INV-14): the order's serial-numbered units. */
  serials(id: string): Promise<OrderSerialItem[]> {
    return this.api
      .get<{ items: OrderSerialItem[] }>(`/orders/${encodeURIComponent(id)}/serials`)
      .then((found) => found.items);
  }

  /** POST /orders/:id/ship (ORD-09): sent by hand or with another courier; its stock leaves. */
  ship(id: string, body: ShipInput): Promise<Order> {
    return this.api.post<Order>(`/orders/${encodeURIComponent(id)}/ship`, body);
  }

  /** POST /orders/:id/deliver (ORD-42): what is due recorded as cash on delivery. */
  deliver(id: string): Promise<Order> {
    return this.api.post<Order>(`/orders/${encodeURIComponent(id)}/deliver`, {});
  }

  /** POST /orders/:id/hand-over: a counter order given over, delivered and paid in one step. */
  handOver(id: string, serials?: SentSerials[]): Promise<Order> {
    return this.api.post<Order>(
      `/orders/${encodeURIComponent(id)}/hand-over`,
      serials ? { serials } : {},
    );
  }

  /** POST /orders/:id/returns (ORD-10, INV-17): units back, sellable into stock, damaged written off. */
  returns(id: string, items: ReturnedItem[], note: string): Promise<Order> {
    return this.api.post<Order>(`/orders/${encodeURIComponent(id)}/returns`, {
      items,
      ...(note ? { note } : {}),
    });
  }

  /** DELETE /orders/:id (ORD-12): a mistake before it ships or is paid. */
  deleteOrder(id: string): Promise<unknown> {
    return this.api.delete(`/orders/${encodeURIComponent(id)}`);
  }

  /** POST /orders/:id/payments (ORD-15): money received for the order, verified at once. */
  recordPayment(id: string, body: PaymentInput): Promise<Order> {
    return this.api.post<Order>(`/orders/${encodeURIComponent(id)}/payments`, body);
  }

  /** POST /orders/:id/payments/:paymentId/void: a payment recorded by mistake, kept struck through. */
  voidPayment(id: string, paymentId: string, reason: string): Promise<Order> {
    return this.api.post<Order>(
      `/orders/${encodeURIComponent(id)}/payments/${encodeURIComponent(paymentId)}/void`,
      { reason },
    );
  }

  /** POST /orders/:id/payments/:paymentId/refund (PAY-20): money given back, a record only. */
  refundPayment(id: string, paymentId: string, note: string): Promise<Order> {
    return this.api.post<Order>(
      `/orders/${encodeURIComponent(id)}/payments/${encodeURIComponent(paymentId)}/refund`,
      { note },
    );
  }

  /** POST /orders/:id/payment-link (PAY-24): the page to send the customer; a new one replaces the last. */
  paymentLink(id: string, full: boolean): Promise<PaymentLink> {
    return this.api.post<PaymentLink>(
      `/orders/${encodeURIComponent(id)}/payment-link`,
      full ? { full: true } : {},
    );
  }

  /** POST /products/:id/variants/:variantId/stock-additions (INV-06, OB-12): new stock for a short line. */
  addStock(
    productId: string,
    variantId: string,
    quantity: number,
  ): Promise<{ filledOrders?: number }> {
    return this.api.post(
      `/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}/stock-additions`,
      { quantity },
    );
  }

  /** CUS-02: the shop's customer with this phone, found by its digits; null for a new one. */
  async customerByPhone(phone: string): Promise<CustomerSummary | null> {
    const params = new URLSearchParams({ q: phone, page: '1', limit: '5' });
    const page = await this.api.get<{ customers: CustomerSummary[] }>(
      `/customers?${params.toString()}`,
    );
    return page.customers.find((customer) => customer.phone === phone) ?? null;
  }

  /** FRD-01: the phone's latest delivery record, read without asking anyone. */
  latestFraudCheck(phone: string): Promise<FraudCheck | null> {
    return this.api
      .get<{ latest: FraudCheck | null }>(`/fraud-checks?phone=${encodeURIComponent(phone)}`)
      .then((found) => found.latest);
  }

  /** FRD-01: the phone checked now, once per key. */
  runFraudCheck(phone: string, key: string): Promise<FraudCheck> {
    return this.api.request<FraudCheck>('/fraud-checks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify({ phone }),
    });
  }

  syncParcel(id: string): Promise<Order> {
    return this.api.post<Order>(`/orders/${encodeURIComponent(id)}/parcel/sync`, {});
  }

  notifications(before: string | null): Promise<NotificationPage> {
    const params = new URLSearchParams({ limit: '30' });
    if (before !== null) params.set('before', before);
    return this.api.get<NotificationPage>(`/notifications?${params.toString()}`);
  }

  readNotifications(ids: string[] | 'all'): Promise<unknown> {
    return this.api.post(
      '/notifications/read',
      ids === 'all' ? { all: true } : { notificationIds: ids },
    );
  }

  chat(): Promise<ChatView> {
    return this.api.get<ChatView>('/chat');
  }

  sendChat(body: string, photoKeys: string[] = []): Promise<ChatMessage> {
    return this.api.post<ChatMessage>('/chat/messages', { body, photoKeys, page: 'app' });
  }

  /** POST /chat/photos (LC-8): a signed link for one photo; its key goes with the message. */
  chatPhoto(contentType: string, bytes: number): Promise<ChatPhotoUpload> {
    return this.api.post<ChatPhotoUpload>('/chat/photos', { contentType, bytes });
  }

  chatRead(): Promise<unknown> {
    return this.api.post('/chat/read', {});
  }

  /** #477 (MO-4): null from a server without incomplete orders (404), so the tab stays away. */
  async incomplete(): Promise<IncompleteOrder[] | null> {
    try {
      const found = await this.api.get<{ items: IncompleteOrder[] }>('/orders/incomplete');
      return found.items;
    } catch (error) {
      if ((error as { status?: number }).status === 404) return null;
      throw error;
    }
  }

  incompleteOne(id: string): Promise<IncompleteOrder> {
    return this.api.get<IncompleteOrder>(`/orders/incomplete/${encodeURIComponent(id)}`);
  }

  dismissIncomplete(id: string): Promise<unknown> {
    return this.api.delete(`/orders/incomplete/${encodeURIComponent(id)}`);
  }
}
