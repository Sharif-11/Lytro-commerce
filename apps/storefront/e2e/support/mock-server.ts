import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { basename, resolve } from 'node:path';
import {
  OrderStatus,
  PaymentPolicy,
  PaymentSessionState,
  StockState,
} from '@lytronix/validators/enums';
import {
  type OrderQuantityRule,
  QuantityRuleKind,
  sampleOfVariant,
  sampleProductId,
  sampleSetOf,
  type SampleSet,
} from '@lytronix/validators';
import type {
  DeliveryEstimate,
  DeliveryZoneView,
  EstimateLine,
  ModifierChoice,
  OrderItemInput,
  TaxLine,
  TrackedOrder,
} from '../../src/lib/api/storefront-api';
import { lineImageOf } from '../../src/lib/product/designs';
import { sampleCard, sampleProduct } from '../../src/lib/samples/sample-catalogue';
import {
  CODE,
  type ProductFixture,
  type Refusal,
  type SentOrder,
  type ShopFixture,
} from './fixtures';

// The server as the storefront's own server meets it, over HTTP, because the pages are rendered there: which shop a host
// serves, the public catalogue, the estimate and order creation. A test names its own shop (`POST /__shop`), by a slug
// made for it, so tests run side by side; `GET /__orders/:slug` says what that shop was sent. Its pricing is a small
// copy of the server's rule, for the numbers a page shows; the real rule is proven by the server's own tests.

// A run beside another worktree's may name its own ports.
export const MOCK_PORT = Number(process.env['E2E_MOCK_PORT'] ?? 4181);
export const STOREFRONT_PORT = Number(process.env['E2E_STOREFRONT_PORT'] ?? 4180);
/** D9-33: a second storefront, with the page cache's Redis (REDIS_TEST_URL), for e2e/page-cache.spec.ts alone. */
export const PAGE_CACHE_PORT = Number(process.env['E2E_PAGE_CACHE_PORT'] ?? 4182);

// STOREFRONT-BUILDER-PLAN: the builder sketch's sample photos, served as a media host would, so a designed home is drawn
// with the sketch's own pictures (fixtures' `builderPhoto`).
const BUILDER_PHOTOS = resolve(__dirname, '../../../../docs/brand/sample-photos/builder');
/** SB-12: the preview token the mock answers with the shop's draft; any other is refused as ended. */
export const GOOD_PREVIEW = 'good-preview-token';
/** ONBOARDING-FLOW-DESIGN §7.2: the dashboard's link the mock trades for a browser's preview token; any other has ended. */
export const GOOD_SAMPLE_LINK = 'good-sample-link';
/** The browser's preview token the mock hands out for a shop, and takes back on its calls. */
export const sampleTokenOf = (slug: string) => `preview-${slug}`;

interface ShopState {
  fixture: ShopFixture;
  orders: SentOrder[];
  placedByKey: Map<string, { hash: string; placed: unknown }>;
  /** How many order requests arrived, placed or not. */
  orderRequests: number;
  /** SB-9: each product list's query, as the pages asked it, for a test to read. */
  listRequests: string[];
  /** CUS-03: each sign-in's phone by its token. */
  tokens: Map<string, string>;
  /** AUTH-14: wrong passwords by phone. */
  wrongTries: Map<string, number>;
  /** How many code and sign-in requests arrived. */
  shopperRequests: number;
  /** OPERATOR-CREATED-SHOPS-PLAN CS-11: the shop's counted openings. */
  opens?: number;
  /** §7.2: the orders of samples alone a preview placed, answered and never saved. */
  sampleOrders?: number;
  /** §7.2: every path called with a preview token, as the server would have been asked. */
  previewCalls?: string[];
  /** MO-1: each browser event the storefront passed on for the server to copy, with the shopper's browser headers. */
  metaEvents?: { body: unknown; userAgent: string | null; page: string | null }[];
  /** VISIT-COUNTER-PLAN VC-1: each page view the storefront told, as it told it. */
  visits?: Record<string, unknown>[];
  /** MORE-ORDERS-PLAN MO-4: each order form draft the storefront told, as it told it. */
  drafts?: Record<string, unknown>[];
}

/** VISIT-COUNTER-PLAN §4: the one link marker this server takes as the shop's own. */
export const GOOD_MARKER = 'good-marker';

const shops = new Map<string, ShopState>();

function send(response: ServerResponse, status: number, data: unknown): void {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify({ success: true, statusCode: status, message: 'ok', data }));
}

function fail(
  response: ServerResponse,
  status: number,
  code: string,
  details: Record<string, unknown> = {},
): void {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(
    JSON.stringify({
      success: false,
      statusCode: status,
      message: code,
      errors: { code, details },
    }),
  );
}

function readBody(request: IncomingMessage): Promise<unknown> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      resolve(text === '' ? null : JSON.parse(text));
    });
  });
}

function findVariant(fixture: ShopFixture, variantId: string) {
  for (const row of fixture.products) {
    const variant = row.product.variants.find((each) => each.id === variantId);
    if (variant) return { row, variant };
  }
  return null;
}

const money = (amount: number) => amount.toFixed(2);

/** The options a line ends up with, by the order's rule: those named, each group not named its defaults. */
function chosen(row: ProductFixture, named: readonly ModifierChoice[] | undefined) {
  let fits = true;
  const byGroup = new Map((named ?? []).map((choice) => [choice.groupId, choice.optionIds]));
  for (const groupId of byGroup.keys()) {
    if (!row.product.modifierGroups.some((group) => group.id === groupId)) fits = false;
  }
  const options = row.product.modifierGroups.flatMap((group) => {
    const ids =
      byGroup.get(group.id) ??
      group.options.filter((option) => option.isDefault).map((option) => option.id);
    if (ids.length < group.minSelect || ids.length > group.maxSelect) fits = false;
    if (ids.some((id) => !group.options.some((option) => option.id === id))) fits = false;
    return group.options
      .filter((option) => ids.includes(option.id))
      .map((option) => ({ group: group.name, ...option }));
  });
  return { options, fits };
}

function unitOf(row: ProductFixture, variantPrice: string, named?: readonly ModifierChoice[]) {
  return chosen(row, named).options.reduce(
    (sum, option) => sum + Number(option.priceChange),
    Number(variantPrice),
  );
}

function taxesOf(rows: { tax: ProductFixture['tax']; total: number }[]): TaxLine[] {
  const byClass = new Map<string, TaxLine>();
  for (const { tax, total } of rows) {
    if (!tax) continue;
    const key = `${tax.name} ${tax.rate}`;
    const rate = Number(tax.rate);
    const part = Math.round(((total * rate) / (100 + rate)) * 100) / 100;
    const held = byClass.get(key);
    byClass.set(key, {
      name: tax.name,
      rate: tax.rate,
      amount: money((held ? Number(held.amount) : 0) + part),
    });
  }
  return [...byClass.values()];
}

/** PRD-08: what an order of these owes first, as the server's own sum has it; null until the thana is known, for a charge. */
function advanceOf(
  counted: readonly { total: number; row: ProductFixture }[],
  charge: number | null,
): string | null {
  const firstDelivery = counted.some(({ row }) =>
    [PaymentPolicy.FullPrepayment, PaymentPolicy.DeliveryChargeOnly].includes(
      row.product.paymentPolicy,
    ),
  );
  if (firstDelivery && charge === null) return null;
  const lines = counted.reduce((sum, { row, total }) => {
    if (row.product.paymentPolicy === PaymentPolicy.FullPrepayment) return sum + total;
    return row.product.paymentPolicy === PaymentPolicy.PartialAdvance
      ? sum + Number(row.product.advanceAmount ?? 0)
      : sum;
  }, 0);
  return money(lines + (firstDelivery ? (charge ?? 0) : 0));
}

/**
 * QUANTITY-DISCOUNT-DESIGN: each product's rule over all its lines, as the server's pricing applies it -- the ৳ cut once,
 * the % rounded down on each line, free delivery for the whole order. Each line's cut is taken off its own total.
 */
function ruled(counted: { row: ProductFixture; quantity: number; total: number }[]): {
  cuts: number[];
  rules: OrderQuantityRule[];
  free: boolean;
} {
  const cuts = counted.map(() => 0);
  const rules: OrderQuantityRule[] = [];
  for (const row of new Set(counted.map((line) => line.row))) {
    const rule = row.product.quantityRule;
    if (!rule) continue;
    const own = counted.flatMap((line, index) => (line.row === row ? [index] : []));
    const pieces = own.reduce((sum, index) => sum + (counted[index]?.quantity ?? 0), 0);
    const goods = own.reduce((sum, index) => sum + (counted[index]?.total ?? 0), 0);
    const met = pieces >= rule.minQuantity;
    let left = met && rule.kind === QuantityRuleKind.Taka ? Math.min(rule.amount ?? 0, goods) : 0;
    let cut = 0;
    for (const index of own) {
      const total = counted[index]?.total ?? 0;
      const share =
        met && rule.kind === QuantityRuleKind.Percent
          ? Math.floor((total * (rule.amount ?? 0)) / 100)
          : Math.min(left, total);
      left -= rule.kind === QuantityRuleKind.Taka ? share : 0;
      cuts[index] = share;
      cut += share;
    }
    rules.push({
      productId: row.product.id,
      productName: row.product.name,
      minQuantity: rule.minQuantity,
      kind: rule.kind,
      amount: rule.amount ?? null,
      stockUnit: row.product.stockUnit,
      pieces: pieces.toFixed(3),
      cut: money(cut),
      met,
      removed: false,
    });
  }
  return {
    cuts,
    rules,
    free: rules.some((rule) => rule.met && rule.kind === QuantityRuleKind.FreeDelivery),
  };
}

function estimate(
  fixture: ShopFixture,
  body: {
    items: { variantId: string; quantity: number; modifiers?: ModifierChoice[] }[];
    locationId?: number;
    deliveryChoice?: 'inside' | 'outside';
  },
): DeliveryEstimate {
  const counted: {
    tax: ProductFixture['tax'];
    total: number;
    row: ProductFixture;
    quantity: number;
  }[] = [];
  const priced = body.items.map((item): EstimateLine => {
    const found = findVariant(fixture, item.variantId);
    if (!found) {
      return {
        variantId: item.variantId,
        onSale: false,
        price: null,
        stockState: null,
        available: false,
        itemTotal: null,
        advance: null,
        paymentPolicy: null,
        choicesFit: true,
      };
    }
    const { row, variant } = found;
    // INV-25 (OB-7): stock never makes a line unavailable; the order waits for it.
    const available = variant.available;
    const total = unitOf(row, variant.price, item.modifiers) * item.quantity;
    if (available) counted.push({ tax: row.tax, total, row, quantity: item.quantity });
    return {
      variantId: item.variantId,
      onSale: true,
      price: variant.price,
      stockState: variant.stockState,
      available,
      itemTotal: available ? money(total) : null,
      advance: available ? (row.product.advanceAmount ?? '0.00') : null,
      paymentPolicy: row.product.paymentPolicy,
      choicesFit: chosen(row, item.modifiers).fits,
    };
  });
  const { cuts, rules, free } = ruled(counted);
  let at = 0;
  const lines = priced.map((line): EstimateLine => {
    if (line.itemTotal === null) return line;
    const cut = cuts[at++] ?? 0;
    return { ...line, itemTotal: money(Number(line.itemTotal) - cut), ruleDiscount: money(cut) };
  });
  const subtotal = money(
    counted.reduce((sum, line) => sum + line.total, 0) - cuts.reduce((sum, cut) => sum + cut, 0),
  );
  if (counted.length === 0) {
    return {
      lines,
      subtotal,
      zone: null,
      deliveryCharge: null,
      range: null,
      deliverable: false,
      notDeliveredHere: [],
      taxes: [],
      advance: null,
    };
  }
  const zones = fixture.info.deliveryZones;
  const reaches = (zoneId: string) =>
    counted.filter(
      ({ row }) =>
        row.product.deliveryZoneIds.length > 0 && !row.product.deliveryZoneIds.includes(zoneId),
    );
  const taxes = taxesOf(counted);
  if (body.locationId !== undefined || body.deliveryChoice !== undefined) {
    const zone = zoneOf(fixture, body);
    if (!zone) throw new Error(`no zone for ${JSON.stringify(body)}`);
    const away = reaches(zone.id).map(({ row }) => row.product.name);
    return {
      lines,
      subtotal,
      zone,
      deliveryCharge: free ? '0.00' : zone.charge,
      quantityRules: rules,
      freeDelivery: free,
      deliveryWaived: free ? zone.charge : '0.00',
      range: null,
      deliverable: !zone.noDelivery && away.length === 0,
      notDeliveredHere: away,
      taxes,
      advance: advanceOf(counted, Number(zone.charge)),
    };
  }
  const charges = zones
    .filter((zone) => !zone.noDelivery && reaches(zone.id).length === 0)
    .map((zone) => Number(zone.charge))
    .sort((a, b) => a - b);
  const [from] = charges;
  const to = charges.at(-1);
  return {
    lines,
    subtotal,
    zone: null,
    deliveryCharge: null,
    range:
      from !== undefined && to !== undefined
        ? { from: money(free ? 0 : from), to: money(free ? 0 : to) }
        : null,
    quantityRules: rules,
    freeDelivery: free,
    deliveryWaived: '0.00',
    deliverable: charges.length > 0,
    notDeliveredHere: [],
    taxes,
    advance: advanceOf(counted, null),
  };
}

interface OrderBody {
  customerName?: string;
  phone?: string;
  locationId?: number;
  deliveryChoice?: 'inside' | 'outside';
  deliveryAddress?: string;
  items: OrderItemInput[];
  payment?: { method?: string; returnUrl?: string };
}

/** The order as tracking reads it, from what was sent. */
function trackedFrom(fixture: ShopFixture, body: OrderBody): TrackedOrder {
  const { cuts, rules, free } = ruled(
    body.items.flatMap((item) => {
      const found = findVariant(fixture, item.variantId);
      if (!found) return [];
      const unit = unitOf(found.row, found.variant.price, item.modifiers);
      return [{ row: found.row, quantity: item.quantity, total: unit * item.quantity }];
    }),
  );
  const items = body.items.flatMap((item, index) => {
    const found = findVariant(fixture, item.variantId);
    if (!found) return [];
    const { row, variant } = found;
    const unit = unitOf(row, variant.price, item.modifiers);
    const cut = cuts[index] ?? 0;
    return [
      {
        variantId: item.variantId,
        productName: row.product.name,
        // ATR-20 (PD-6): a design is known by its photo, never its name.
        attributes: row.product.options.flatMap((option) => {
          const value = option.values.find((each) => variant.optionIds.includes(each.id));
          return value && !option.designs
            ? [{ name: option.name, value: value.value, variantDefining: true }]
            : [];
        }),
        // PD-7: the line keeps its design's cover, else the product's first photo.
        thumbnail: lineImageOf(row.product, variant),
        quantity: item.quantity.toFixed(3),
        stockUnit: row.product.stockUnit,
        unitPrice: money(unit),
        itemTotal: money(unit * item.quantity - cut),
        ruleDiscount: money(cut),
        modifiers: chosen(row, item.modifiers).options.map((option) => ({
          groupName: option.group,
          optionName: option.name,
          priceChange: option.priceChange,
        })),
        captured: (item.captured ?? []).map((answer) => ({
          name:
            row.product.asked.find((each) => each.attributeId === answer.attributeId)?.name ?? '',
          value: answer.value,
        })),
        components: (row.product.combo?.parts ?? []).map((part) => ({
          productName: part.productName,
          attributes: [],
          quantity: part.quantity,
        })),
      },
    ];
  });
  const subtotal = items.reduce((sum, item) => sum + Number(item.itemTotal), 0);
  const zone = zoneOf(fixture, body);
  const charge = Number(zone?.charge ?? 0);
  const delivery = free ? 0 : charge;
  const grandTotal = money(subtotal + delivery);
  const taxed = body.items.flatMap((item, index) => {
    const found = findVariant(fixture, item.variantId);
    return found ? [{ tax: found.row.tax, total: Number(items[index]?.itemTotal ?? 0) }] : [];
  });
  return {
    orderNumber: fixture.orderNumber,
    trackingId: fixture.trackingId,
    status: OrderStatus.Pending,
    timeline: [{ step: 'placed', at: new Date().toISOString() }],
    items,
    subtotal: money(subtotal),
    deliveryCharge: money(delivery),
    quantityRules: rules,
    deliveryWaived: money(charge - delivery),
    discount: '0.00',
    grandTotal,
    codAmount: grandTotal,
    taxes: taxesOf(taxed),
    due: grandTotal,
    payment: null,
    courier: null,
    courierMessage: null,
    courierReturning: false,
  };
}

/** Where an order or estimate goes: its thana's zone, or (ONBOARDING-FLOW-DESIGN §7.2) the home or fallback zone. */
function zoneOf(
  fixture: ShopFixture,
  body: { locationId?: number; deliveryChoice?: 'inside' | 'outside' },
): DeliveryZoneView | undefined {
  const zones = fixture.info.deliveryZones;
  if (body.deliveryChoice !== undefined) {
    const kind = body.deliveryChoice === 'inside' ? 'home' : 'fallback';
    return zones.find((row) => row.kind === kind);
  }
  return zones.find((row) => row.id === fixture.thanaZones[body.locationId ?? 0]);
}

/** §7.2: the shop's preview set, when this call carries the preview token its server would take. */
function previewSet(state: ShopState, request: IncomingMessage): SampleSet | null {
  const token = request.headers['x-lytro-preview'];
  if (token !== sampleTokenOf(state.fixture.slug)) return null;
  return sampleSetOf(state.fixture.samples ?? null);
}

/** The shop with its preview's samples as products, for the estimate and the order to price them as the server does. */
function withSamples(fixture: ShopFixture, set: SampleSet | null): ShopFixture {
  if (set === null) return fixture;
  const now = Date.now();
  const samples = set.products.map((each): ProductFixture => {
    const product = sampleProduct(set, sampleProductId(each.key), 'en');
    if (product === null) throw new Error(`no sample ${each.key}`);
    return { product, card: sampleCard(set, each, 'en', now) };
  });
  return { ...fixture, products: [...fixture.products, ...samples] };
}

const TRACKING_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * §7.2: an order in a seller's preview, as the server takes it -- the same limits; its sample lines dropped when it holds
 * the shop's own too; and, of samples alone, answered as a placed order and never saved (nothing to track, no order).
 */
function placeInPreview(
  state: ShopState,
  set: SampleSet,
  request: IncomingMessage,
  response: ServerResponse,
  body: OrderBody,
): void {
  const own = body.items.filter((item) => sampleOfVariant(set, item.variantId) === null);
  if (own.length > 0) {
    place(state, request, response, { ...body, items: own });
    return;
  }
  state.sampleOrders = (state.sampleOrders ?? 0) + 1;
  const made = trackedFrom(withSamples(state.fixture, set), body);
  let trackingId = '';
  while (trackingId.length < 8) {
    trackingId += TRACKING_ALPHABET.charAt(Math.floor(Math.random() * TRACKING_ALPHABET.length));
  }
  send(response, 201, {
    orderNumber: `261201-${String(1000 + Math.floor(Math.random() * 9000))}`,
    trackingId,
    status: made.status,
    createdAt: new Date().toISOString(),
    items: made.items,
    subtotal: made.subtotal,
    deliveryCharge: made.deliveryCharge,
    discount: made.discount,
    grandTotal: made.grandTotal,
    codAmount: made.codAmount,
    taxes: made.taxes,
    purchaseEventId: `purchase.${trackingId}`,
    payment: null,
  });
}

function place(
  state: ShopState,
  request: IncomingMessage,
  response: ServerResponse,
  body: OrderBody,
): void {
  const { fixture } = state;
  state.orderRequests += 1;
  const key = request.headers['idempotency-key'];
  if (typeof key !== 'string' || key === '') {
    fail(response, 400, 'validation_error', {});
    return;
  }
  const hash = JSON.stringify(body);
  const held = state.placedByKey.get(key);
  if (held) {
    if (held.hash !== hash) {
      fail(response, 409, 'idempotency_conflict');
      return;
    }
    response.setHeader('Idempotent-Replay', 'true');
    send(response, 201, held.placed);
    return;
  }
  const next = fixture.nextOrders.shift();
  if (next && 'refuse' in next) {
    fail(response, next.refuse.status, next.refuse.code, next.refuse.details);
    return;
  }
  const problems: { field: string; problem: string }[] = [];
  if (!body.customerName) problems.push({ field: 'customerName', problem: 'required' });
  if (!/^(\+?88)?01[3-9]\d{8}$/.test((body.phone ?? '').replace(/[\s-]/g, ''))) {
    problems.push({ field: 'phone', problem: 'invalid_format' });
  }
  // ONBOARDING-FLOW-DESIGN §7.2: a thana or inside or outside, one of the two.
  if (body.locationId === undefined && body.deliveryChoice === undefined) {
    problems.push({ field: 'deliveryChoice', problem: 'required' });
  }
  if (!body.deliveryAddress) problems.push({ field: 'deliveryAddress', problem: 'required' });
  if (problems.length > 0) {
    fail(response, 422, 'validation_error', { fields: problems });
    return;
  }
  // PRD-08, ORD-02: an order owing an advance names how it is paid, and starts waiting for it.
  const counted = body.items.flatMap((item) => {
    const found = findVariant(fixture, item.variantId);
    return found ? [{ row: found.row, total: Number(found.variant.price) * item.quantity }] : [];
  });
  const owesFirst = counted.some(({ row }) => row.product.paymentPolicy !== PaymentPolicy.None);
  if (owesFirst && !body.payment) {
    fail(response, 422, 'validation_error', {
      fields: [{ field: 'payment', problem: 'required' }],
    });
    return;
  }
  if (owesFirst && fixture.paymentMethods.length === 0) {
    fail(response, 409, 'conflict', { reason: 'no_payment_method' });
    return;
  }
  const made = trackedFrom(fixture, body);
  const advance = owesFirst ? advanceOf(counted, Number(made.deliveryCharge)) : null;
  const payment =
    advance === null
      ? null
      : {
          paymentUrl: `http://localhost:${String(MOCK_PORT)}/__pay/${made.trackingId}`,
          amount: advance,
          expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        };
  const tracked: TrackedOrder =
    advance === null
      ? made
      : {
          ...made,
          status: OrderStatus.Unverified,
          codAmount: money(Number(made.grandTotal) - Number(advance)),
          payment: payment && { ...payment, state: PaymentSessionState.AwaitingPayment },
        };
  const placed = {
    orderNumber: tracked.orderNumber,
    trackingId: tracked.trackingId,
    status: tracked.status,
    createdAt: new Date().toISOString(),
    items: tracked.items,
    subtotal: tracked.subtotal,
    deliveryCharge: tracked.deliveryCharge,
    discount: tracked.discount,
    grandTotal: tracked.grandTotal,
    codAmount: tracked.codAmount,
    taxes: tracked.taxes,
    purchaseEventId: `purchase.${tracked.trackingId}`,
    payment,
  };
  const commit = () => {
    state.placedByKey.set(key, { hash, placed });
    state.orders.push({
      key,
      body: body as unknown as Record<string, unknown>,
      trackingId: tracked.trackingId,
    });
    fixture.tracked[tracked.trackingId] = tracked;
  };
  if (next && 'drop' in next) {
    if (next.drop.placed) commit();
    request.socket.destroy();
    return;
  }
  commit();
  send(response, 201, placed);
}

// Slice 9.10: the codes the server's own refusals carry.
const REFUSAL_CODES: Record<number, string> = {
  429: 'rate_limited',
  503: 'service_unavailable',
  500: 'internal_error',
};

/** Refuses the request as the shop's fixture says, with the wait it names; false when this path isn't refused. */
function refuse(fixture: ShopFixture, path: string, response: ServerResponse): boolean {
  const refusal = fixture.refusals?.find((row) => row.path === path);
  if (!refusal) return false;
  if (refusal.retryAfter !== undefined)
    response.setHeader('retry-after', String(refusal.retryAfter));
  fail(response, refusal.status, REFUSAL_CODES[refusal.status] ?? 'internal_error');
  return true;
}

const textOf = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);
const onlyDigits = (phone: unknown) => textOf(phone).replace(/\D/g, '');
const WRONG_TRIES_LOCK = 5;
const ORDERS_PAGE = 20;
const ADDRESSES_MAX = 10;

function signedInAnswer(state: ShopState, phone: string) {
  const shopper = state.fixture.shoppers.find((row) => row.phone === phone);
  if (!shopper) throw new Error(`no shopper ${phone}`);
  const token = randomUUID();
  state.tokens.set(token, phone);
  return {
    token,
    expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    shopper: viewOf(shopper),
  };
}

function viewOf(shopper: ShopFixture['shoppers'][number]) {
  return {
    id: shopper.phone,
    name: shopper.name,
    phone: shopper.phone,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function locationOf(fixture: ShopFixture, locationId: number) {
  for (const zilla of fixture.locations.zillas) {
    const thana = zilla.thanas.find((row) => row.id === locationId);
    if (thana) return { ...thana, zillaId: zilla.id };
  }
  return null;
}

/** The shopper's side of the public API (CUS-03 to CUS-06, ORD-18), by the server's rules as far as a page shows them. */
async function shopperApi(
  state: ShopState,
  path: string,
  url: URL,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const { fixture } = state;
  const method = request.method ?? 'GET';
  const body = (method === 'POST' || method === 'PATCH' ? await readBody(request) : null) as Record<
    string,
    unknown
  > | null;
  if (path === 'code' && method === 'POST') {
    state.shopperRequests += 1;
    const refusal = fixture.nextCodes.shift();
    if (refusal) {
      fail(response, refusal.status, refusal.code);
      return;
    }
    if (fixture.shoppers.some((row) => row.phone === onlyDigits(body?.['phone']))) {
      fail(response, 409, 'conflict');
      return;
    }
    send(response, 200, {
      expiresInSeconds: 300,
      resendAfterSeconds: fixture.resendAfterSeconds,
    });
    return;
  }
  if (path === 'signup' && method === 'POST') {
    state.shopperRequests += 1;
    const code = body?.['code'];
    if (code === '000000') {
      fail(response, 422, 'validation_error', {
        fields: [{ field: 'code', problem: 'expired' }],
      });
      return;
    }
    if (code === '999999') {
      fail(response, 429, 'rate_limited');
      return;
    }
    if (code !== CODE) {
      fail(response, 422, 'validation_error', {
        fields: [{ field: 'code', problem: 'incorrect' }],
      });
      return;
    }
    const phone = onlyDigits(body?.['phone']);
    fixture.shoppers.push({
      phone,
      password: textOf(body?.['password']),
      name: textOf(body?.['name']),
      addresses: [],
      orders: [],
    });
    send(response, 201, signedInAnswer(state, phone));
    return;
  }
  if (path === 'signin' && method === 'POST') {
    state.shopperRequests += 1;
    const phone = onlyDigits(body?.['phone']);
    const tries = state.wrongTries.get(phone) ?? 0;
    if (tries >= WRONG_TRIES_LOCK) {
      fail(response, 429, 'rate_limited');
      return;
    }
    const shopper = fixture.shoppers.find((row) => row.phone === phone);
    if (!shopper || shopper.password !== body?.['password']) {
      state.wrongTries.set(phone, tries + 1);
      fail(response, 401, 'unauthenticated');
      return;
    }
    send(response, 200, signedInAnswer(state, phone));
    return;
  }
  const header = request.headers['x-shopper-token'];
  const token = typeof header === 'string' ? header : '';
  const shopper = fixture.shoppers.find((row) => row.phone === state.tokens.get(token));
  if (!shopper) {
    fail(response, 401, 'unauthenticated');
    return;
  }
  if (path === 'signout' && method === 'POST') {
    state.tokens.delete(token);
    send(response, 200, { ok: true });
    return;
  }
  if (path === 'me') {
    if (method === 'PATCH') shopper.name = textOf(body?.['name']);
    send(response, 200, viewOf(shopper));
    return;
  }
  if (path === 'password' && method === 'POST') {
    if (body?.['currentPassword'] !== shopper.password) {
      fail(response, 422, 'validation_error', {
        fields: [{ field: 'currentPassword', problem: 'incorrect' }],
      });
      return;
    }
    shopper.password = textOf(body['newPassword']);
    for (const [held, phone] of state.tokens) {
      if (phone === shopper.phone && held !== token) state.tokens.delete(held);
    }
    send(response, 200, { ok: true });
    return;
  }
  if (path === 'orders') {
    const page = Number(url.searchParams.get('page') ?? 1);
    const total = shopper.orders.length;
    send(response, 200, {
      orders: shopper.orders.slice((page - 1) * ORDERS_PAGE, page * ORDERS_PAGE),
      page,
      limit: ORDERS_PAGE,
      total,
      pages: Math.ceil(total / ORDERS_PAGE),
    });
    return;
  }
  const defaultOne = (makeDefault: unknown, id: string) => {
    if (makeDefault !== true) return;
    for (const row of shopper.addresses) row.isDefault = row.id === id;
  };
  const addresses = () => ({
    addresses: [...shopper.addresses].sort((a, b) => Number(b.isDefault) - Number(a.isDefault)),
  });
  if (path === 'addresses') {
    if (method === 'POST') {
      if (shopper.addresses.length >= ADDRESSES_MAX) {
        fail(response, 409, 'conflict');
        return;
      }
      const id = randomUUID();
      shopper.addresses.push({
        id,
        label: textOf(body?.['label']),
        location: locationOf(fixture, Number(body?.['locationId'])),
        deliveryAddress: textOf(body?.['deliveryAddress']),
        isDefault: shopper.addresses.length === 0,
      });
      defaultOne(body?.['isDefault'], id);
      send(response, 201, addresses());
      return;
    }
    send(response, 200, addresses());
    return;
  }
  const one = /^addresses\/(.+)$/.exec(path)?.[1];
  const address = shopper.addresses.find((row) => row.id === one);
  if (!address) {
    fail(response, 404, 'not_found');
    return;
  }
  if (method === 'DELETE') {
    shopper.addresses = shopper.addresses.filter((row) => row !== address);
    const [next] = shopper.addresses;
    if (address.isDefault && next) next.isDefault = true;
    send(response, 200, addresses());
    return;
  }
  address.label = textOf(body?.['label'], address.label);
  address.deliveryAddress = textOf(body?.['deliveryAddress'], address.deliveryAddress);
  if (body?.['locationId'] !== undefined) {
    address.location = locationOf(fixture, Number(body['locationId']));
  }
  defaultOne(body?.['isDefault'], address.id);
  send(response, 200, addresses());
}

function shopOfKey(request: IncomingMessage): ShopState | null {
  const bearer = /^Bearer key-(.+)$/.exec(request.headers.authorization ?? '');
  return bearer?.[1] ? (shops.get(bearer[1]) ?? null) : null;
}

/** A page of the shop's products as GET /v1/catalogue/products answers its query (and load fix 3's lists each). */
function listPage(fixture: ShopFixture, params: URLSearchParams) {
  const limit = Number(params.get('limit') ?? 24);
  const category = params.get('category');
  const picked = params.get('productIds')?.split(',') ?? null;
  // OFFERS-PLAN OF-8: one offer's products, by its link name; none for an offer not public.
  const offerName = params.get('offer');
  const offer =
    offerName === null ? null : (fixture.offers ?? []).find((each) => each.slug === offerName);
  // CCH-12: a search matches a product by its name, as the server's does at its simplest.
  const search = params.get('search')?.toLowerCase() ?? null;
  let rows = fixture.products.filter(
    (row) =>
      (search === null || row.card.name.toLowerCase().includes(search)) &&
      (offerName === null || (offer?.productIds.includes(row.card.id) ?? false)) &&
      (category === null || row.product.categoryIds.includes(category)) &&
      (params.get('inStock') !== 'true' || row.card.stockState !== StockState.Out) &&
      (params.get('onSale') !== 'true' || (row.card.bestDiscount ?? 0) > 0) &&
      (picked === null || picked.includes(row.card.id)),
  );
  // SB-9: the orders the designed home asks for; the others as listed.
  const sort = params.get('sort');
  if (sort === 'newest') {
    rows = [...rows].sort((a, b) => Date.parse(b.card.createdAt) - Date.parse(a.card.createdAt));
  } else if (sort === 'discount') {
    rows = [...rows].sort((a, b) => (b.card.bestDiscount ?? 0) - (a.card.bestDiscount ?? 0));
  } else if (sort === 'best_selling') {
    rows = [...rows].sort((a, b) => (b.card.ordered ?? 0) - (a.card.ordered ?? 0));
  }
  if (picked !== null) {
    rows = [...rows].sort((a, b) => picked.indexOf(a.card.id) - picked.indexOf(b.card.id));
  }
  // As the server does since 2026-11-25: every order lists the sold-out cards last, each part in its own order.
  const soldOut = (row: (typeof rows)[number]) => (row.card.stockState === StockState.Out ? 1 : 0);
  rows = [...rows].sort((a, b) => soldOut(a) - soldOut(b));
  // A page and where the next starts, as the server's keyset cursor does (here, the place in the list).
  const from = Number(params.get('cursor') ?? 0);
  const end = from + limit;
  return {
    products: rows.slice(from, end).map((row) => row.card),
    nextCursor: end < rows.length ? String(end) : null,
  };
}

async function publicApi(
  state: ShopState,
  url: URL,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const { fixture } = state;
  const path = url.pathname;
  if (refuse(fixture, path, response)) return;
  if (typeof request.headers['x-lytro-preview'] === 'string') {
    state.previewCalls = [...(state.previewCalls ?? []), path];
  }
  // ONBOARDING-FLOW-DESIGN §7.2: the storefront trades the dashboard's link, then asks on each request what it opens.
  if (path === '/v1/shop/preview') {
    if (fixture.samples === undefined) {
      fail(response, 404, 'not_found');
      return;
    }
    if (request.method === 'POST') {
      const { link } = (await readBody(request)) as { link?: string };
      if (link !== GOOD_SAMPLE_LINK) {
        fail(response, 404, 'not_found');
        return;
      }
      send(response, 200, {
        token: sampleTokenOf(fixture.slug),
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      });
      return;
    }
    if (request.headers['x-lytro-preview'] !== sampleTokenOf(fixture.slug)) {
      fail(response, 404, 'not_found');
      return;
    }
    send(response, 200, { samples: fixture.samples });
    return;
  }
  const shopperPath = /^\/v1\/shopper\/(.+)$/.exec(path)?.[1];
  if (shopperPath) {
    await shopperApi(state, shopperPath, url, request, response);
    return;
  }
  if (path === '/v1/shop') {
    // SB-12: the draft through a preview link; an ended one is not found.
    const preview = url.searchParams.get('preview');
    if (preview !== null) {
      if (preview !== GOOD_PREVIEW || !fixture.draft) {
        fail(response, 404, 'not_found');
        return;
      }
      send(response, 200, { ...fixture.info, design: { ...fixture.draft, preview: true } });
      return;
    }
    send(response, 200, fixture.info);
    return;
  }
  // MO-1: a shopper's browser event for the server to copy to the shop's pixel, kept for a test to read.
  if (path === '/v1/shop/meta-events' && request.method === 'POST') {
    const header = (name: string): string | null => {
      const value = request.headers[name];
      return typeof value === 'string' ? value : null;
    };
    (state.metaEvents ??= []).push({
      body: await readBody(request),
      userAgent: header('x-lytro-shopper-ua'),
      page: header('x-lytro-page'),
    });
    send(response, 200, { ok: true });
    return;
  }
  // CS-11: an opening of a shop Lytro created, counted as the server does (only while it counts them).
  // VISIT-COUNTER-PLAN VC-1: a page view, kept as told; a good link marker answers "self".
  if (path === '/v1/shop/visits' && request.method === 'POST') {
    const body = (await readBody(request)) as Record<string, unknown>;
    state.visits = [...(state.visits ?? []), body];
    const self = body['marker'] === GOOD_MARKER;
    send(response, 200, { counted: !self, self });
    return;
  }
  // MORE-ORDERS-PLAN MO-4: an order form as the shopper left it, kept as told.
  if (path === '/v1/shop/order-drafts' && request.method === 'POST') {
    const body = (await readBody(request)) as Record<string, unknown>;
    state.drafts = [...(state.drafts ?? []), body];
    send(response, 200, { ok: true });
    return;
  }
  if (path === '/v1/shop/opened' && request.method === 'POST') {
    if (fixture.info.countsOpens === true) state.opens = (state.opens ?? 0) + 1;
    send(response, 200, { ok: true });
    return;
  }
  if (path === '/v1/catalogue/categories') {
    send(response, 200, { categories: fixture.categories });
    return;
  }
  if (path === '/v1/locations') {
    send(response, 200, fixture.locations);
    return;
  }
  if (path === '/v1/catalogue/products') {
    state.listRequests.push(url.search);
    send(response, 200, listPage(fixture, url.searchParams));
    return;
  }
  // Load fix 3: the storefront's own call for every list a page draws, each a list's query string; recorded as the
  // single lists are, so a test reads what was asked either way.
  if (path === '/v1/catalogue/lists' && request.method === 'POST') {
    const { queries } = (await readBody(request)) as { queries: string[] };
    const lists = queries.map((query) => {
      state.listRequests.push(query === '' ? '' : `?${query}`);
      return { page: listPage(fixture, new URLSearchParams(query)) };
    });
    send(response, 200, { lists });
    return;
  }
  // OFFERS-PLAN OF-8, OF-12: a running or ended offer by its link name.
  const offered = /^\/v1\/catalogue\/offers\/(.+)$/.exec(path);
  if (offered?.[1]) {
    const slug = decodeURIComponent(offered[1]);
    const found = (fixture.offers ?? []).find((each) => each.slug === slug);
    if (!found) {
      fail(response, 404, 'not_found');
      return;
    }
    send(response, 200, {
      name: found.name,
      slug: found.slug,
      state: found.state,
      cut: found.cut,
      products: found.products,
      // QUANTITY-DISCOUNT-DESIGN OD-1, OD-8, OD-9.
      endsAt: found.endsAt ?? null,
      minOrder: found.minOrder ?? null,
      wholeShop: found.wholeShop ?? false,
    });
    return;
  }
  const product = /^\/v1\/catalogue\/products\/(.+)$/.exec(path);
  if (product?.[1]) {
    // As the API: by the product's ID, or a slug from a link made before, current or old.
    const link = decodeURIComponent(product[1]);
    const current = fixture.moved[link] ?? link;
    const row =
      fixture.products.find((each) => each.product.id === link) ??
      fixture.products.find((each) => each.product.slug === current);
    if (!row) {
      fail(response, 404, 'not_found');
      return;
    }
    send(response, 200, row.product);
    return;
  }
  if (path === '/v1/payment-methods') {
    send(response, 200, { methods: fixture.paymentMethods });
    return;
  }
  if (path === '/v1/delivery-estimate' && request.method === 'POST') {
    const body = (await readBody(request)) as Parameters<typeof estimate>[1];
    // §7.2: a preview's samples priced as any product, by the same rule.
    send(response, 200, estimate(withSamples(fixture, previewSet(state, request)), body));
    return;
  }
  if (path === '/v1/orders' && request.method === 'POST') {
    const body = (await readBody(request)) as OrderBody;
    const set = previewSet(state, request);
    if (set === null) place(state, request, response, body);
    else placeInPreview(state, set, request, response, body);
    return;
  }
  const tracking = /^\/v1\/track\/(.+)$/.exec(path);
  if (tracking?.[1]) {
    const order = fixture.tracked[decodeURIComponent(tracking[1])];
    if (!order) {
      fail(response, 404, 'not_found');
      return;
    }
    send(response, 200, order);
    return;
  }
  fail(response, 404, 'not_found');
}

async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const url = new URL(request.url ?? '/', `http://localhost:${String(MOCK_PORT)}`);
  const path = url.pathname;
  // SFT-07: where an order's advance is paid, the payment page's own host in production.
  if (path.startsWith('/__pay/')) {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end('<!doctype html><title>The payment page</title><h1>The payment page</h1>');
    return;
  }
  if (path.startsWith('/__photos/')) {
    const file = basename(decodeURIComponent(path.slice('/__photos/'.length)));
    try {
      const body = await readFile(resolve(BUILDER_PHOTOS, file));
      response.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'max-age=3600' });
      response.end(body);
    } catch {
      fail(response, 404, 'not_found');
    }
    return;
  }
  if (path === '/__shop' && request.method === 'POST') {
    const fixture = (await readBody(request)) as ShopFixture;
    shops.set(fixture.slug, {
      fixture,
      orders: [],
      placedByKey: new Map(),
      orderRequests: 0,
      listRequests: [],
      tokens: new Map(),
      wrongTries: new Map(),
      shopperRequests: 0,
    });
    send(response, 201, { slug: fixture.slug });
    return;
  }
  // Slice 9.10: what the shop's server refuses from now on, an empty list lifting every refusal.
  const refusals = /^\/__refusals\/(.+)$/.exec(path);
  if (refusals?.[1] && request.method === 'POST') {
    const state = shops.get(refusals[1]);
    if (state) state.fixture.refusals = (await readBody(request)) as Refusal[];
    send(response, state ? 200 : 404, { slug: refusals[1] });
    return;
  }
  const orders = /^\/__orders\/(.+)$/.exec(path);
  if (orders?.[1]) {
    const state = shops.get(orders[1]);
    send(response, 200, {
      orders: state?.orders ?? [],
      listRequests: state?.listRequests ?? [],
      requests: state?.orderRequests ?? 0,
      shopperRequests: state?.shopperRequests ?? 0,
      shoppers: state?.fixture.shoppers ?? [],
      opens: state?.opens ?? 0,
      sampleOrders: state?.sampleOrders ?? 0,
      previewCalls: state?.previewCalls ?? [],
      metaEvents: state?.metaEvents ?? [],
      visits: state?.visits ?? [],
      drafts: state?.drafts ?? [],
    });
    return;
  }
  // SHOP-LINK-CHANGE-DESIGN SLC-14: the shop with this tracking code among those that once had the host's link.
  if (path === '/api/v1/internal/storefront/moved-order') {
    const label = (url.searchParams.get('host') ?? '').split('.')[0] ?? '';
    const code = (url.searchParams.get('trackingId') ?? '').toUpperCase();
    const holder = [...shops.values()].find(
      (each) => each.fixture.formerLinks?.includes(label) === true && code in each.fixture.tracked,
    );
    send(response, 200, {
      origin: holder ? `http://${holder.fixture.slug}.localhost:${String(STOREFRONT_PORT)}` : null,
    });
    return;
  }
  if (path === '/api/v1/internal/storefront/context') {
    const host = url.searchParams.get('host') ?? '';
    const label = host.split('.')[0] ?? '';
    // SLC-3: an old link still working names its shop, whose current link is the main address.
    const leading = [...shops.values()].find(
      (each) => each.fixture.oldLinks?.includes(label) === true,
    );
    const state = shops.get(label) ?? leading;
    if (!state) {
      send(response, 200, { outcome: 'not_found', shop: null });
      return;
    }
    if (state.fixture.outcome === 'closed') {
      send(response, 200, { outcome: 'closed', shop: null });
      return;
    }
    const origin = `http://${state.fixture.slug}.localhost:${String(STOREFRONT_PORT)}`;
    send(response, 200, {
      outcome: 'open',
      shop: {
        slug: state.fixture.slug,
        storefrontEnabled: state.fixture.storefrontEnabled,
        key: `key-${state.fixture.slug}`,
        origin,
        mainHost: state === leading ? `${state.fixture.slug}.localhost` : null,
        publicOrigin: origin,
        oldLink: state === leading,
      },
      savingPaused: state.fixture.savingPaused ?? false,
    });
    return;
  }
  const state = shopOfKey(request);
  if (!state) {
    fail(response, 401, 'unauthenticated');
    return;
  }
  return publicApi(state, url, request, response);
}

export function startMockServer(): Promise<Server> {
  const server = createServer((request, response) => {
    handle(request, response).catch((error: unknown) => {
      console.error(error);
      fail(response, 500, 'internal_error');
    });
  });
  return new Promise((resolve) => {
    server.listen(MOCK_PORT, '127.0.0.1', () => {
      resolve(server);
    });
  });
}
