import { creditsOf } from '@lytronix/validators';
import type { OrderFixture, OrdersFixture } from './orders';
import type { TeamFixture } from './team';

// OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22): what the server answers past a plan's limits, as the
// contract has it -- the month's orders and the locked ones (GET /over-quota), an order unlocked for its credits, every
// locked order at once, the switches, and the sheets a product, an upload outside a product and a staff member past the
// plan ask with (402 with the figures in credits; the yes resent with `overLimit`). The credits are the summary's, taken
// as each charge is.

/** A product saved past the plan (402 `OverLimitPayment`), its figures in whole credits. */
export interface ProductSheetFixture {
  /** The plan's products when this one is past them; null when only its photos are past the storage. */
  products: number | null;
  product: number;
  storageMb: number;
  storage: number;
  limitMb: number | null;
}

/** One of the shop's files on "বড় ফাইলগুলো", the biggest first. */
export interface BiggestFileFixture {
  id: string;
  kind: 'image' | 'video';
  /** The sample photo it shows (docs/brand/sample-photos/builder). */
  photo: string;
  mb: number;
  uses: Partial<{ products: number; videos: number; categories: number; logo: boolean }>;
  /** OQ-D9: what it shows on by name -- a product, and which of its photos (from 1); none for the logo. */
  usedBy?: { name: string; photo: number | null };
}

export interface OverQuotaFixture {
  /** The plan's orders a month (a trial's whole life); null is unlimited. */
  quota: number | null;
  /** Orders received this cycle. */
  received: number;
  trial?: boolean;
  /** The credits, in taka. */
  credits: string;
  autoUnlock?: boolean;
  autoPayStorage?: boolean;
  /** Whether this person may spend them (the owner, or staff with the balance to manage). */
  canPay?: boolean;
  /** A product saved past the plan's products or storage asks with these. */
  product?: ProductSheetFixture | null;
  /** An upload outside a product past the storage: the plan's MB and what the file takes. */
  upload?: { limitMb: number; mb: number } | null;
  /** The biggest files, for "বড় ফাইলগুলো". */
  files?: BiggestFileFixture[];
}

/** Taka a figure in credits stands for: one unlock, a product, an MB, a staff seat past the plan (the console's rates). */
export const OVER_QUOTA_RATES = { unlock: '10.00', product: '2.50', mb: '0.50', seat: '49.00' };

const SEAT = creditsOf(OVER_QUOTA_RATES.seat);
const MB_CREDITS = creditsOf(OVER_QUOTA_RATES.mb);

/** The drawn Basic shop: 5 orders a month, 7 received, 4,350 credits (the sketch's `oq-*`). */
export function basicMonth(given: Partial<OverQuotaFixture> = {}): OverQuotaFixture {
  return { quota: 5, received: 7, credits: '43.50', canPay: true, ...given };
}

/** A shop well within its month: nothing locked, nothing shown. */
export function withinQuota(credits: string, trial: boolean, canPay: boolean): OverQuotaFixture {
  return { quota: trial ? 5 : 300, received: 3, trial, credits, canPay };
}

/** The sketch's `oq-orders` day: a Basic shop's 5th to 7th orders today, the 6th and 7th past its 5 and locked. */
export function lockedDay(day: OrdersFixture): OrdersFixture {
  for (const order of day.orders) {
    order.number = order.number
      .replace('261031-0047', '261031-0007')
      .replace('261031-0046', '261031-0006')
      .replace('261031-0045', '261031-0005');
    if (order.id === 'o-47' || order.id === 'o-46') order.lock = 'quota';
  }
  return day;
}

function locked(orders: OrdersFixture): OrderFixture[] {
  return orders.orders.filter((order) => order.lock === 'quota' && order.status !== 'cancelled');
}

/** GET /over-quota, as the server reads the shop now. */
export function overQuotaView(fixture: OverQuotaFixture, orders: OrdersFixture): unknown {
  return {
    orders: {
      quota: fixture.quota,
      received: fixture.received,
      locked: locked(orders).length,
      trial: fixture.trial ?? false,
      cycleEnd: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString(),
    },
    rates: OVER_QUOTA_RATES,
    credits: fixture.credits,
    autoUnlock: fixture.autoUnlock ?? false,
    autoPayStorage: fixture.autoPayStorage ?? false,
    canPay: fixture.canPay ?? true,
  };
}

/** A refusal as the mock sends it. */
export interface OverQuotaRefusal {
  status: number;
  code: string;
  message: string;
  details: Record<string, unknown>;
}

type Said =
  | { data: unknown }
  | { refused: OverQuotaRefusal }
  /** Charged: the write itself goes on to its own handler. */
  | { pass: true }
  | undefined;

const MB = 1024 * 1024;

/** The credits left once a charge in whole credits is taken. */
function take(fixture: OverQuotaFixture, count: number): void {
  fixture.credits = ((creditsOf(fixture.credits) - count) / 100).toFixed(2);
}

/** The yes a write carries: the credits the sheet showed. */
function yesOf(body: Record<string, unknown> | null): number | null {
  const sent = body?.overLimit;
  if (typeof sent !== 'object' || sent === null) return null;
  const credits = (sent as { credits?: unknown }).credits;
  return typeof credits === 'number' ? credits : null;
}

/**
 * A charge past a limit as the server makes it: staff who may not spend refused (403), no yes asked with the figures
 * (402), a yes for less refused as changed (409), credits short refused (429), else taken and the write goes on.
 */
function charge(
  fixture: OverQuotaFixture,
  body: Record<string, unknown> | null,
  total: number,
  asked: Record<string, unknown>,
  keys: {
    ask: string;
    owner: string;
    limit?: Record<string, unknown>;
    /** The owner, 2026-12-25: what a trial's refusal says instead (it takes a plan, no credits; staff the same). */
    trial?: Record<string, unknown>;
  },
): Said {
  if (fixture.trial && keys.trial) {
    return {
      refused: {
        status: 402,
        code: 'plan_limit_reached',
        message: 'TrialLimitReached',
        details: { trial: true, ...keys.trial },
      },
    };
  }
  if (fixture.canPay === false) {
    return {
      refused: { status: 403, code: 'forbidden', message: keys.owner, details: keys.limit ?? {} },
    };
  }
  const balance = creditsOf(fixture.credits);
  const yes = yesOf(body);
  if (yes === null) {
    return {
      refused: {
        status: 402,
        code: 'plan_limit_reached',
        message: keys.ask,
        details: { ...asked, balance },
      },
    };
  }
  if (yes < total) {
    return {
      refused: {
        status: 409,
        code: 'conflict',
        message: 'OverLimitAmountChanged',
        details: { ...asked, balance },
      },
    };
  }
  if (balance < total) {
    return {
      refused: {
        status: 429,
        code: 'quota_exceeded',
        message: 'Not enough credits.',
        details: { balance: fixture.credits, needed: (total / 100).toFixed(2) },
      },
    };
  }
  take(fixture, total);
  return { pass: true };
}

/**
 * The over-quota routes and the limits' sheets, or undefined for any other request. `teamFull` says whether the plan's
 * seats are all in use, as Team's own mock counts them.
 */
export function overQuotaAnswer(
  method: string,
  path: string,
  body: Record<string, unknown> | null,
  fixture: OverQuotaFixture,
  orders: OrdersFixture,
  team: TeamFixture,
  teamFull: boolean,
  detailOf: (order: OrderFixture) => unknown,
): Said {
  if (method === 'GET' && path === '/over-quota') return { data: overQuotaView(fixture, orders) };
  if (method === 'PUT' && path === '/over-quota/settings') {
    if (fixture.canPay === false) {
      return {
        refused: { status: 403, code: 'forbidden', message: 'OrderUnlockOwnerOnly', details: {} },
      };
    }
    if (typeof body?.autoUnlock === 'boolean') fixture.autoUnlock = body.autoUnlock;
    if (typeof body?.autoPayStorage === 'boolean') fixture.autoPayStorage = body.autoPayStorage;
    return { data: overQuotaView(fixture, orders) };
  }
  const rate = creditsOf(OVER_QUOTA_RATES.unlock);
  const unlocking = /^\/orders\/([^/]+)\/unlock$/.exec(path);
  if (method === 'POST' && unlocking) {
    const order = orders.orders.find((each) => each.id === unlocking[1]);
    if (!order || order.lock !== 'quota') return undefined;
    if (fixture.trial) {
      return {
        refused: { status: 409, code: 'conflict', message: 'TrialOrderLocked', details: {} },
      };
    }
    const said = charge(
      fixture,
      { overLimit: { credits: rate } },
      rate,
      {},
      {
        ask: 'OrderUnlock',
        owner: 'OrderUnlockOwnerOnly',
      },
    );
    if (said && 'refused' in said) return said;
    order.lock = null;
    return { data: detailOf(order) };
  }
  if (method === 'POST' && path === '/orders/unlock-all') {
    const waiting = locked(orders);
    const total = rate * waiting.length;
    const said = charge(
      fixture,
      { overLimit: { credits: Number(body?.credits ?? 0) } },
      total,
      {},
      {
        ask: 'OrderUnlock',
        owner: 'OrderUnlockOwnerOnly',
      },
    );
    if (said && 'refused' in said) return said;
    for (const order of waiting) order.lock = null;
    return { data: { unlocked: waiting.length, charged: (total / 100).toFixed(2) } };
  }
  if (method === 'GET' && path === '/media/biggest') {
    return { data: { media: (fixture.files ?? []).map(fileView) } };
  }
  const removing = /^\/media\/([^/]+)$/.exec(path);
  if (method === 'DELETE' && removing && fixture.files?.some((each) => each.id === removing[1])) {
    fixture.files = fixture.files.filter((each) => each.id !== removing[1]);
    return { data: { ok: true } };
  }
  // OQ-P1, OQ-P8, OQ-P9: a product, its copy, or an edit's new photos past the plan.
  const sheet = fixture.product;
  const copying = /^\/products\/[^/]+\/duplicate$/.test(path);
  const photos = /^\/products\/[^/]+\/(images|video)$/.test(path);
  if (
    sheet &&
    ((method === 'POST' && (path === '/products' || copying)) || (method === 'PUT' && photos))
  ) {
    const editing = method === 'PUT';
    const asked = {
      products: editing ? null : sheet.products,
      product: editing || sheet.products === null ? 0 : sheet.product,
      storageMb: sheet.storageMb,
      storage: sheet.storage,
      limitMb: sheet.limitMb,
    };
    const total = asked.product + asked.storage;
    if (total === 0) return undefined;
    const said = charge(
      fixture,
      body,
      total,
      { ...asked, total },
      {
        ask: 'OverLimitPayment',
        owner: asked.products === null ? 'StorageOverLimitOwnerOnly' : 'ProductOverLimitOwnerOnly',
        limit:
          asked.products === null
            ? { limit: 'storage' }
            : { limit: 'products', products: asked.products },
        trial:
          asked.products === null
            ? { limit: 'storage', metric: 'storage', storage_mb: asked.limitMb }
            : { limit: 'products', metric: 'products', products: asked.products },
      },
    );
    if (said && 'pass' in said) fixture.product = null;
    return said;
  }
  // OQ-S4: an upload outside a product (a category's picture, a swatch, a size chart, the logo) past the storage.
  const upload = fixture.upload;
  const purpose = body?.purpose;
  if (
    upload &&
    method === 'POST' &&
    path === '/media/uploads' &&
    // A trial's product photos past its storage are refused at upload too (the owner, 2026-12-25).
    (fixture.trial || (purpose !== 'product_image' && purpose !== 'product_video'))
  ) {
    const mb = Math.max(upload.mb, Math.ceil(Number(body?.bytes ?? 0) / MB));
    const total = mb * MB_CREDITS;
    if (!fixture.trial && fixture.autoPayStorage && creditsOf(fixture.credits) >= total) {
      take(fixture, total);
      return { pass: true };
    }
    const said = charge(
      fixture,
      body,
      total,
      { metric: 'storage', storage_mb: upload.limitMb, mb, credits: total },
      {
        ask: 'StorageOverPayment',
        owner: 'StorageOverLimitOwnerOnly',
        limit: { limit: 'storage' },
        trial: { limit: 'storage', metric: 'storage', storage_mb: upload.limitMb },
      },
    );
    if (said && 'pass' in said) fixture.upload = null;
    return said;
  }
  // Decision 22: a staff member added, or one reactivated, past the plan's seats.
  const reactivating = /^\/staff\/([^/]+)$/.exec(path);
  const member = reactivating ? team.staff.find((each) => each.id === reactivating[1]) : undefined;
  const adding =
    (method === 'POST' && path === '/staff') ||
    (method === 'PATCH' && member !== undefined && !member.active && body?.active === true);
  if (adding && teamFull) {
    return charge(
      fixture,
      body,
      SEAT,
      { credits: SEAT },
      {
        ask: 'SeatOverPayment',
        owner: 'SeatOverLimitOwnerOnly',
        limit: { limit: 'staff' },
        trial: { limit: 'staff', metric: 'seats', seats: team.seats },
      },
    );
  }
  return undefined;
}

function fileView(file: BiggestFileFixture): unknown {
  const url = `/__builder/${file.photo}.jpg`;
  return {
    id: file.id,
    kind: file.kind,
    status: 'ready',
    purpose: file.kind === 'video' ? 'product_video' : file.uses.logo ? 'logo' : 'product_image',
    width: 1600,
    height: 1600,
    durationMs: file.kind === 'video' ? 42_000 : null,
    bytes: Math.round(file.mb * MB),
    urls: { main: url, thumbnail: url },
    failure: null,
    createdAt: new Date().toISOString(),
    uses: {
      products: file.uses.products ?? 0,
      videos: file.uses.videos ?? 0,
      categories: file.uses.categories ?? 0,
      swatches: 0,
      sizeCharts: 0,
      logo: file.uses.logo ?? false,
      brand: false,
      pastOrders: 0,
    },
    usedBy: file.usedBy ?? null,
  };
}

/** The sketch's `oq-files`: two videos, three photos and the logo, 80 MB in all. */
export function drawnFiles(): BiggestFileFixture[] {
  return [
    {
      id: 'f-1',
      kind: 'video',
      photo: 'fashion-4',
      mb: 21.4,
      uses: { videos: 1 },
      usedBy: { name: 'কটন পাঞ্জাবি', photo: null },
    },
    {
      id: 'f-2',
      kind: 'video',
      photo: 'fashion-6',
      mb: 16.2,
      uses: { videos: 1 },
      usedBy: { name: 'জামদানি শাড়ি', photo: null },
    },
    {
      id: 'f-3',
      kind: 'image',
      photo: 'fashion-5',
      mb: 6.4,
      uses: { products: 1 },
      usedBy: { name: 'চিকনকারি কুর্তি', photo: 1 },
    },
    {
      id: 'f-4',
      kind: 'image',
      photo: 'fashion-1',
      mb: 5.9,
      uses: { products: 1 },
      usedBy: { name: 'পোলো শার্ট', photo: 3 },
    },
    {
      id: 'f-5',
      kind: 'image',
      photo: 'fashion-3',
      mb: 5.1,
      uses: { products: 1 },
      usedBy: { name: 'প্রিন্টেড শার্ট', photo: 1 },
    },
    { id: 'f-6', kind: 'image', photo: 'fashion-2', mb: 0.4, uses: { logo: true } },
  ];
}
