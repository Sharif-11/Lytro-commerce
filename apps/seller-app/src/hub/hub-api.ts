import type { ApiClient } from '@lytronix/api-client';
import type {
  AddressRead,
  CallOutcome,
  CancelReason,
  ChatMessage,
  ChatView,
  CourierConnection,
  CustomerSummary,
  FraudCheck,
  CourierKey,
  HomeView,
  IncompleteOrder,
  Locations,
  MeShop,
  NotificationPage,
  Order,
  OrderPage,
  OrderQuote,
  OrderSource,
  PickerPage,
  PickerProduct,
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

/** C-13's filter: a span of days, where the order came from, and the orders still waiting for stock. */
export interface ListFilter {
  q: string;
  span: 'today' | 'week' | 'month' | null;
  source: OrderSource | null;
  short: boolean;
}

export const NO_FILTER: ListFilter = { q: '', span: null, source: null, short: false };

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
  if (filter.span !== null) {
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
  if (filter.short) params.set('short', 'yes');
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
  variantId: string;
  quantity: number;
  /** An existing line keeps its price and discount as they were set. */
  unitPrice?: number;
  itemDiscount?: number;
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
}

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

  create(body: OrderInput): Promise<Order> {
    return this.api.post<Order>('/orders', body);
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
  book(id: string, courierKey: CourierKey, key: string): Promise<Order> {
    return this.api.request<Order>(`/orders/${encodeURIComponent(id)}/book`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify({ courierKey }),
    });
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

  sendChat(body: string): Promise<ChatMessage> {
    return this.api.post<ChatMessage>('/chat/messages', { body, photoKeys: [], page: 'app' });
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
