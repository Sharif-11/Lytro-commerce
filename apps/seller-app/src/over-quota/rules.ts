import { ApiClientError } from '@lytronix/api-client';
import { creditsOf, type PlanOverLimit } from '@lytronix/validators/common';
import { credits, genitive } from '../billing/rules';
import { taka } from '../hub/rules';
import { currentLanguage } from '../i18n';
import type { BiggestFile, LimitSheet, LockReason, OverQuotaView } from './model';
import { ow } from './words';

// OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22): how the app's screens read past a plan's limits. The
// figures and the rules are the server's and @lytronix/validators' (overLimitFee, overLimitPayment: one definition);
// here only how a screen words and lays them out. Every figure is final: no rounding talk, no formula.

/** OQ-2: an order locked past the plan's orders a month or a trial's total; one unlock opens it (OQ-3). */
export function quotaLocked(order: { access: string; lockReason?: LockReason | null }): boolean {
  return order.access === 'locked' && order.lockReason === 'quota';
}

/** Whole credits as taka, for `credits()` (a refusal's figures are credits; the words take taka). */
export function takaOfCredits(count: number): string {
  return (count / 100).toFixed(2);
}

/** Whole credits as every line shows them: "1,000 ক্রেডিট". */
export function creditsWord(count: number): string {
  return credits(takaOfCredits(count));
}

/** Whole credits as a figure alone, Latin digits with commas: "4,350". */
export function creditsFigure(amount: string | number): string {
  return creditsOf(amount).toLocaleString('en-US');
}

const whole = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** The sheet a refusal asks for (402 past a limit, 409 when the yes now costs more), or null for another refusal. */
export function limitSheetOf(error: unknown): LimitSheet | null {
  if (!(error instanceof ApiClientError)) return null;
  if (error.code !== 'plan_limit_reached' && error.code !== 'conflict') return null;
  const details = error.details;
  const balance = whole(details.balance);
  if (balance === null) return null;
  const total = whole(details.total);
  if (total !== null) {
    return {
      kind: 'product',
      products: whole(details.products),
      product: whole(details.product) ?? 0,
      storageMb: whole(details.storageMb) ?? 0,
      storage: whole(details.storage) ?? 0,
      limitMb: whole(details.limitMb),
      total,
      balance,
    };
  }
  const charge = whole(details.credits);
  if (charge === null) return null;
  const mb = whole(details.mb);
  if (details.metric === 'storage' || mb !== null)
    return {
      kind: 'storage',
      limitMb: whole(details.storage_mb),
      mb: mb ?? 0,
      total: charge,
      balance,
    };
  return { kind: 'seat', total: charge, balance };
}

/** The credits a sheet's figures leave short of its total; 0 when they cover it. */
export function shortBy(sheet: LimitSheet): number {
  return Math.max(0, sheet.total - sheet.balance);
}

/** What a charge that fell short says the credits are now, in whole credits (its details carry taka). */
export function balanceAfterShort(error: unknown): number | null {
  if (!(error instanceof ApiClientError) || error.code !== 'quota_exceeded') return null;
  const balance = error.details.balance;
  return typeof balance === 'string' || typeof balance === 'number' ? creditsOf(balance) : null;
}

/** OQ-15, OQ-P6: refused for want of the right to spend the shop's credits (staff without billing). */
export function ownerOnly(error: unknown): boolean {
  return error instanceof ApiClientError && error.code === 'forbidden';
}

/**
 * OQ-P3 (and the seat's and the storage's): which limit an owner-only refusal was for (its `details.limit`), with the
 * plan's products for a product; null for another refusal, or one from a server that names none.
 */
export function ownerOnlyOf(
  error: unknown,
): { kind: LimitSheet['kind']; products: number | null } | null {
  if (!(error instanceof ApiClientError) || error.code !== 'forbidden') return null;
  const limit = error.details.limit;
  const kind =
    limit === 'products'
      ? 'product'
      : limit === 'storage'
        ? 'storage'
        : limit === 'staff'
          ? 'seat'
          : null;
  return kind === null ? null : { kind, products: whole(error.details.products) };
}

/**
 * OQ-P5, OQ-S4, OQ-ST3 (the owner, 2026-12-25; §3a): a trial past its products, storage or seats is refused with no
 * credits to offer (402 `plan_limit_reached`, `details.trial`), its limit and the trial's figure; null for another refusal.
 */
export function trialLimitOf(
  error: unknown,
): { kind: LimitSheet['kind']; count: number | null } | null {
  if (!(error instanceof ApiClientError) || error.code !== 'plan_limit_reached') return null;
  const details = error.details;
  if (details.trial !== true) return null;
  switch (details.limit) {
    case 'products':
      return { kind: 'product', count: whole(details.products) };
    case 'storage':
      return { kind: 'storage', count: whole(details.storage_mb) };
    case 'staff':
      return { kind: 'seat', count: whole(details.seats) };
    default:
      return null;
  }
}

/** A trial's sheet (one way out, "প্ল্যান নিন"): its title, and for a product that what was typed stays. */
export function trialSheetOf(trial: { kind: LimitSheet['kind']; count: number | null }): {
  title: string;
  sub: string | null;
} {
  switch (trial.kind) {
    case 'product':
      return {
        title: trial.count === null ? ow('tpFullAny') : ow('tpFull', { count: trial.count }),
        sub: ow('tpKeep'),
      };
    case 'storage':
      return {
        title: trial.count === null ? ow('tsFullAny') : ow('tsFull', { mb: trial.count }),
        sub: null,
      };
    case 'seat':
      return { title: ow('tstFull'), sub: null };
  }
}

// ---- A locked order (OQ-02, OQ-05, OQ-06) ----

/**
 * What a locked order's card offers: a trial only "প্ল্যান নিন" (OQ-5); staff who may not spend the credits are told
 * who can (OQ-15); short of credits the top-up leads (the unlock greyed); else the unlock, upgrade and top-up.
 */
export type LockWay = 'trial' | 'staff' | 'short' | 'pay';

export function lockWayOf(
  view: Pick<OverQuotaView, 'orders' | 'canPay' | 'rates' | 'credits'>,
): LockWay {
  if (view.orders.trial) return 'trial';
  if (!view.canPay) return 'staff';
  return creditsOf(view.credits) < creditsOf(view.rates.unlock) ? 'short' : 'pay';
}

/** The card's line: this month's orders, or the trial's, used up. */
export function lockLine(view: Pick<OverQuotaView, 'orders'>): string {
  const count = view.orders.quota ?? view.orders.received;
  return ow(view.orders.trial ? 'trialBody' : 'body', { count });
}

/** "1,000 ক্রেডিট দিয়ে অর্ডার আনলক করুন"; with `count`, all of them: "2,000 ক্রেডিট দিয়ে সব অর্ডার আনলক করুন". */
export function unlockLabel(rate: string, count?: number): string {
  if (count === undefined) return ow('unlock', { credits: credits(rate) });
  return ow('unlockAll', { credits: credits(Number(rate) * count) });
}

/** OQ-03: what one unlock (or `count` of them) takes, what there is, and what stays after. */
export function unlockAsk(
  rate: string,
  have: string,
  count = 1,
): { title: string; take: string; have: string; left: string; enough: boolean } {
  const take = creditsOf(rate) * count;
  const held = creditsOf(have);
  return {
    title: count === 1 ? ow('askOne') : ow('askAll', { count }),
    take: creditsWord(take),
    have: creditsWord(held),
    left: creditsWord(Math.max(0, held - take)),
    enough: held >= take,
  };
}

/** OQ-01, OQ-08: the line over the list, in its pieces (the bold count, the words, the bold link); null with none. */
export function listTopOf(
  view: Pick<OverQuotaView, 'orders' | 'canPay'>,
): { lead: string; words: string; link: string | null } | null {
  if (view.orders.locked === 0) return null;
  const count = view.orders.quota ?? view.orders.received;
  const trial = view.orders.trial;
  return {
    lead: ow('topLocked', { count: view.orders.locked }),
    words: ` · ${ow(trial ? 'topTrial' : 'topMonth', { count })} `,
    link: !view.canPay ? null : trial ? ow('topPlan') : ow('topAll'),
  };
}

/** OQ-04: Home's card once anything is locked: its title, and what it offers (as the order's card). */
export function homeCardOf(
  view: OverQuotaView,
): { title: string; body: string; way: LockWay; unlockAll: string } | null {
  if (view.orders.locked === 0) return null;
  const count = view.orders.quota ?? view.orders.received;
  const way = view.orders.trial
    ? 'trial'
    : !view.canPay
      ? 'staff'
      : creditsOf(view.credits) < creditsOf(view.rates.unlock) * view.orders.locked
        ? 'short'
        : 'pay';
  return {
    title: ow(view.orders.trial ? 'homeTrialTitle' : 'homeTitle', {
      count,
      locked: view.orders.locked,
    }),
    body: way === 'staff' ? ow('staffHome') : ow('homeBody'),
    way,
    unlockAll: unlockLabel(view.rates.unlock, view.orders.locked),
  };
}

// ---- A limit's sheet (OQ-P1…OQ-P4, OQ-S1, OQ-ST1, OQ-ST2) ----

/** A sheet's line: its words, its figure, bold for the total. */
export interface SheetRow {
  k: string;
  v: string;
  bold?: boolean;
}

/** What a limit's sheet shows, from its figures; `edit` is a product being changed (OQ-P4: its photos alone). */
export interface SheetView {
  title: string;
  rows: SheetRow[];
  /** The repeat line: every product, storage and seat sheet (decision 14, 22). */
  repeat: boolean;
  /** Short of credits: what more it needs (the top-up then leads); null when the credits cover it. */
  short: string | null;
  /** The credits button, with its open padlock. */
  use: string;
  /** The add-ons that apply (OQ-P8, OQ-S4): +500 products, +1,024 MB. Never for seats (decision 22). */
  addons: { products: boolean; storage: boolean };
  /** OQ-S4: the ask-once switch, on a storage sheet outside a product. */
  askOnce: boolean;
}

export function sheetViewOf(sheet: LimitSheet, edit = false): SheetView {
  const short = shortBy(sheet);
  const have: SheetRow = { k: ow('have'), v: creditsWord(sheet.balance) };
  switch (sheet.kind) {
    case 'product': {
      const rows: SheetRow[] = [];
      if (sheet.products !== null) rows.push({ k: ow('pProduct'), v: creditsWord(sheet.product) });
      if (sheet.storageMb > 0)
        rows.push({ k: ow('pPhotos', { mb: sheet.storageMb }), v: creditsWord(sheet.storage) });
      rows.push({ k: ow('pTotal'), v: creditsWord(sheet.total), bold: true }, have);
      return {
        title:
          sheet.products !== null
            ? ow('pFull', { count: sheet.products })
            : sheet.limitMb !== null
              ? ow('sFull', { mb: sheet.limitMb })
              : ow('sFullAny'),
        rows,
        repeat: true,
        short: short > 0 ? ow(edit ? 'eShort' : 'pShort', { credits: creditsWord(short) }) : null,
        use: ow(edit ? 'eSave' : 'pAdd', { credits: creditsWord(sheet.total) }),
        addons: { products: sheet.products !== null, storage: sheet.storageMb > 0 },
        askOnce: false,
      };
    }
    case 'storage':
      return {
        title: sheet.limitMb !== null ? ow('sFull', { mb: sheet.limitMb }) : ow('sFullAny'),
        rows: [{ k: ow('pPhotos', { mb: sheet.mb }), v: creditsWord(sheet.total) }, have],
        repeat: true,
        short: short > 0 ? ow('sShort', { credits: creditsWord(short) }) : null,
        use: ow('sGo', { credits: creditsWord(sheet.total) }),
        addons: { products: false, storage: true },
        askOnce: true,
      };
    case 'seat':
      return {
        title: ow('stFull'),
        rows: [{ k: ow('stSeat'), v: creditsWord(sheet.total) }, have],
        repeat: true,
        short: short > 0 ? ow('pShort', { credits: creditsWord(short) }) : null,
        use: ow('stAdd', { credits: creditsWord(sheet.total) }),
        addons: { products: false, storage: false },
        askOnce: false,
      };
  }
}

/** OQ-P3 (and the seat's and storage's): staff who may not spend the credits see who can; the title as the sheet's. */
export function ownerOnlyView(
  kind: LimitSheet['kind'],
  products: number | null,
): { title: string; sub: string } {
  switch (kind) {
    case 'product':
      return {
        title: products !== null ? ow('pFull', { count: products }) : ow('pFullAny'),
        sub: ow('pAskOwner'),
      };
    case 'storage':
      return { title: ow('sFullAny'), sub: ow('sAskOwner') };
    case 'seat':
      return { title: ow('stFull'), sub: ow('stAskOwner') };
  }
}

/** The add-on lines, from the add-ons on sale (`unitSize`, its price in taka): "+500 প্রোডাক্ট অ্যাড-অন · ৳149". */
export function addonLine(
  kind: 'products' | 'storage',
  unitSize: number,
  price: string | number,
): string {
  return kind === 'products'
    ? ow('pManyAddon', { n: unitSize.toLocaleString('en-US'), price: taka(price) })
    : ow('sAddon', { mb: unitSize.toLocaleString('en-US'), price: taka(price) });
}

// ---- The auto-unlock switch and the biggest files (OQ-8, OQ-D9; OQ-U1, OQ-U2, OQ-F1, OQ-F2) ----

/**
 * OQ-8, OQ-15: whether Usage shows the auto-unlock switch -- a plan with a month's quota, to whoever may spend the shop's
 * credits; a trial has no credit unlock (OQ-5). Its line: off, or what each order then costs ("প্রতি অর্ডারে 1,000
 * ক্রেডিট।").
 */
export function autoUnlockOf(view: OverQuotaView | null): { on: boolean; sub: string } | null {
  if (!view || view.orders.trial || view.orders.quota === null || !view.canPay) return null;
  return {
    on: view.autoUnlock,
    sub: view.autoUnlock ? ow('autoOn', { credits: credits(view.rates.unlock) }) : ow('autoOff'),
  };
}

/** A file's MB as its row writes it, to a tenth (the web's `megabytes`). */
export function megabytesOf(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

/** Where a file shows, as its row names it when it shows on nothing by name (the web's `placeOf`). */
function placeOf(file: BiggestFile): string {
  const uses = file.uses;
  if (uses.logo || uses.brand) return ow('fLogo');
  if (uses.videos > 0) return ow('fProductVideo');
  if (uses.products > 0) return ow('fProductPhoto');
  if (uses.categories > 0) return ow('fCategory');
  if (uses.swatches > 0) return ow('fSwatch');
  if (uses.sizeCharts > 0) return ow('fSizeChart');
  if ((uses.addOns ?? 0) > 0) return ow('fAddOn');
  return file.kind === 'video' ? ow('fVideo') : ow('fPhoto');
}

/**
 * OQ-D9 (the sketch's `oq-files`, OQ-F1): what a file shows on, by name -- "কটন পাঞ্জাবি · ভিডিও", "চিকনকারি কুর্তি · ছবি
 * 1", a category's or a colour's name with its kind -- else where it shows ("শপের লোগো").
 */
export function fileLabel(file: BiggestFile): string {
  const place = placeOf(file);
  const used = file.usedBy;
  if (!used || file.uses.logo || file.uses.brand) return place;
  if (used.photo !== null) return ow('fNamedPhoto', { name: used.name, n: used.photo });
  if (file.uses.videos > 0 && file.uses.products === 0)
    return ow('fNamedVideo', { name: used.name });
  return ow('fNamed', { name: used.name, what: place });
}

/** What the files' banner says: the plan the extra is counted against, its whole MB and its credits a month. */
export interface FilesExtra {
  planName: string;
  extraMb: number;
  /** Credits a month. */
  monthly: number;
  /** The plan's storage in MB; null unlimited. */
  limitMb: number | null;
}

/**
 * OQ-D9: the banner's figures from a plan's fee (the plans screen's card): its MB line, a month of it. Null when the fee
 * has no storage line.
 */
export function filesExtraOf(
  fee: PlanOverLimit | null,
  planName: string,
  limitMb: number | null,
): FilesExtra | null {
  const line = fee?.lines.find((each) => each.key === 'storage_mb');
  if (!fee || !line) return null;
  return {
    planName,
    extraMb: line.extra,
    monthly: Math.round(creditsOf(line.amount) / Math.max(1, fee.months)),
    limitMb,
  };
}

// ---- A smaller plan, a renewal and a first plan with the extra (OQ-D1…OQ-D3, OQ-R1, OQ-R2, OQ-T1) ----

/** "বেসিকে", "Starter-এ": where a move goes (the web's inPlan). English names stay as they are. */
export function locative(name: string): string {
  if (currentLanguage() !== 'bn') return name;
  return /[\u0995-\u09b9\u09dc\u09dd\u09df]$/.test(name) ? `${name}ে` : `${name}-এ`;
}

/** One extra of a fee, for the smaller plan's box: its words, its credits (taka), and where to lower it. */
export interface DownLine {
  text: string;
  amount: string;
  link: 'products' | 'files' | 'team';
}

/**
 * OQ-D3, OQ-D4: the smaller plan's box, from its price option's fee: a line per extra, what it costs a month while it
 * stays, and how it is paid (from the top-up credits, decision 23, or in the plan's one payment). Null when nothing is
 * extra.
 */
export function downBoxOf(
  fee: PlanOverLimit | null,
  input: { price: string; plan: string },
): { lines: DownLine[]; monthly: { text: string; amount: string }; how: string } | null {
  if (!fee || fee.lines.length === 0) return null;
  const months = Math.max(1, fee.months);
  const lines = fee.lines.map((line): DownLine => {
    const amount = line.amount;
    if (line.key === 'products')
      return { text: ow('dProducts', { count: line.extra }), amount, link: 'products' };
    if (line.key === 'storage_mb')
      return { text: ow('dMb', { mb: line.extra }), amount, link: 'files' };
    return { text: ow('dSeats', { count: line.extra }), amount, link: 'team' };
  });
  const covered = creditsOf(fee.payTaka) === 0;
  const words = {
    // Decision 23: the top-up credits alone (the fee's own figure), never the plan's included credits.
    have: creditsFigure(fee.credits),
    of: genitive(input.plan),
    price: taka(covered ? input.price : Number(input.price) + Number(fee.payTaka)),
  };
  return {
    lines,
    monthly: { text: ow('dMonthly'), amount: (Number(fee.total) / months).toFixed(2) },
    how: ow(covered ? 'dCovered' : 'dShort', words),
  };
}

/** OQ-D1: what the shop holds now, from its usage: products (archived among them), storage in whole MB, seats. */
export function heldOf(metrics: readonly { metric: string; used: number }[]): {
  products: number | null;
  storageMb: number | null;
  staff: number | null;
} {
  const used = (metric: string): number | null =>
    metrics.find((each) => each.metric === metric)?.used ?? null;
  const bytes = used('storage');
  return {
    products: used('products'),
    storageMb: bytes === null ? null : Math.ceil(bytes / (1024 * 1024)),
    staff: used('seats'),
  };
}

/** OQ-D2: what fits the smaller plan, each in green, when nothing is extra; a limit the plan leaves open is not named. */
export function fitLinesOf(
  held: { products: number | null; storageMb: number | null; staff: number | null },
  limits: { products: number | null; storageMb: number | null; staff: number | null },
): string[] {
  const lines: string[] = [];
  if (held.products !== null && limits.products !== null)
    lines.push(ow('dProductsFit', { count: held.products }));
  if (held.storageMb !== null && limits.storageMb !== null)
    lines.push(ow('dStorageFit', { mb: held.storageMb }));
  if (held.staff !== null && limits.staff !== null)
    lines.push(ow('dStaffFit', { count: held.staff }));
  return lines;
}

/**
 * RF-2, OQ-D10: a renewal's or a first plan's sheet with the extra: the plan's price, a line per extra, then from the
 * top-up credits (covered; decision 23: never the plan's included credits) or "বাড়তির জন্য" (short), and what is paid;
 * under them what the top-up credits are, or why the payment carries the extra. Null when nothing is extra (the sheet is
 * as built).
 */
export function renewViewOf(
  fee: PlanOverLimit | null,
  input: {
    planLine: string;
    price: string;
    /** What is paid (the server's amount: the price, and the extra when the credits don't cover it). */
    amount: string;
    plan: string;
    renew: boolean;
  },
): { title: string; rows: SheetRow[]; covered: boolean; note: string } | null {
  if (!fee || fee.lines.length === 0) return null;
  const covered = creditsOf(fee.payTaka) === 0;
  const due = Number(input.amount);
  const rows: SheetRow[] = [{ k: input.planLine, v: taka(input.price) }];
  for (const line of fee.lines) {
    const k =
      line.key === 'products'
        ? ow('rProducts', { count: line.extra })
        : line.key === 'storage_mb'
          ? ow('rMb', { mb: line.extra })
          : ow('rSeats', { count: line.extra });
    rows.push({ k, v: credits(line.amount) });
  }
  rows.push(
    covered
      ? { k: ow('rFromCredits'), v: credits(fee.total) }
      : { k: ow('rForExtra'), v: taka(fee.payTaka) },
    { k: ow('rDue'), v: taka(due), bold: true },
  );
  // Decision 23: the fee is paid from the top-up credits alone; the plan's included credits never count.
  const have = creditsOf(fee.credits);
  return {
    title: ow(input.renew ? 'rRenewTitle' : 'rTakeTitle', { plan: input.plan, what: taka(due) }),
    rows,
    covered,
    note: covered
      ? ow('rHave', { credits: creditsFigure(fee.credits) })
      : have > 0
        ? ow('rShortNote', { have: creditsFigure(fee.credits) })
        : ow('rNoCredits'),
  };
}

// ---- The rates (G-12) ----

/** G-12's rates past the plan's limits, each with the plan's own limit it starts after (none when unknown). */
export function overRatesOf(
  rates: { unlock: string | null; product: string | null; mb: string | null; seat: string | null },
  limits: { orders: number | null; products: number | null; storageMb: number | null },
): { title: string; sub: string; value: string }[] {
  const rows: { title: string; sub: string; value: string }[] = [];
  const add = (title: string, sub: string, rate: string | null): void => {
    if (rate === null || creditsOf(rate) === 0) return;
    rows.push({ title, sub, value: creditsFigure(rate) });
  };
  add(
    ow('rateUnlock'),
    limits.orders === null
      ? ''
      : ow('rateUnlockAfter', { n: limits.orders.toLocaleString('en-US') }),
    rates.unlock,
  );
  add(
    ow('rateProduct'),
    limits.products === null
      ? ''
      : ow('rateProductAfter', { n: limits.products.toLocaleString('en-US') }),
    rates.product,
  );
  add(
    ow('rateMb'),
    limits.storageMb === null
      ? ''
      : ow('rateMbAfter', { n: limits.storageMb.toLocaleString('en-US') }),
    rates.mb,
  );
  add(ow('rateSeat'), '', rates.seat);
  return rows;
}
