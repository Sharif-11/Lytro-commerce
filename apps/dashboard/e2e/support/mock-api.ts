import { basename, resolve } from 'node:path';
import type { Page, Route } from '@playwright/test';
import type { ChatView, HelpLineView, ListenerAppRead, TutorialsView } from '@lytronix/validators';
import {
  billingPrices,
  ONE_MONTH,
  paygPlan,
  PLAN_NAME,
  plans,
  priceOf,
  prices,
  STARTER,
  termOf,
  terms,
} from './catalogue';
import {
  addonOffers,
  CATALOGUE,
  renewingAddons,
  shopAddonsAnswer,
  usageAnswer,
  type AddonsFixture,
  type UsageFixture,
} from './usage';
import { accountWrite, OAUTH_PAGE, ownIdentities, type IdentityFixture } from './account';
import { drawnKeys, keysWrite, type KeyFixture } from './api-keys';
import { drawnMeta, metaAnswer, metaWrite, type MetaFixture } from './meta';
import {
  drawnImport,
  facebookImportAnswer,
  facebookImportWrite,
  type FacebookImportFixture,
} from './facebook-import';
import { activityAnswer, drawnActivity, earlierActivity, type ActivityFixture } from './activity';
import {
  drawnSettings,
  settingsAnswer,
  settingsWrite,
  UPLOAD_PATH,
  type SettingsFixture,
} from './settings';
import { categoryList, categoryWrite } from './categories';
import { DRAWN_HELP_LINE, faultFor, type Fault } from './p88-help-mock';
import { brandAnswer, brandWrite, drawnBrand, liveBrand, type BrandFixture } from './brand';
import { domainAnswer, domainWrite, noDomain, ownDomainOf, type DomainFixture } from './domain';
import {
  BUILDER_PHOTOS,
  cardsAnswer,
  cardsWrite,
  designAnswer,
  designWrite,
  drawnCards,
  drawnDesign,
  type CardsFixture,
  type DesignFixture,
} from './storefront-design';
import {
  drawnProducts,
  MEDIA_UPLOAD_PREFIX,
  mediaDetail,
  productDetail,
  productList,
  productRemove,
  productWrite,
  storageAnswer,
  type ProductsFixture,
} from './products';
import { deliveryAnswer, drawnDelivery, type DeliveryFixture } from './delivery';
import { salesAnswer, type SalesFixture } from './sales';
import { taxAnswer } from './tax';
import { drawnMethods, methodsAnswer, type PaymentMethodsFixture } from './payment-methods';
import {
  DRAWN_LISTENER_APP,
  drawnShopPayments,
  shopPaymentsAnswer,
  type ShopPaymentsFixture,
} from './shop-payments';
import { figuresAnswer, shopBatchesAnswer, stockPageAnswer, stockRead, stockWrite } from './stock';
import { customerIdOf, customersAnswer, drawnCustomers, type CustomersFixture } from './customers';
import { homeOrders, meghOrders, orderDetail, ordersAnswer, type OrdersFixture } from './orders';
import { overQuotaAnswer, withinQuota, type OverQuotaFixture } from './over-quota';
import { incompleteAnswer, type IncompleteFixture } from './incomplete-orders';
import { couriersAnswer, type CouriersFixture } from './couriers';
import {
  ownedReads,
  payPerUseOf,
  phase7Answer,
  phase7Writes,
  readsOffer,
  type Phase7Fixture,
  type Phase7Writes,
} from './phase7';
import { purchasingAnswer } from './purchases';
import { checksAnswer } from './stock-checks';
import { drawnOffers, offersAnswer, offersWrite, type OffersFixture } from './offers';
import { CHAT_UPLOAD_PATH, chatAnswer, drawnChat } from './chat';
import { noTutorials, serveTutorialFiles, tutorialsAnswer } from './tutorials';
import { variantRead } from './variants';
import { PRESETS } from './presets';
import { drawnTeam, teamAnswer, teamFull, teamWrite, type TeamFixture } from './team';
import { stubTurnstile } from './turnstile-stub';
import { drawnShopLink, shopLinkAnswer, shopLinkWithName, type ShopLinkFixture } from './shop-link';
import { screenshotAnswer } from './p88-money-mock';
import {
  drawnLedger,
  drawnPayments,
  invoiceOf,
  payment as listedPayment,
  type PaymentFixture,
} from './payments';

// The dashboard against a mocked API: each /api/v1 call answered from these fixtures, in the server's own envelope
// ({ success, statusCode, message, data }), so a screen's every state can be shown without a server. The figures
// are the prototype's own shop (docs/brand/lytro-dashboard.html), so a screen can be set beside its drawing.

export type Language = 'bn' | 'en';

export const SLUG = 'megh';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The Money hub's side of the shop (Slice 11.5b), where a test needs it to differ from the working shop's. */
export interface MoneyState {
  /** The plan the shop is on, when it has one: Starter unless a test says otherwise. */
  plan?: string;
  /** GET /billing/downgrade: a move down (to a plan) or to pay-as-you-go waiting for the period's end. */
  scheduled?: { kind: 'downgrade' | 'pay_as_you_go_switch'; targetPlanId: string | null } | null;
  /** LIF-01: the subscription stops at the period's end. */
  cancelled?: boolean;
  /** DWN-12: the last downgrade's checklist. */
  checklist?: unknown;
  /** What a move down would leave over (POST /billing/downgrade/preview). */
  over?: { key: string; used: number; limit: number }[];
  /** The balance, in taka with paisa. */
  balance?: string;
  /** PREPAID-PLAN A2: the part of it a plan gave, which can't pay for a plan. */
  prepaid?: string;
  /** WAL-21: what's on hold of it for open checkouts. */
  held?: string;
  /** The unused-time credit an upgrade carries (UPG-03). */
  credit?: number;
  /** BIL-09: the server works out this amount instead of the one shown, and says so once. */
  amountChangedTo?: string | null;
  /** GET /billing/invoices/:id by id; the paid renewal's invoice for any other. */
  invoices?: Record<string, unknown>;
  /** BIL-19: the shop's payments to Lytro, newest first; the prototype's list when left out. */
  payments?: PaymentFixture[];
  /** GET /home's rejected or lapsed payment, for Home's row and the Billing chip's count. */
  needing?: { id: string; kind: string; amount: string; state: string; trusted?: boolean } | null;
  /** BAL-14: the statement's entries, newest first; the prototype's when left out. */
  ledger?: unknown[];
  /** LIF-16: the owner's export requests, newest first. */
  exports?: unknown[];
  /** Whether the owner has an email the server writes to. */
  hasEmail?: boolean;
  /** LIF-24. */
  suspended?: boolean;
  /** PYG-09: an archived shop that was on pay-as-you-go, closed by its owner, with no plan or period. */
  closed?: boolean;
  /** LIF-12: an archived or locked shop's deletion date, in days from now. */
  deletesInDays?: number | null;
  /** GET /usage, GET /addons and GET /addons/mine where they differ from the drawn shop's (Slice 11.5c). */
  usage?: UsageFixture & AddonsFixture;
  /** OVER-QUOTA-ORDERS-DESIGN: the catalogue carries Basic (৳149, 10 products, 5 orders a month, 1 seat, 50 MB). */
  basic?: boolean;
  /** The plan's term, a month unless a test says otherwise (`oq-renew-3m`). */
  term?: string;
  /** OQ-D2, RF-2: what each plan's option leaves the shop past it (GET /billing/prices' `overLimit`), by plan id. */
  overLimit?: Record<string, unknown>;
}

/** PAYG-FAIR-USE-PLAN: fair use on, the storefront paused or not, and the API page's figures. */
export interface FairUseFixture {
  paused?: boolean;
  charges?: unknown;
}

export interface ShopState {
  /**
   * False for a second tab of the same browser: it answers the API but leaves no token of its own, so the page must find
   * the one the first tab's sign-in left (SEC-14, shared since 2026-11-23).
   */
  ownToken?: boolean;
  /** Slice 4.8d: what Sales reads. */
  sales?: SalesFixture;
  language?: Language;
  /** The tenant's lifecycle state and how far its period end is, in days (negative: in the past). */
  state?: 'trial' | 'pay_as_you_go' | 'active' | 'grace' | 'read_only' | 'locked' | 'archived';
  periodEndDays?: number;
  isOwner?: boolean;
  permissions?: string[];
  /** How the person signed in (TEN-31) and their roles' names; a staff member is Kamal, the owner Rumana. */
  signIn?: 'own' | 'staff';
  roles?: string[];
  /** GET /activity's entries where they differ from the prototype's six, and the older page's. */
  activity?: { entries: ActivityFixture[]; earlier: ActivityFixture[] } | null;
  /** Team's people, roles and seats where they differ from the prototype's; the writes change it. */
  team?: TeamFixture | null;
  /** The shop's own settings where they differ from the prototype's; Shop details' writes change them. */
  settings?: SettingsFixture | null;
  /** The brand identity where it differs from the prototype's, switched on and allowed; the editor's writes change it. */
  brand?: BrandFixture | null;
  /**
   * Slice 11.12b: /me carries the brand identity as the server does while it shows, so the dashboard wears it. Off by
   * default: every other screen keeps Lytro's look, though the drawn identity is on.
   */
  brandShows?: boolean;
  /** LIVE-CHAT-PLAN (PR 1): the shop's chat with Lytro; off unless a test gives one (the shops' plans leave it out). */
  chat?: ChatView | null;
  /** §7.49: the tutorial videos; every part without a file unless a test gives them, so no screen draws a row. */
  tutorials?: TutorialsView | null;
  /** Slice 13: the shop's own domain where it differs from none on a plan that includes one; the page's writes change it. */
  domain?: DomainFixture | null;
  /** STOREFRONT-BUILDER-PLAN: the storefront design where it differs from the builder sketch's; the editor's writes change it. */
  design?: DesignFixture | null;
  /** DC-6 to DC-8: the shop's cards where they differ from the sketch's Product list; its writes change them. */
  cards?: CardsFixture | null;
  /** OFFERS-PLAN: the shop's offers where they differ from the sketch's; the screens' writes change them. */
  offers?: OffersFixture | null;
  /** The shop's API keys where they differ from the prototype's three; the page's writes change them. */
  keys?: KeyFixture[] | null;
  /** Facebook and Meta where it differs from the prototype's connected shop; the page's writes change it. */
  meta?: MetaFixture | null;
  /** FACEBOOK-CONNECT-PLAN FC-20 to FC-67: the page import; left out, the shop has none (the card reads as never imported). */
  facebookImport?: FacebookImportFixture | null;
  /** The shop's products and product limit where they differ from the prototype's (Slice 11.7a). */
  products?: ProductsFixture | null;
  /** Slice 11.11: the shop's zones and its extra charge per kg where they differ from the prototype's. */
  delivery?: DeliveryFixture | null;
  /** The person's ways to sign in where they differ from a phone (and an email with `money.hasEmail`). */
  identities?: IdentityFixture[] | null;
  /** Slice 5.8: the shop's payment methods where they differ from the prototype's; the page's writes change them. */
  paymentMethods?: PaymentMethodsFixture | null;
  /** Slice 5.8, parts 3 and 4: the shop's incoming payments and listener phones. */
  shopPayments?: ShopPaymentsFixture | null;
  /** GET /home's count of what waits to be verified, where a test wants the queue's row. */
  paymentsToVerify?: number;
  /** GET /home's checklist with no wallet on, as a new shop has. */
  walletOff?: boolean;
  /**
   * TENANT-DASHBOARD-DESIGN §7.35: an owner who signed up with Google, Facebook or email and gave no phone yet. A verified
   * phone (POST /me/identities/verify) gives them one, as the server does.
   */
  noOwnerPhone?: boolean;
  /** GET /home's stock part; null when the person may not see stock. */
  stock?: { low: number; out: number } | null;
  /** Slice 4.8a: the shop's orders; the day Part 29 draws unless a test gives its own. */
  orders?: OrdersFixture | null;
  /** Slice 4.8b: the shop's customers; the six Part 30 draws unless a test gives its own. */
  customers?: CustomersFixture | null;
  /** Phase 6: the shop's couriers; none connected unless a test gives its own (drawnCouriers is Part 36's). */
  couriers?: CouriersFixture | null;
  /** GET /home's other parts where they differ from the working shop's. */
  home?: Record<string, unknown>;
  money?: MoneyState;
  /** Phase 7 (Part 37): notices, the bell, SMS, fake order checks, reading a message and the reads pack. */
  phase7?: Phase7Fixture;
  /** Slice 8.8: Lytro's help line (GET /help-line); the drawn one, both numbers, 9 am to 10 pm, unless a test says. */
  helpLine?: HelpLineView;
  /** §7.44: the listener app's release (GET /listener/app); the drawn 1.0.0, 2.8 MB, unless a test says. */
  listenerApp?: ListenerAppRead;
  /** Slice 8.8: requests the server answers with a fault and its error ID, or a refusal (`p88-err-*`). */
  faults?: Fault[];
  /** OPERATOR-CREATED-SHOPS-PLAN CS-4: a Lytro setup session -- who, and when it ends; null for a person's own. */
  setup?: { operator: string | null; endsAt: string } | null;
  /** PAYG-FAIR-USE-PLAN: null with fair use off, as today. */
  fairUse?: FairUseFixture | null;
  /**
   * ONBOARDING-FLOW-DESIGN §7.2: the shop still shows its seller the sample products (a new shop, until removed); off by
   * default, as for every shop made before them. DELETE /samples turns it off.
   */
  sampleProducts?: boolean;
  /**
   * ONBOARDING-FLOW-DESIGN §7.7: Chrome's trade of a hand-off link; it trades unless a test says the link is spent.
   * `unavailable`: asking for one fails (a limit, or no network).
   */
  handOff?: 'trades' | 'refused' | 'unavailable';
  /** ONBOARDING-FLOW-DESIGN §7.11: the tour's step marks are taken, or fail -- the tour must go on all the same. */
  tourSteps?: 'take' | 'fail';
  /** MORE-ORDERS-PLAN MO-4: the incomplete orders; none unless a test gives them (drawnIncomplete is the sketch's). */
  incomplete?: IncompleteFixture | null;
  /**
   * OVER-QUOTA-ORDERS-DESIGN: the month's orders and the limits' sheets; left out, a shop well within its month (nothing
   * locked, no sheet) with the shop's credits.
   */
  overQuota?: OverQuotaFixture | null;
  /**
   * SHOP-LINK-CHANGE-DESIGN: the shop's link, its old links still working and the wait; left out, the working shop's
   * `megh` with no change made. /me names the shop by it, so a test may open the dashboard by an old link.
   */
  shopLink?: ShopLinkFixture | null;
}

export function envelope(data: unknown, statusCode = 200): string {
  return JSON.stringify({ success: true, statusCode, message: 'OK', data });
}

/** A refusal in the server's error envelope (API-CONTRACT §2.6), with its message already worded. */
export function refusal(
  code: string,
  message: string,
  details: Record<string, unknown> = {},
): string {
  return JSON.stringify({ success: false, statusCode: 0, message, errors: { code, details } });
}

function shopName(language: Language): string {
  return language === 'bn' ? 'মেঘ ফ্যাশন' : 'Megh Fashion';
}

// A paid plan's states, whose term and lapse stages /me names (TRM-12, LIF-26).
const PAID = ['active', 'grace', 'read_only', 'locked', 'archived'];
const STEPS_AHEAD = ['active', 'grace', 'read_only'];

export function me(state: Required<ShopState>): unknown {
  const closed = state.money.closed ?? false;
  const paid = PAID.includes(state.state) && !closed;
  const deletes = state.money.deletesInDays;
  return {
    subscriber: { id: 'sub-1' },
    isOwner: state.isOwner,
    permissions: state.permissions,
    signIn: state.signIn,
    roles: state.roles,
    phone: state.signIn === 'staff' ? '+8801611222333' : null,
    name: state.isOwner
      ? state.language === 'bn'
        ? 'রুমানা'
        : 'Rumana'
      : state.language === 'bn'
        ? 'কামাল'
        : 'Kamal',
    tenant: {
      id: 'tenant-1',
      slug: state.shopLink?.slug ?? SLUG,
      shopName: state.settings?.shopName ?? shopName(state.language),
      state: state.state,
      suspended: state.money.suspended ?? false,
      planName:
        state.state === 'pay_as_you_go' || closed
          ? 'Pay-as-you-go'
          : (PLAN_NAME[state.money.plan ?? STARTER] ?? 'Starter'),
      periodEnd:
        state.state === 'pay_as_you_go' || closed
          ? null
          : new Date(Date.now() + state.periodEndDays * DAY_MS).toISOString(),
      autoRenewEnabled: false,
      logo: state.settings?.logo ?? null,
      icon: (state.design ??= drawnDesign()).icon,
      brand: state.brandShows ? liveBrand((state.brand ??= drawnBrand())) : null,
      ownDomain: ownDomainOf((state.domain ??= noDomain())),
      sampleProducts: state.sampleProducts,
      billingTerm: paid ? termOf(state.money.term ?? ONE_MONTH) : null,
      lapseStages: STEPS_AHEAD.includes(state.state)
        ? { grace: 3, readOnly: 4, locked: 8, archived: 45 }
        : null,
      deletesAt:
        deletes === undefined || deletes === null
          ? null
          : new Date(Date.now() + deletes * DAY_MS).toISOString(),
      fairUse:
        state.fairUse === null
          ? undefined
          : {
              on: true,
              paused: state.fairUse.paused ?? false,
              activationTopUp: 10,
              unlockPhone: '7.0000',
              unlockConfirm: '3.0000',
              bookingFee: '10.0000',
            },
    },
    shops: [
      {
        slug: state.shopLink?.slug ?? SLUG,
        shopName: shopName(state.language),
        role: state.isOwner ? 'owner' : 'staff',
      },
    ],
    hasDeletedShop: false,
    needsPhone: false,
    // I18N-01, NTF-06 (Slice 7.7): the person's language as kept, and whether the owner's email bounces.
    language: state.phase7.language ?? null,
    emailBounced: state.isOwner && (state.phase7.bounced ?? false),
    setup: state.setup,
  };
}

const DHAKA_CITY = { en: 'Dhaka city', bn: 'ঢাকা সিটি' };

/** SUP-01's first group, all done: the working shop's checklist folds into the side column. */
const READY = {
  deliveryCharges: { area: DHAKA_CITY, inside: '70.00', outside: '130.00' },
  firstProduct: true,
  logo: true,
  linkShared: true,
  wallet: true,
  smsEvents: false,
  listenerPhone: false,
  apiKey: false,
  // Batch 4: the drawn shops have their WhatsApp; a test that wants the one-tap step says so.
  whatsapp: true,
  whatsappOffer: null,
  // §7.35: the drawn owners have a phone; a test of an owner who signed up with none says so (`noOwnerPhone`).
  ownerPhone: true,
};

function home(state: Required<ShopState>): unknown {
  return {
    products: { total: 6, active: 5 },
    stock: state.stock ? { ...state.stock, expiringBatches: 0 } : null,
    balance: { amount: '412.50', low: false, freeSms: { used: 6, limit: 10 } },
    topUpsBeingChecked: { count: 1, amount: '500.00' },
    paymentsBeingChecked: null,
    paymentsToVerify: state.paymentsToVerify,
    paymentNeedingYou: state.money.needing ?? null,
    staffWithoutPassword: 0,
    fastSpendAlertedAt: null,
    // The checklist is the owner's alone (SUP-01).
    checklist: state.isOwner
      ? { ...READY, wallet: !state.walletOff, ownerPhone: !state.noOwnerPhone }
      : null,
    // Slice 4.8b: the orders' jobs, for someone who may read orders.
    orders:
      state.isOwner || state.permissions.includes('orders:read')
        ? homeOrders((state.orders ??= meghOrders()))
        : null,
    // §7.49a: the set-up card's videos, none unless a test gives them.
    tutorialsHead: null,
    ...state.home,
  };
}

/** The prototype's "new shop, day one": a trial with 27 days left, nothing made or sold yet, two items ticked. */
export const DAY_ONE: ShopState = {
  state: 'trial',
  periodEndDays: 27,
  stock: { low: 0, out: 0 },
  home: {
    products: { total: 0, active: 0 },
    balance: { amount: '0.00', low: false, freeSms: { used: 0, limit: 10 } },
    topUpsBeingChecked: { count: 0, amount: '0.00' },
    checklist: { ...READY, firstProduct: false, logo: false, linkShared: false, wallet: false },
    // Nothing ordered yet, so no order jobs and no Today tiles (Slice 4.8b).
    orders: { toConfirm: 0, callsDue: 0, toShip: 0, today: 0, yesterday: 0, monthSales: '0.00' },
  },
};

/** RAT-01's pay-as-you-go fees and the other rates, as the platform sets them by default. */
// The rates as the server seeds them now (Part 37's `p37-balance`): a check free for now, a read ৳0.10, a part 67 characters.
const RATES = [
  ['sms_per_unit', '0.5500'],
  ['sms_unit_size_chars', '67'],
  ['ai_extraction', '0.1000'],
  ['fraud_check', '0.0000'],
  ['ai_reply', '0.4000'],
  ['payg_order_fee_min', '20.0000'],
  ['payg_order_fee_pct', '1.5000'],
  ['payg_product_fee', '10.0000'],
  ['listener_verification_pct', '0.1000'],
  ['gateway_verification_pct', '1.0000'],
  // OVER-QUOTA-ORDERS-DESIGN: an unlock past the month's orders, a product, an MB and a staff seat past the plan.
  ['quota_unlock', '10.0000'],
  ['over_limit_product', '2.5000'],
  ['storage_per_mb', '0.5000'],
  ['over_limit_seat', '49.0000'],
].map(([key, value]) => ({ key, value, effectiveFrom: '2026-10-01T00:00:00.000Z' }));

function wallets(language: Language): unknown {
  return [
    {
      id: 'w-1',
      provider: 'bKash',
      number: '01700000000',
      label: language === 'bn' ? 'মার্চেন্ট' : 'Merchant',
    },
    { id: 'w-2', provider: 'Nagad', number: '01800000000', label: null },
  ];
}

// What the first build's screens read: Menu's live lines.
const FIRST_BUILD_READS: Record<string, unknown> = {
  '/balance/essential-sms': { monthlyUsed: 6, totalUsed: 6, monthlyLimit: 10, totalLimit: null },
  '/billing/invoices': [],
};

/** The shop's state with every field filled in: the prototype's working shop unless a test says otherwise. */
export function shopState(given: ShopState = {}): Required<ShopState> {
  return {
    ownToken: true,
    language: 'bn',
    state: 'active',
    periodEndDays: 20,
    isOwner: true,
    permissions: [],
    signIn: 'own',
    roles: [],
    activity: null,
    team: null,
    settings: null,
    brand: null,
    brandShows: false,
    domain: null,
    design: null,
    chat: null,
    tutorials: null,
    cards: null,
    offers: null,
    keys: null,
    meta: null,
    facebookImport: null,
    identities: null,
    paymentMethods: null,
    shopPayments: null,
    paymentsToVerify: 0,
    walletOff: false,
    noOwnerPhone: false,
    products: null,
    delivery: null,
    orders: null,
    customers: null,
    couriers: null,
    stock: { low: 1, out: 1 },
    home: {},
    helpLine: DRAWN_HELP_LINE,
    listenerApp: DRAWN_LISTENER_APP,
    faults: [],
    setup: null,
    fairUse: null,
    sampleProducts: false,
    handOff: 'trades',
    tourSteps: 'take',
    incomplete: null,
    overQuota: null,
    shopLink: null,
    ...given,
    money: { ...given.money },
    sales: { ...given.sales },
    phase7: { ...given.phase7 },
  };
}

/** The plan a shop's own state has: none on a trial or pay-as-you-go. */
function ownPlan(state: Required<ShopState>): string | null {
  if (state.money.closed) return null;
  return state.state === 'trial' || state.state === 'pay_as_you_go'
    ? null
    : (state.money.plan ?? STARTER);
}

function payment(
  kind: string,
  planId: string | null,
  termId: string | null,
  amount: string,
): unknown {
  return {
    id: 'payment-1',
    tenantId: 'tenant-1',
    kind,
    planId,
    billingTermId: termId,
    amount,
    creditAmount: '0.00',
    quotedAt: new Date().toISOString(),
    status: 'pending',
    senderNumber: null,
    transactionId: null,
    verifiedBy: null,
    verifiedAt: null,
    submittedAt: null,
    note: null,
    cancelReason: null,
    createdAt: new Date().toISOString(),
  };
}

/** What a signed-in shop's GET answers: the fixtures, else an empty success. */
export function shopAnswer(path: string, url: URL, state: Required<ShopState>): unknown {
  const money = state.money;
  if (path === '/me') return me(state);
  // CS-3: leaving setup mode.
  if (path === '/setup/leave') return { ok: true };
  if (path === '/home') return home(state);
  if (path === '/sales' || path === '/sales/best-sellers') {
    return salesAnswer(
      path,
      url,
      state.sales,
      state.isOwner || state.permissions.includes('inventory:manage'),
      state.language,
    );
  }
  if (path === '/products') {
    return productList((state.products ??= drawnProducts()), url, state.language);
  }
  if (path === '/categories')
    return categoryList((state.products ??= drawnProducts()), state.language);
  // Slice 11.9: the Stock page, its figures and the batches expiring.
  if (path === '/inventory/stock') {
    return stockPageAnswer((state.products ??= drawnProducts()), url, state.language);
  }
  if (path === '/inventory/figures') {
    return figuresAnswer((state.products ??= drawnProducts()), state.language);
  }
  if (path === '/batches') {
    return shopBatchesAnswer(
      (state.products ??= drawnProducts()),
      url,
      state.language,
      state.isOwner || state.permissions.includes('inventory:manage'),
    );
  }
  if (path === '/presets') {
    return PRESETS.map(([key, labelBn, labelEn]) => ({ key, labelBn, labelEn, defaults: {} }));
  }
  if (path === '/plans') return plans(money.basic);
  if (path === '/plans/pay-as-you-go') return paygPlan();
  if (path === '/billing-terms') return terms();
  const priced = /^\/plans\/([^/]+)\/prices$/.exec(path);
  if (priced) return prices(priced[1] ?? '');
  if (path === '/billing/prices') {
    // UPG-14: the plan's renewal carries the add-ons set to renew with it.
    return (
      billingPrices(
        url.searchParams.get('billingTermId') ?? ONE_MONTH,
        ownPlan(state),
        state.state === 'active',
        money.credit ?? 299,
        money.basic,
        money.overLimit,
      ) as { move: string }[]
    ).map((option) =>
      option.move === 'renewal' ? { ...option, addons: renewingAddons(money.usage) } : option,
    );
  }
  if (path === '/billing/downgrade') {
    const change = money.scheduled;
    return change
      ? {
          id: 'change-1',
          tenantId: 'tenant-1',
          kind: change.kind,
          targetPlanId: change.targetPlanId,
          effectiveAt: new Date(Date.now() + state.periodEndDays * DAY_MS).toISOString(),
          createdAt: new Date().toISOString(),
        }
      : null;
  }
  if (path === '/billing/cancellation') {
    return { cancelledAt: money.cancelled ? new Date().toISOString() : null };
  }
  if (path === '/billing/downgrade/checklist') return { checklist: money.checklist ?? null };
  if (path === '/balance') {
    return {
      amount: money.balance ?? '412.50',
      prepaid: money.prepaid ?? '0.00',
      held: money.held ?? '0.00',
      frozen: false,
      topUpMin: 100,
      topUpMax: 50000,
      feesThisMonth: '612.00',
    };
  }
  if (path === '/balance/current-rates') return RATES;
  if (path === '/platform-wallets') return wallets(state.language);
  if (path === '/exports') return money.exports ?? [];
  if (path === '/billing/payments') {
    const wanted = url.searchParams.get('state');
    const all = (money.payments ??= drawnPayments());
    const payments = wanted ? all.filter((each) => each.state === wanted) : all;
    return { payments, page: 1, limit: 20, total: payments.length, pages: 1 };
  }
  const invoice = /^\/billing\/invoices\/([^/]+)$/.exec(path);
  if (invoice) return money.invoices?.[invoice[1] ?? ''] ?? invoiceOf(invoice[1] ?? '');
  if (path === '/balance/ledger') {
    const types = url.searchParams.get('type')?.split(',') ?? [];
    const entries = (money.ledger ?? drawnLedger()) as { type: string }[];
    return {
      entries: types.length ? entries.filter((each) => types.includes(each.type)) : entries,
      nextCursor: null,
    };
  }
  const trial = state.state === 'trial';
  if (path === '/usage') {
    return {
      ...(usageAnswer({ trial, ...money.usage }) as object),
      payPerUse: payPerUseOf(state.phase7.reads),
    };
  }
  if (path === '/addons') {
    const offers = addonOffers({
      trial,
      grace: state.state === 'grace',
      payg: state.state === 'pay_as_you_go',
      ...money.usage,
    }) as unknown[];
    // PLN-20 (Part 37's `p37-addons`): the reads pack, before Features.
    return state.phase7.readsOffered
      ? [...offers, readsOffer({ trial, payg: state.state === 'pay_as_you_go' })]
      : offers;
  }
  if (path === '/addons/mine') {
    const mine = shopAddonsAnswer(money.usage) as { addons: unknown[] };
    return { ...mine, addons: [...mine.addons, ...ownedReads(state.phase7.reads)] };
  }
  const team = teamAnswer(path, state.team ?? drawnTeam(state.language));
  if (team !== undefined) return team;
  const own = settingsAnswer(path, state.settings ?? drawnSettings(state.language));
  if (own !== undefined) return own;
  const branded = brandAnswer(path, (state.brand ??= drawnBrand()));
  if (branded !== undefined) return branded;
  const domain = domainAnswer(path, (state.domain ??= noDomain()));
  if (domain !== undefined) return domain;
  const design = designAnswer(path, (state.design ??= drawnDesign()));
  if (design !== undefined) return design;
  const cards = cardsAnswer(path, (state.cards ??= drawnCards()));
  if (cards !== undefined) return cards;
  if (path === '/api-keys') return state.keys ?? drawnKeys();
  if (path === '/api-keys/charges') return state.fairUse?.charges ?? { applies: false };
  const meta = metaAnswer(path, state.meta ?? drawnMeta());
  if (meta !== undefined) return meta;
  const imported = facebookImportAnswer(path, state.facebookImport ?? drawnImport(null));
  if (imported !== undefined) return imported;
  if (path === '/activity') {
    const activity = state.activity ?? {
      entries: drawnActivity(state.language),
      earlier: earlierActivity(state.language),
    };
    return activityAnswer(url, activity.entries, activity.earlier);
  }
  if (path === '/me/identities') {
    return { identities: state.identities ?? ownIdentities(money.hasEmail ?? false) };
  }
  if (path === '/auth/providers') return { providers: ['google', 'facebook'] };
  if (path === '/help-line') return state.helpLine;
  if (path === '/listener/app') return state.listenerApp;
  return FIRST_BUILD_READS[path] ?? {};
}

/** Every call the mock answered, for a test to check what was sent. */
export interface ApiLog {
  /** Each call, with its query string (`?active=true`, or '' for none). */
  calls: { method: string; path: string; query: string; body: unknown }[];
  sent: (method: string, path: string) => unknown;
  /** Part 37's writes: what was acknowledged, switched, saved, checked and read. */
  phase7: Phase7Writes;
}

/** Sets the browser's language on the first load only, so a switch the test makes survives a reload (I18N-02), and
    answers Cloudflare's Turnstile script with the stub (turnstile-stub.ts). */
export async function startIn(page: Page, language: Language): Promise<void> {
  await stubTurnstile(page);
  await page.addInitScript((each: string) => {
    if (localStorage.getItem('lytro.language') === null)
      localStorage.setItem('lytro.language', each);
  }, language);
}

/**
 * Signs the browser in (the CSRF copy a reload keeps, SEC-14), sets its language, and answers every /api/v1 call
 * as the shop does: the reads from the fixtures, the payment requests as the server makes them (BIL-09).
 */
export async function mockApi(page: Page, given: ShopState = {}): Promise<ApiLog> {
  const state = shopState(given);
  const money = state.money;
  const team = (state.team ??= drawnTeam(state.language));
  const settings = (state.settings ??= drawnSettings(state.language));
  const keys = (state.keys ??= drawnKeys());
  const meta = (state.meta ??= drawnMeta());
  const identities = (state.identities ??= ownIdentities(money.hasEmail ?? false));
  const paymentMethods = (state.paymentMethods ??= drawnMethods(state.language));
  const phonesNamed = state.shopPayments !== null;
  const shopPayments = (state.shopPayments ??= drawnShopPayments());
  const shopLink = (state.shopLink ??= drawnShopLink(SLUG));
  // A connect leaves for the provider (AUTH-27); a blank page stands in for it.
  await page.route(`**${OAUTH_PAGE}**`, (route: Route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<p>provider</p>' }),
  );
  // The browser sends an upload's file to the link it was given (R2 in production).
  await page.route(`**${UPLOAD_PATH}`, (route: Route) => route.fulfill({ status: 200 }));
  await page.route(`**${MEDIA_UPLOAD_PREFIX}**`, (route: Route) => route.fulfill({ status: 200 }));
  await page.route(`**${CHAT_UPLOAD_PATH}**`, (route: Route) => route.fulfill({ status: 200 }));
  await serveTutorialFiles(page);
  const log: ApiLog = {
    calls: [],
    sent: (method, path) =>
      [...log.calls].reverse().find((call) => call.method === method && call.path === path)?.body,
    phase7: phase7Writes(),
  };
  if (given.ownToken !== false) {
    await page.addInitScript(() => {
      localStorage.setItem('lytro.tenant.csrf', 'csrf-e2e');
    });
  }
  await startIn(page, state.language);
  // §7.2: how many preview links this page asked for.
  let samplePreviews = 0;
  // The add-on request a purchase pays for (Slice 11.5c).
  let quoted: { key: string; quantity: number; amount: string; renews: boolean } | null = null;
  // The payment page is another site: the browser goes there, and the test stops at its door.
  await page.route('https://pay.example.test/**', (route: Route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<p>payment page</p>' }),
  );
  // STOREFRONT-BUILDER-PLAN: the design's photos are the builder sketch's own sample photos.
  await page.route(`**${BUILDER_PHOTOS}**`, (route: Route) =>
    route.fulfill({
      path: resolve(
        import.meta.dirname,
        '../../../../docs/brand/sample-photos/builder',
        basename(new URL(route.request().url()).pathname),
      ),
    }),
  );
  // STOREFRONT-BUILDER-PLAN SB-12: the design editor frames the shop's own storefront; a stand-in, never the real one.
  await page.route('https://*.lytro.app/**', (route: Route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<p>storefront</p>' }),
  );
  // SB-32 as amended (sketch `de-*`): what the storefront beside the preview says the draft's home leaves out, which
  // the dashboard, another site, reads under the storefront's CORS leave.
  await page.route('https://*.lytro.app/preview/layout**', (route: Route) => {
    const layout = (state.design ??= drawnDesign()).layout;
    return layout === null
      ? route.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, body: '' })
      : route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify(layout ?? { rows: [], items: [] }),
        });
  });
  await page.route('**/api/v1/**', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = request.method();
    const body = (request.postDataJSON() ?? null) as Record<string, string | number> | null;
    log.calls.push({ method, path, query: url.search, body });
    const ok = (data: unknown): Promise<void> =>
      route.fulfill({ status: 200, contentType: 'application/json', body: envelope(data) });
    // Slice 8.8: a fault this test sets, with the ID the server sends on every answer.
    const fault = faultFor(state.faults, method, path);
    if (fault) {
      return route.fulfill({
        status: fault.status,
        contentType: 'application/json',
        headers: fault.requestId ? { 'X-Request-Id': fault.requestId } : {},
        body: refusal(fault.code, fault.message),
      });
    }
    // LIVE-CHAT-PLAN (PR 1): the shop's chat with Lytro, off unless the test switched it on.
    const chatSaid = chatAnswer(
      (state.chat ??= drawnChat({ enabled: false, messages: [] })),
      method,
      path,
      body,
    );
    if (chatSaid !== null) return ok(chatSaid);
    // ONBOARDING-FLOW-DESIGN §7.2: the seller's preview link (a fresh one each time, as the server signs each), and
    // removing the samples for good.
    if (method === 'POST' && path === '/samples/preview') {
      samplePreviews += 1;
      return ok({
        token: `preview-token-${String(samplePreviews)}`,
        expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      });
    }
    if (method === 'DELETE' && path === '/samples') {
      state.sampleProducts = false;
      return ok({ ok: true });
    }
    // ONBOARDING-FLOW-DESIGN §7.7: the signed-in hand-off -- a one-time link asked for in Facebook's browser, and
    // Chrome's trade of it (refused when the test says the link is used or too old).
    if (method === 'POST' && path === '/hand-off') {
      if (state.handOff === 'unavailable') {
        return route.fulfill({
          status: 429,
          contentType: 'application/json',
          body: refusal('rate_limited', 'একটু পরে আবার চেষ্টা করুন।'),
        });
      }
      return ok({ token: 'hand-off-token-0123456789abcdefghij', expiresInSeconds: 120 });
    }
    // §7.11: the tour's step marks -- taken, or failing when a test says so.
    if (method === 'POST' && path === '/tour/steps') {
      if (state.tourSteps === 'fail') {
        return route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: refusal('internal_error', 'কিছু একটা ঠিক হয়নি।'),
        });
      }
      return ok({ ok: true });
    }
    if (method === 'POST' && path === '/auth/hand-off') {
      if (state.handOff === 'refused') {
        return route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: refusal('unauthenticated', 'চালিয়ে যেতে লগইন করুন।'),
        });
      }
      return ok({
        next: 'dashboard',
        tenantId: 't-megh',
        csrfToken: 'csrf-from-hand-off',
        slug: SLUG,
        to: String(body?.['to'] ?? 'install') === 'home' ? 'home' : 'install',
      });
    }
    // §7.49: the tutorial videos and this person's marks.
    const tutorialsSaid = tutorialsAnswer((state.tutorials ??= noTutorials()), method, path, body);
    if (tutorialsSaid !== null) return ok(tutorialsSaid);

    if (method === 'POST' && (path === '/billing/quote' || path === '/billing/upgrade/quote')) {
      const planId = String(body?.planId ?? '');
      const termId = String(body?.billingTermId ?? ONE_MONTH);
      const changedTo = money.amountChangedTo;
      if (changedTo && Number(body?.amount) !== Number(changedTo)) {
        // A day of credit less: the prices read after this carry the new figure.
        money.credit = priceOf(planId, termId) - Number(changedTo);
        return route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: refusal('conflict', 'The amount changed.', { amount: changedTo }),
        });
      }
      const upgrade = path === '/billing/upgrade/quote';
      const price = priceOf(planId, termId);
      const amount = `${String(upgrade ? price - (money.credit ?? 299) : price)}.00`;
      const quote = payment(upgrade ? 'upgrade' : 'renewal', planId, termId, amount) as object;
      return ok(
        upgrade
          ? {
              ...quote,
              periodStart: new Date().toISOString(),
              periodEnd: new Date(Date.now() + 30 * DAY_MS).toISOString(),
            }
          : quote,
      );
    }
    if (
      method === 'POST' &&
      (path === '/billing/purchase' || path === '/billing/upgrade/confirm')
    ) {
      const viaBalance = body?.method === 'balance';
      return ok({
        ...(payment('renewal', STARTER, ONE_MONTH, '449.00') as object),
        status: viaBalance ? 'verified' : 'pending',
      });
    }
    if (method === 'POST' && path === '/billing/downgrade/preview') return ok(money.over ?? []);
    if (method === 'POST' && path === '/balance/top-up/quote') {
      return ok(
        listedPayment({
          id: 'payment-1',
          kind: 'top_up',
          state: 'awaiting',
          amount: `${String(body?.amount ?? 0)}.00`,
        }),
      );
    }
    if (method === 'POST' && path === '/balance/top-up/confirm') return ok({ ok: true });
    const toPage = /^\/(?:billing\/payments|balance\/top-up)\/([^/]+)\/page$/.exec(path);
    if (method === 'POST' && toPage) {
      return ok({ url: `https://pay.example.test/${toPage[1] ?? ''}` });
    }
    const cancelled = /^\/(?:billing\/payments|balance\/top-up)\/([^/]+)\/cancel$/.exec(path);
    if (method === 'POST' && cancelled) {
      // BIL-19: the list read after it shows the request cancelled by the shop.
      money.payments = (money.payments ?? drawnPayments()).map((each) =>
        each.id === cancelled[1]
          ? {
              ...each,
              state: 'cancelled',
              status: 'cancelled',
              cancelReason: 'seller',
              verifiedAt: new Date().toISOString(),
            }
          : each,
      );
      return ok({ ok: true });
    }
    // ADM-17, D8-15 (Slice 8.8): a screenshot for a payment Lytro is checking.
    const shot = screenshotAnswer(method, path, (money.payments ??= drawnPayments()));
    if (shot && 'refused' in shot) {
      const { status, code, message } = shot.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message),
      });
    }
    if (shot) return ok(shot.data);
    if (method === 'POST' && path === '/exports') {
      const requested = {
        id: 'export-1',
        tenantId: 'tenant-1',
        status: 'pending',
        fileSizeBytes: null,
        contentType: null,
        failureReason: null,
        requestedAt: new Date().toISOString(),
        readyAt: null,
        expiresAt: null,
      };
      // The list read after it holds the new request, being made.
      money.exports = [requested, ...(money.exports ?? [])];
      return ok(requested);
    }
    if (method === 'POST' && (path === '/addons/quote' || path === '/addons/packs')) {
      // BIL-09: a price changed since it was shown is refused once, with the new amount.
      const usage = (money.usage ??= {});
      const changedTo = usage.amountChangedTo;
      if (changedTo && Number(body?.amount) !== Number(changedTo)) {
        return route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: refusal('conflict', 'The amount changed.', { amount: changedTo }),
        });
      }
      const item = CATALOGUE.find((each) => each.id === body?.addonId) ?? CATALOGUE[0];
      const amount = `${String(body?.amount ?? 0)}.00`;
      const quantity = Number(body?.quantity ?? 1);
      if (path === '/addons/packs') {
        const left = usage.packsLeft ?? {};
        usage.packsLeft = {
          ...left,
          requests: (left.requests ?? 0) + (item?.unitSize ?? 0) * quantity,
        };
        return ok({
          payment: { ...(payment('addon', null, null, amount) as object), status: 'verified' },
          invoice: { id: 'invoice-216', number: 216, amount },
        });
      }
      quoted = {
        key: item?.key ?? '',
        quantity,
        amount,
        renews: (request.postDataJSON() as { renews?: unknown } | null)?.renews !== false,
      };
      return ok({
        payment: payment('addon', null, null, amount),
        addon: { ...item, price: `${String(item?.price ?? 0)}.00`, retiredAt: null },
        quantity,
        expiresAt: new Date(Date.now() + 20 * DAY_MS).toISOString(),
      });
    }
    if (method === 'POST' && path === '/addons/purchase' && quoted) {
      const usage = (money.usage ??= {});
      const bought = quoted;
      if (body?.method === 'wallet') {
        // BIL-02: the payment waits in the operator's queue; the list read after it shows it being checked.
        const item = CATALOGUE.find((each) => each.key === bought.key);
        money.payments = [
          listedPayment({
            id: 'pay_addon_1',
            kind: 'addon',
            state: 'checking',
            amount: bought.amount,
            planId: null,
            billingTermId: null,
            planName: null,
            billingTerm: null,
            method: 'wallet',
            transactionId: String(body.transactionId ?? ''),
            submittedAt: new Date().toISOString(),
            addons: item
              ? [
                  {
                    id: 'pa-1',
                    key: item.key,
                    labelEn: item.labelEn,
                    labelBn: item.labelBn,
                    quantity: bought.quantity,
                    price: bought.amount,
                    status: 'pending',
                  },
                ]
              : [],
          }),
          ...(money.payments ?? drawnPayments()),
        ];
        return ok({
          payment: { ...(payment('addon', null, null, bought.amount) as object) },
          invoice: null,
        });
      }
      usage.owned = [
        ...(usage.owned ?? []),
        {
          key: bought.key,
          quantity: bought.quantity,
          renewal: bought.renews ? 'with_plan' : 'off',
        },
      ];
      return ok({
        payment: { ...(payment('addon', null, null, bought.amount) as object), status: 'verified' },
        invoice: { id: 'invoice-215', number: 215, amount: bought.amount },
      });
    }
    const renewal = /^\/addons\/mine\/p-([^/]+)$/.exec(path);
    if (method === 'PATCH' && renewal) {
      const usage = (money.usage ??= {});
      const renews = (request.postDataJSON() as { renews?: unknown } | null)?.renews === true;
      usage.owned = (usage.owned ?? []).map((each) =>
        each.key === renewal[1] ? { ...each, renewal: renews ? 'with_plan' : 'off' } : each,
      );
      return ok(shopAddonsAnswer(usage));
    }
    if (method === 'PATCH' && path === '/addons/auto-buy') {
      // PLN-15: the usage read after it shows the switch as set.
      const usage = (money.usage ??= {});
      const wanted = (request.postDataJSON() as { requests?: unknown } | null)?.requests;
      if (typeof wanted === 'boolean') usage.autoBuy = { ...usage.autoBuy, requests: wanted };
      return ok([]);
    }
    // Slice 11.7a: a product's own read, and the editor's writes.
    const products = (state.products ??= drawnProducts());
    // OVER-QUOTA-ORDERS-DESIGN: the month's orders, the unlocks, and the sheets past a plan's limits.
    const overQuota = (state.overQuota ??= withinQuota(
      money.balance ?? '412.50',
      state.state === 'trial',
      state.isOwner || state.permissions.includes('balance:manage'),
    ));
    const quotaOrders = (state.orders ??= meghOrders());
    const pastLimit = overQuotaAnswer(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      overQuota,
      quotaOrders,
      team,
      teamFull(team),
      (order) => orderDetail(order, state.language, null),
    );
    if (pastLimit && 'refused' in pastLimit) {
      const { status, code, message, details } = pastLimit.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (pastLimit && 'data' in pastLimit) return ok(pastLimit.data);
    // The credits a charge took are the balance's too.
    if (pastLimit) money.balance = overQuota.credits;
    const one = /^\/products\/([^/]+)$/.exec(path);
    if (method === 'GET' && one && one[1] !== 'new') {
      const product = products.products.find((each) => each.id === one[1]);
      return product
        ? ok(productDetail(product, state.language, products))
        : route.fulfill({
            status: 404,
            contentType: 'application/json',
            body: refusal('not_found', 'This product was not found.'),
          });
    }
    // CMB-08 (§7.50a, §7.50b): the combos whose parts name one of the product's variants.
    const holding = /^\/products\/([^/]+)\/combos$/.exec(path);
    if (method === 'GET' && holding) {
      const product = products.products.find((each) => each.id === holding[1]);
      const detail = product
        ? (productDetail(product, state.language, products) as { variants?: { id: string }[] })
        : null;
      const ids = new Set((detail?.variants ?? []).map((variant) => variant.id));
      return ok({
        combos: products.products
          .filter(
            (each) =>
              each.kind === 'combo' &&
              (each.parts ?? []).some((part) => part.variantIds.some((id) => ids.has(id))),
          )
          .map((each) => ({ id: each.id, name: each.name[state.language === 'bn' ? 0 : 1] })),
      });
    }
    if (method === 'GET' && path === '/media/usage') return ok(storageAnswer(products));
    // Slice 5.8's part 1: the payment methods.
    const paying =
      path === '/listener/devices' && phonesNamed
        ? undefined
        : methodsAnswer(
            method,
            path,
            request.postDataJSON() as Record<string, unknown> | null,
            paymentMethods,
          );
    if (paying && 'refused' in paying) {
      const { status, code, message, details } = paying.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (paying) return ok(paying.data);
    // Slice 4.8c: the tax classes.
    const taxed = taxAnswer(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      products,
    );
    if (taxed && 'refused' in taxed) {
      const { status, code, message, details } = taxed.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (taxed) return ok(taxed.data);
    // Slice 11.11: the locations, the zones (the product editor's limit reads them too), and their writes.
    const delivered = deliveryAnswer(
      method,
      path,
      url,
      request.postDataJSON() as Record<string, unknown> | null,
      (state.delivery ??= drawnDelivery(state.language)),
    );
    if (delivered && 'refused' in delivered) {
      const { status, code, message, details } = delivered.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (delivered) return ok(delivered.data);
    // Slice 11.10: purchases and suppliers, and a variant's purchases; costs only for someone who may see them.
    const bought = purchasingAnswer(
      method,
      path,
      url,
      request.postDataJSON() as Record<string, unknown> | null,
      products,
      state.language,
      state.isOwner || state.permissions.includes('inventory:manage'),
    );
    if (bought) return ok(bought.data);
    // OFFERS-PLAN: the Offers screens' reads and writes.
    if (path === '/offers' || path.startsWith('/offers/')) {
      const offers = (state.offers ??= drawnOffers());
      const answer = method === 'GET' ? offersAnswer(path, url, offers) : undefined;
      if (answer !== undefined) return ok(answer);
      const written = offersWrite(
        method,
        path,
        request.postDataJSON() as Record<string, unknown> | null,
        offers,
      );
      if (written && 'data' in written) return ok(written.data);
      if (written) {
        return route.fulfill({
          status: written.status,
          contentType: 'application/json',
          body: refusal(written.code, 'That offer was not found.'),
        });
      }
    }
    // Slice 11.7b: the attributes, option sets, a new product's defaults and a product's stock.
    const read = method === 'GET' ? variantRead(path, products, url) : undefined;
    if (read !== undefined) return ok(read);
    // Slice 11.9: the stock checks, read and recorded; their costs only for someone who may see them (D3-9).
    const checked = checksAnswer(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      products,
      state.language,
      state.isOwner || state.permissions.includes('inventory:manage'),
    );
    if (checked) return ok(checked.data);
    // Slice 11.7c: the Stock card's history, batches and serials, and its writes.
    const stocked = method === 'GET' ? stockRead(path, url, products) : undefined;
    if (stocked !== undefined) return ok(stocked);
    const changed = stockWrite(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      products,
    );
    if (changed && 'refused' in changed) {
      const { status, code, message, details } = changed.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (changed) return ok(changed.data);
    const item = /^\/media\/([^/]+)$/.exec(path);
    const detail = item ? mediaDetail(products, item[1] ?? '') : null;
    if (item && detail && method === 'GET') return ok(detail);
    if (item && detail && method === 'DELETE') {
      // PD-8: a photo an order shows is kept; the server says how many orders.
      const orders = products.pastOrders?.[item[1] ?? ''] ?? 0;
      if (orders > 0) {
        return route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: refusal('conflict', 'Orders show this photo.', { count: orders }),
        });
      }
      delete products.media?.[item[1] ?? ''];
      return ok({ ok: true });
    }
    if (method === 'DELETE' && one) {
      // CMB-08, PRD-13: a product inside a combo isn't deleted for good; the combos are named.
      const inside =
        url.searchParams.get('hard') === 'true' ? products.inCombos?.[one[1] ?? ''] : null;
      if (inside) {
        return route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: refusal('conflict', 'It is an item of a combo.', { combos: inside }),
        });
      }
      productRemove(products, one[1] ?? '', url.searchParams.get('hard') === 'true');
      return ok({ ok: true });
    }
    // Slice 11.8: the Categories page's writes, and the editor picker's new category.
    const filed = categoryWrite(
      method,
      path,
      url,
      request.postDataJSON() as Record<string, unknown> | null,
      products,
      state.language,
    );
    if (filed && 'refused' in filed) {
      const { status, code, message, details } = filed.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (filed) return ok(filed.data);
    const produced = productWrite(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      products,
      state.language,
    );
    if (produced && 'refused' in produced) {
      const { status, code, message, details } = produced.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (produced) return ok(produced.data);
    const written = teamWrite(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      team,
    );
    if (written && 'refused' in written) {
      const { status, code, message, details } = written.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (written) return ok(written.data);
    // Slice 11.12a: the brand editor's saves and its switch.
    const branded = brandWrite(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      (state.brand ??= drawnBrand()),
    );
    if (branded && 'refused' in branded) {
      const { status, code, message, details } = branded.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details as Record<string, unknown>),
      });
    }
    if (branded) return ok(branded.data);
    // Slice 13: the own domain's add, check and remove.
    const domain = domainWrite(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      (state.domain ??= noDomain()),
      state.language,
    );
    if (domain && 'refused' in domain) {
      const { status, code, message, details } = domain.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details as Record<string, unknown>),
      });
    }
    if (domain) return ok(domain.data);
    // STOREFRONT-BUILDER-PLAN: the design editor's writes, and the icon.
    const designed = designWrite(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      (state.design ??= drawnDesign()),
    );
    if (designed) return ok(designed.data);
    const cardsSaved = cardsWrite(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      (state.cards ??= drawnCards()),
    );
    if (cardsSaved) return ok(cardsSaved.data);
    // SHOP-LINK-CHANGE-DESIGN: the shop's link -- read, checked and changed, and taken along by a new name (SLC-19).
    const linked =
      shopLinkAnswer(method, path, url, body, shopLink, state.isOwner) ??
      shopLinkWithName(method, path, body, shopLink, state.isOwner);
    if (linked && 'refused' in linked) {
      const { status, code, message, details } = linked.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (linked && path !== '/shop-settings') return ok(linked.data);
    const saved = settingsWrite(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      settings,
    );
    if (saved) return ok(saved.data);
    const keyed = keysWrite(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      keys,
    );
    if (keyed && 'refused' in keyed) {
      const { status, code, message, details } = keyed.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (keyed) return ok(keyed.data);
    const met = metaWrite(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      meta,
    );
    if (met && 'refused' in met) {
      const { status, code, message, details } = met.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (met) return ok(met.data);
    const importWrite = facebookImportWrite(
      method,
      path,
      request.postDataJSON() as unknown,
      (state.facebookImport ??= drawnImport(null)),
    );
    if (importWrite) return ok(importWrite.data);
    const accounted = accountWrite(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      identities,
    );
    if (accounted && 'refused' in accounted) {
      const { status, code, message, details } = accounted.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (accounted) {
      if (path === '/me/identities/verify') {
        paymentMethods.ownerPhoneVerified = true;
        // §7.35: the owner's phone arrives in their shop, its new-order SMS on.
        if (state.noOwnerPhone) {
          state.noOwnerPhone = false;
          const sms = (state.phase7.sms ??= {});
          sms.ownerPhone = '+8801711234567';
        }
      }
      return ok(accounted.data);
    }
    if (method === 'POST' && path.startsWith('/billing/')) return ok({ ok: true });
    // Slice 4.8b: the customers, read and changed.
    const customers = (state.customers ??= drawnCustomers());
    const customered = customersAnswer(
      method,
      path,
      url,
      request.postDataJSON() as Record<string, unknown> | null,
      customers,
      (state.orders ??= meghOrders()),
      state.language,
    );
    if (customered && 'refused' in customered) {
      const { status, code, message, details } = customered.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (customered) return ok(customered.data);
    // KNOWN-GAPS §113 (Phase 5 close-out): files the dashboard fetches through its client, so they name the shop.
    if (method === 'GET' && path === '/balance/ledger/export') {
      return route.fulfill({
        status: 200,
        contentType: 'text/csv; charset=utf-8',
        headers: { 'Content-Disposition': 'attachment; filename="balance-statement.csv"' },
        body: 'at,type,amount\n',
      });
    }
    const exportFile = /^\/exports\/([^/]+)\/download$/.exec(path);
    if (method === 'GET' && exportFile) {
      return route.fulfill({
        status: 200,
        contentType: 'application/zip',
        headers: {
          'Content-Disposition': `attachment; filename="data-export-${exportFile[1] ?? ''}.zip"`,
        },
        body: Buffer.from('PK'),
      });
    }
    // Slice 5.8, parts 3 and 4: the shop's incoming payments and its phones.
    const incoming = shopPaymentsAnswer(
      method,
      path,
      url,
      request.postDataJSON() as Record<string, unknown> | null,
      shopPayments,
    );
    if (incoming && 'csv' in incoming) {
      return route.fulfill({
        status: 200,
        contentType: 'text/csv; charset=utf-8',
        headers: { 'Content-Disposition': 'attachment; filename="payments.csv"' },
        body: incoming.csv,
      });
    }
    if (incoming && 'refused' in incoming) {
      const { status, code, message, details } = incoming.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (incoming) return ok(incoming.data);
    // Phase 6: the shop's couriers and their payouts.
    const couriers = couriersAnswer(
      method,
      path,
      url,
      request.postDataJSON() as Record<string, unknown> | null,
      (state.couriers ??= { connections: [] }),
    );
    if (couriers && 'refused' in couriers) {
      const { status, code, message, details } = couriers.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (couriers) return ok(couriers.data);
    // Phase 7 (Part 37): notices, the bell, push, SMS, the fake order check and reading a message.
    const told = phase7Answer(
      method,
      path,
      url,
      request.postDataJSON() as Record<string, unknown> | null,
      state.phase7,
      {
        language: state.language,
        isOwner: state.isOwner,
        trial: state.state === 'trial',
        writes: log.phase7,
      },
    );
    if (told && 'refused' in told) {
      const { status, code, message, details } = told.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (told) return ok(told.data);
    // MO-4: the incomplete orders, before the orders' own /orders/:id; an order made settles its phone's.
    const unfinished = incompleteAnswer(
      method,
      path,
      request.postDataJSON() as Record<string, unknown> | null,
      (state.incomplete ??= { items: [] }),
    );
    if (unfinished && 'refused' in unfinished) {
      const { status, code, message } = unfinished.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message),
      });
    }
    if (unfinished) return ok(unfinished.data);
    // Slice 4.8a: the orders, read and changed.
    const ordered = ordersAnswer(
      method,
      path,
      url,
      request.postDataJSON() as Record<string, unknown> | null,
      state.orders,
      state.language,
      (orderId) => customerIdOf(orderId, customers),
      products.picker,
    );
    if (ordered && 'refused' in ordered) {
      const { status, code, message, details } = ordered.refused;
      return route.fulfill({
        status,
        contentType: 'application/json',
        body: refusal(code, message, details),
      });
    }
    if (ordered) return ok(ordered.data);
    return ok(shopAnswer(path, url, state));
  });
  return log;
}
