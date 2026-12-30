import { ApiClientError, type ApiClient } from '@lytronix/api-client';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { AccountApi, NoticeSummary } from '../account/account-api';
import type { BillingApi } from '../billing/billing-api';
import type { PayParams } from '../billing/screens/pay';
import type { CatalogueApi } from '../catalogue/catalogue-api';
import type { SharedItem } from '../catalogue/rules';
import type { CustomersApi } from '../customers/customers-api';
import type { NoticesApi } from '../notices/notices-api';
import type { OffersApi } from '../offers/offers-api';
import type { ShopPayment, PhoneReceipt, CourierPayout } from '../payments/model';
import type { PaymentsApi } from '../payments/payments-api';
import type { Paper } from '../print/paper';
import type { PurchasingApi } from '../purchasing/purchasing-api';
import type { SalesApi } from '../sales/sales-api';
import type { StockApi } from '../stock/stock-api';
import type { MetaApi } from '../meta/meta-api';
import type { StorefrontApi } from '../storefront/storefront-api';
import type { HubApi, ListTab } from './hub-api';
import type { HomeView, MeShop, Viewer } from './model';
import type { ToastLine } from './ui/kit';
import type { FilesExtra } from '../over-quota/rules';
import { hw } from './words';

/** The Orders tab's own targets: a list tab (or the incomplete orders), and the search box opened. */
export type OrdersParams =
  { tab?: ListTab | 'incomplete'; search?: boolean; at?: number } | undefined;

export interface TabParams extends Record<string, object | undefined> {
  home: undefined;
  orders: OrdersParams;
  shop: ShopParams;
  /** PR F: the wallet tab, its top-up sheet opened (Home's টপ-আপ, a short balance). */
  money: { topUp?: boolean; at?: number } | undefined;
  menu: undefined;
}

/** The শপ hub's sections drawn natively (C2): the products (D-01), the offers (D-26) and the stock (D-19). */
export type ShopSection = 'products' | 'offers' | 'stock' | 'purchases';

/** The শপ tab's own targets: a section, or a product just saved with its share sheet opened over the list (D-14). */
export type ShopParams =
  | {
      section?: ShopSection;
      saved?: { id: string; name: string; price: string; thumb: string | null };
      at?: number;
    }
  | undefined;

/** The product form's start (D-06, D-07, SH-15): a saved product to edit, or the camera's shots or shared photos. */
export interface ProductFormParams {
  id?: string;
  photos?: SharedItem[];
  from?: 'camera' | 'share';
  categoryId?: string;
  at?: number;
}

/** New order's start: a shared or pasted message, the paste button lit (SH-12), a screenshot (SH-14), or an incomplete one (G-26). */
export interface NewOrderParams {
  text?: string;
  paste?: boolean;
  shot?: boolean;
  incompleteId?: string;
  at?: number;
}

export interface RootParams extends Record<string, object | undefined> {
  Tabs: NavigatorScreenParams<TabParams> | undefined;
  /** `ship`: C-24's শিপড মার্ক করুন, back from a print, opens the ship sheet. */
  Order: { id: string; call?: boolean; ship?: boolean };
  NewOrder: NewOrderParams | undefined;
  EditOrder: { id: string };
  Bell: undefined;
  Chat: undefined;
  Incomplete: { id: string };
  Web: { path: string };
  // PR F: credits, plans, billing and paying Lytro.
  Plans: { renew?: boolean; at?: number } | undefined;
  Billing: undefined;
  BillingPayment: { id: string };
  Usage: undefined;
  /** OQ-D9 ("বড় ফাইলগুলো"): the biggest files, with the extra the plans screen's card counts against a plan. */
  Files: { extra: FilesExtra | null } | undefined;
  Addons: undefined;
  Invoices: undefined;
  Pay: PayParams;
  /** C-90: a suspended shop's one screen, and its credits. */
  Suspended: undefined;
  Credits: undefined;
  Product: { id: string };
  ProductForm: ProductFormParams;
  Camera: { at?: number; categoryId?: string } | undefined;
  Combo: { id?: string } | undefined;
  StockHistory: { id: string };
  /** C2 (D-23): a new stock count, or the running one carried on. */
  StockCount: { at?: number } | undefined;
  /** C2 (G-39): the past counts and the running one. */
  StockCounts: undefined;
  /** C2: one past count with its lines (the web's stock/checks/$checkId). */
  StockCheck: { id: string };
  /** C2 (D-27): a new offer, or one to change. */
  Offer: { id?: string; at?: number } | undefined;
  /** C2 (D-28): the customers, a search typed already. */
  Customers: { q?: string } | undefined;
  /** C2 (D-29, D-30): one customer. */
  Customer: { id: string };
  /** C2 (D-31): the one search, from Home's header. */
  Search: { q?: string } | undefined;
  // E1: the menu's settings (F-02…F-38, O-25…O-27, S-07).
  /** F-02: the settings, grouped. */
  Settings: undefined;
  /** F-03…F-06: the team and its seats. */
  Team: undefined;
  /** F-05: the roles and their permissions (the web's team/roles), one opened. */
  TeamRoles: { roleId?: string } | undefined;
  /** F-07: the shop's details. */
  ShopDetails: undefined;
  /** SHOP-LINK-CHANGE-DESIGN (SL-02…SL-09, SL-19): the page that changes the shop's link. */
  ShopLink: undefined;
  /** F-08: the couriers. */
  Couriers: undefined;
  /** F-09 and the web's settings/couriers/$courierKey: one courier's connection. */
  Courier: { key: string };
  /** F-10, F-11, F-37, F-38: the payment methods. */
  PaymentMethods: undefined;
  /** F-12…F-14, O-25: SMS, on its settings, log or report. */
  Sms: { tab?: 'settings' | 'log' | 'report' } | undefined;
  /** F-15: which notices come where. */
  NotificationPrefs: undefined;
  /** S-07: this phone's notifications (channels, sound test, the phone's settings). */
  PhoneNotifications: undefined;
  /** F-16: the fake-order check. */
  FraudChecks: undefined;
  /** F-17: tax. */
  Tax: undefined;
  /** F-28: the delivery zones. */
  Delivery: undefined;
  /** F-29: categories, attributes and option sets. */
  Categories: { tab?: 'categories' | 'attributes' | 'option-sets' } | undefined;
  /** F-31: the listener phone. */
  Listener: undefined;
  /** F-32: API keys. */
  ApiKeys: undefined;
  /** F-33: the export. */
  Export: undefined;
  /** F-34: the video tutorials. */
  Tutorials: undefined;
  /** F-35: one tutorial playing, 9:16. */
  TutorialPlay: { id: string };
  /** F-36: the account. */
  Account: undefined;
  /** DL-03 to DL-11 (PLAY-RELEASE-PLAN §1): deleting the account, or a staff sign-in's own login. */
  AccountDelete: undefined;
  /** O-26, O-27: the ways to sign in. */
  SignInWays: undefined;
  // PR D: the shoppers' payments, sales, Lytro's notices and the activity log.
  /** C-28…C-79: the payments, on a tab asked for by a link (`/payments?tab=receipts`). */
  Payments: { tab?: string; at?: number } | undefined;
  /** C-71: one payment, as the list gave it. */
  Payment: { payment: ShopPayment };
  /** C-74: one receipt, and the name of the phone that read it. */
  Receipt: { receipt: PhoneReceipt; phone: string | null };
  /** C-75, C-76: the couriers' payouts, and one. */
  Payouts: undefined;
  Payout: { payout: CourierPayout };
  /** E-01…E-03: Sales, and one product month by month. */
  Sales: undefined;
  ProductSales: { id: string; name?: string };
  /** E-14…E-16: Lytro's notices, one notice, and the activity log. */
  Notices: undefined;
  Notice: { id: string };
  Activity: undefined;
  /** E-17…E-22: a purchase (new, a draft, or placed), the suppliers, the stock's value and the expiring batches. */
  Purchase: { id?: string; at?: number } | undefined;
  Suppliers: undefined;
  StockValue: undefined;
  Expiring: undefined;
  // Label printing (SA-12, SA-21).
  /** C-23, C-24, C-57: the labels of one order or of those picked in the list (C-53). */
  Print: { ids: string[] };
  /** C-54: finding a printer. */
  PrinterFind: undefined;
  /** C-55: its paper (`paper`: what to start from). */
  PrinterPaper: { address: string; name: string; paper?: Paper };
  /** C-56: the test print. */
  PrinterTest: { address: string; name: string; paper: Paper };
  // E2: the storefront (F-22…F-27, F-30, G-37) and Facebook ও Meta (F-18…F-21).
  Storefront: undefined;
  StorefrontDesign: undefined;
  StorefrontThemes: undefined;
  StorefrontDomain: undefined;
  StorefrontProductOrder: undefined;
  Brand: undefined;
  Meta: undefined;
}

/** What every native screen of a shop shares: the API, who is looking, Home's figures and the toast. */
export interface Hub {
  api: HubApi;
  /** PR F's calls: Lytro's own money. */
  billing: BillingApi;
  /** C-84, C-88…C-91: the notices' bands and prompts, the help line, the checklist's shared link. */
  account: AccountApi;
  /** GET /notices/summary, read again every minute as the web does; null until read (or for staff without it). */
  notices: NoticeSummary | null;
  /** PR C: the catalogue's calls (products, stock, media). */
  catalogue: CatalogueApi;
  /** C2: the stock page's calls (the stock list, additions, counts, cost, write-offs). */
  stock: StockApi;
  /** C2: the offers' calls. */
  offers: OffersApi;
  /** C2: the customers' calls and the one search. */
  people: CustomersApi;
  /** PR D: the shoppers' payments, receipts and payouts. */
  payments: PaymentsApi;
  /** PR D: Sales. */
  sales: SalesApi;
  /** PR D: Lytro's notices and the activity log. */
  board: NoticesApi;
  /** PR D: purchases, suppliers, the stock's value and the expiring batches. */
  purchasing: PurchasingApi;
  /** E2: the storefront, its design, domain and brand. */
  storefront: StorefrontApi;
  /** E2: Facebook ও Meta: the pixel, the Conversions API token, the feed and the connection. */
  meta: MetaApi;
  slug: string;
  me: MeShop | null;
  /** `/me` read again (a plan bought or renewed moves its end), answered once it is in. */
  reloadMe: () => Promise<MeShop | null>;
  viewer: Viewer;
  home: HomeView | null;
  reloadHome: () => void;
  toast: (text: string, action?: ToastLine['action']) => void;
  /** E1: the session's own client, for a module's API class (`new TeamApi(hub.client)`). */
  client: ApiClient;
  /** E1: signs out on the server and on this phone, and goes to the sign-in (F-01, F-36). */
  signOut: () => void;
  /** E2: the shop picker (C-08) over the shop, for the menu's বদলান. */
  pickShop: () => void;
  /**
   * The owner's fixes (item 3): when Lytro's chat last changed for this phone -- an answer pushed, or the thread read --
   * so the chat's dot on Home is read again.
   */
  chatAt: number;
  /** The chat screen read the thread: Home's dot reads it again. */
  chatSeen: () => void;
  /**
   * The live orders (the owner, 2026-12-13): when an order was last placed or changed as the live connection told it (or
   * the connection came back), so Home's stack and the orders read again; 0 until then.
   */
  liveAt: number;
  /** C-11e: when a new order last arrived while the app is open (live or by its push), for Home's glow; 0 until then. */
  arrivedAt: number;
  /** When the bell last had something new, so its count reads again; 0 until then. */
  bellAt: number;
}

export const HubContext = createContext<Hub | null>(null);

export function useHub(): Hub {
  const hub = useContext(HubContext);
  if (hub === null) throw new Error('useHub outside a shop');
  return hub;
}

/** A read's state: its answer, its error, and a way to read again. Keeps the last answer while a new read runs. */
export interface Load<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
}

export function useLoad<T>(load: () => Promise<T>, deps: readonly unknown[]): Load<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [round, setRound] = useState(0);
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => {
    let live = true;
    setLoading(true);
    latest
      .current()
      .then((answer) => {
        if (!live) return;
        setData(answer);
        setError(null);
      })
      .catch((failure: unknown) => {
        if (live) setError(failure);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [...deps, round]);
  const reload = useCallback(() => {
    setRound((n) => n + 1);
  }, []);
  return { data, error, loading, reload };
}

/** A failure as the app tells it (C-98…C-100): no internet, the server's own sentence, and its error ID. */
export interface Failure {
  offline: boolean;
  text: string;
  code: string | null;
  requestId: string | null;
  /** The server's details (a courier's own words, why a cancel wasn't answered); empty offline. */
  details: Record<string, unknown>;
}

export function failureOf(error: unknown): Failure {
  if (error instanceof ApiClientError) {
    const text = error.message.trim() !== '' ? error.message : hw('somethingWrong');
    return {
      offline: false,
      text,
      code: error.code,
      requestId: error.requestId,
      details: error.details,
    };
  }
  return { offline: true, text: hw('offlineTap'), code: null, requestId: null, details: {} };
}
