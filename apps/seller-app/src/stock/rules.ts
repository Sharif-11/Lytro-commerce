import type { ProductDetail, ProductStock, StockState, VariantAttribute } from '../catalogue/model';
import { clock, dayWord, dhaka, isoDay, splitList, taka } from '../hub/rules';
import { hw, type HubWordKey } from '../hub/words';
import type {
  CountedLine,
  StockAddition,
  StockBatch,
  StockCheck,
  StockCheckLine,
  StockCheckSummary,
  StockEdit,
  StockProduct,
  UnitQuantity,
} from './model';
import { sw, unitWord } from './words';

/** A stock figure from the server's decimal text, whole where it is ("2.000" → 2). */
export function amount(text: string | null | undefined): number {
  const value = Number(text ?? 0);
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1000) / 1000;
}

/** Each option's value by its id, from a product's variant-defining attributes. */
function optionNames(splits: readonly VariantAttribute[]): Map<string, string> {
  return new Map(
    splits.flatMap((split) => split.options.map((option) => [option.id, option.value] as const)),
  );
}

/** INV-01: one row of a product's stock -- a variant still on sale or holding stock, or its shared stock (INV-24). */
export interface StockLine {
  variantId: string;
  /** Its options' values in the product's order ("লাল · L"); empty for a product with none. */
  name: string;
  optionIds: string[];
  canSell: number;
  waiting: number;
  onHand: number;
  /** INV-15: what orders hold beyond what's on hand. */
  short: number;
  state: StockState;
  /** INV-14: units held with no serial yet. */
  missing: number;
  /** INV-10: for someone who may manage stock; null is unknown. */
  avgCost: number | null;
}

/** A product's stock rows, as the web's Stock page lists them (views/stock/stock-lines.ts). */
export function linesOf(product: StockProduct): StockLine[] {
  if (product.shared) {
    const shared = product.shared;
    return [
      {
        variantId: shared.variantId,
        name: sw('sharedStock'),
        optionIds: [],
        canSell: amount(shared.available),
        waiting: amount(shared.reserved),
        onHand: amount(shared.onHand),
        short: amount(shared.reservedExpired),
        state: shared.state,
        missing: 0,
        avgCost: shared.avgCost == null ? null : Number(shared.avgCost),
      },
    ];
  }
  const names = optionNames(product.splits);
  return product.variants
    .filter((each) => !each.retired || amount(each.onHand) > 0)
    .map((each) => ({
      variantId: each.variantId,
      name: each.optionIds.flatMap((id) => names.get(id) ?? []).join(' · '),
      optionIds: each.optionIds,
      canSell: amount(each.available),
      waiting: amount(each.reserved),
      onHand: amount(each.onHand),
      short: amount(each.reservedExpired),
      state: each.state,
      missing: each.missingSerials ?? 0,
      avgCost: each.avgCost == null ? null : Number(each.avgCost),
    }));
}

/**
 * The product page's স্টক যোগ (D-04 → D-20…D-22): the product and its stock as the stock list reads them, so the same
 * sheet adds to it. A product not counted yet keeps its stock in batches only once its own row says so.
 */
export function stockProductOf(product: ProductDetail, stock: ProductStock | null): StockProduct {
  return {
    productId: product.id,
    stockUnit: product.stockUnit,
    stockTracking: product.stockTracking,
    state: stock?.state ?? product.stockState,
    shared: stock?.shared ? { ...stock.shared, incoming: '0', state: stock.state } : null,
    variants: (
      stock?.variants ??
      product.variants.map((variant) => ({
        variantId: variant.id,
        optionIds: variant.optionIds,
        retired: false,
        onHand: null,
        reserved: null,
        available: '0',
        state: variant.stockState,
      }))
    ).map((row) => ({ ...row, missingSerials: null, incoming: null })),
    combo: product.kind === 'combo' ? { canMake: null } : null,
    name: product.name,
    active: product.active,
    batchTracked: product.batchTracked,
    batchesOnCount: false,
    serialTracked: product.serialTracked,
    serialFormat: product.serialFormat ?? 'any',
    splits: product.variantAttributes,
  };
}

/** D-19's list holds only the products whose stock is counted; a combo holds none of its own. */
export const isTracked = (product: StockProduct): boolean =>
  product.stockTracking === 'tracked' && !product.combo;

/** Batch 4: a product stock can be given to -- one counted, or one not yet, whose count it starts; never a combo. */
export const takesStock = (product: StockProduct): boolean =>
  product.stockTracking === 'tracked' || !product.combo;

/** D-19's row: what to say under the name, the figure on the right and its colour. */
export interface StockRow {
  sub: string;
  figure: number;
  tone: StockState;
}

/**
 * D-19 (the sketch's `r()`): a product with one variant wanting seeing to (low or out) names it and shows its own
 * figure ("লাল · L", 0 in red); otherwise how many variants and what they can sell together, coloured by its state.
 */
export function rowOf(product: StockProduct): StockRow {
  const lines = linesOf(product);
  const wanting = lines.filter((line) => line.state !== 'in');
  const only = wanting.length === 1 ? wanting[0] : undefined;
  if (only && only.name !== '') return { sub: only.name, figure: only.canSell, tone: only.state };
  const total = lines.reduce((sum, line) => sum + line.canSell, 0);
  return {
    sub: lines.length > 1 ? sw('variantsN', { n: lines.length }) : (lines[0]?.name ?? ''),
    figure: Math.round(total * 1000) / 1000,
    tone: product.state,
  };
}

/** The colour of a stock figure: red out, amber low, green in (the sketch's #ba1a1a, #8a5a00, #14521a). */
export const TONE_COLOR: Record<StockState, string> = {
  out: '#ba1a1a',
  low: '#8a5a00',
  in: '#14521a',
};

/** "86টি", or the amounts in each unit the shop keeps ("86টি, 12.5 কেজি"): never added across units (UOM-01). */
export function unitsText(units: readonly UnitQuantity[]): string {
  return units
    .filter((each) => amount(each.quantity) !== 0)
    .map((each) =>
      each.unit === 'piece'
        ? `${String(amount(each.quantity))}টি`
        : `${String(amount(each.quantity))} ${unitWord(each.unit)}`,
    )
    .join(', ');
}

/** D-19's lead: what the list holds, and for someone who may manage stock, how much in all and its value. */
export function leadText(
  figures: { value: string; units: readonly UnitQuantity[] } | null,
): string {
  if (!figures) return sw('lead');
  const parts = [
    unitsText(figures.units) ? sw('totalUnits', { n: unitsText(figures.units) }) : null,
    sw('totalValue', { amount: taka(figures.value) }),
  ].filter(Boolean);
  return `${sw('lead')} ${parts.join(' · ')}`;
}

/** How a product keeps its stock, as the add, write-off and count sheets take it. */
export interface StockKind {
  tracked: boolean;
  batch: boolean;
  serial: boolean;
  imei: boolean;
}

export function kindOf(product: StockProduct): StockKind {
  return {
    tracked: product.stockTracking === 'tracked',
    batch: product.batchTracked || product.batchesOnCount,
    serial: product.serialTracked,
    imei: product.serialTracked && product.serialFormat === 'imei',
  };
}

/** A typed taka amount (a cost), whole or with paisa; null when blank, NaN when it isn't one. */
export function costOf(typed: string): number | null {
  const value = typed.trim().replace(/,/g, '');
  if (value === '') return null;
  return /^\d+(\.\d{1,2})?$/.test(value) ? Number(value) : Number.NaN;
}

/** What add stock sends: each variant's own request (a cost, a batch or serials), or one for them all. */
export type AddRequests =
  | { kind: 'many'; additions: { variantId: string; quantity: number }[] }
  | { kind: 'each'; items: { variantId: string; body: StockAddition }[] };

/** D-20…D-22's draft: how many of each variant, a cost, a batch, the serials typed. */
export interface AddDraft {
  quantities: Readonly<Record<string, number>>;
  cost: string;
  batchCode: string;
  expiresOn: string | null;
  serials: readonly string[];
}

/** How many units the draft adds in all: the serials typed, or the variants' counts. */
export function addTotal(kind: StockKind, draft: AddDraft, variantId: string | null): number {
  if (kind.serial) return draft.serials.length;
  if (kind.batch) return variantId === null ? 0 : (draft.quantities[variantId] ?? 0);
  return Object.values(draft.quantities).reduce((sum, n) => sum + (n > 0 ? n : 0), 0);
}

/**
 * D-20…D-22's requests (INV-06, INV-10, INV-12, INV-14): a product kept in batches or by serials takes one variant at a
 * time, with its batch and its serials; any other takes each variant's count, all in one request when no cost is typed
 * (all or none, as the web's quick stock boxes), else one request each carrying the cost.
 */
export function addRequests(
  kind: StockKind,
  draft: AddDraft,
  variantId: string | null,
): AddRequests | null {
  const cost = costOf(draft.cost);
  if (Number.isNaN(cost)) return null;
  const withCost = cost === null ? {} : { unitCost: cost };
  if (kind.serial || kind.batch) {
    if (variantId === null) return null;
    const quantity = addTotal(kind, draft, variantId);
    if (quantity <= 0) return null;
    const code = draft.batchCode.trim();
    const batch =
      kind.batch && (code !== '' || draft.expiresOn)
        ? {
            batch: {
              ...(code !== '' ? { batchCode: code } : {}),
              ...(draft.expiresOn ? { expiresOn: draft.expiresOn } : {}),
            },
          }
        : {};
    return {
      kind: 'each',
      items: [
        {
          variantId,
          body: {
            quantity,
            ...withCost,
            ...batch,
            ...(kind.serial ? { serials: [...draft.serials] } : {}),
          },
        },
      ],
    };
  }
  const rows = Object.entries(draft.quantities).filter(([, n]) => n > 0);
  if (rows.length === 0) return null;
  if (cost === null)
    return {
      kind: 'many',
      additions: rows.map(([id, quantity]) => ({ variantId: id, quantity })),
    };
  return {
    kind: 'each',
    items: rows.map(([id, quantity]) => ({ variantId: id, body: { quantity, ...withCost } })),
  };
}

/**
 * D-22, C-52's way: serials typed, scanned or pasted, joined to those already there -- each once, and an IMEI only with
 * its 15 digits. Returns the list and the first refusal.
 */
export function withSerials(
  current: readonly string[],
  typed: string,
  imei: boolean,
): { serials: string[]; refused: { kind: 'twice' | 'imei'; serial: string } | null } {
  const serials = [...current];
  let refused: { kind: 'twice' | 'imei'; serial: string } | null = null;
  for (const serial of splitList(typed)) {
    if (serials.includes(serial)) {
      refused ??= { kind: 'twice', serial };
      continue;
    }
    if (imei && !/^\d{15}$/.test(serial)) {
      refused ??= { kind: 'imei', serial };
      continue;
    }
    serials.push(serial);
  }
  return { serials, refused };
}

/** A YYYY-MM-DD day before today in Dhaka (an expiry can't be past: the web's errExpiryPast). */
export const isPastDay = (day: string, now: Date): boolean => day < isoDay(now);

/** D-25's reasons as drawn; the server records each as damaged or lost (INV-06), the word kept in the note. */
export const WRITE_OFF_REASONS = ['wDamaged', 'wLost', 'wExpired', 'wOther'] as const;
export type WriteOffReason = (typeof WRITE_OFF_REASONS)[number];

/**
 * D-25's request: the stock now held (what's on hand less what goes), as damaged or lost, the reason's word before the
 * note ("হারানো · বৃষ্টিতে ভিজে গেছে"; "অন্য কারণ" needs the note itself); a batch it leaves, the IMEIs leaving.
 */
export function writeOffBody(input: {
  onHand: number;
  quantity: number;
  reason: WriteOffReason;
  note: string;
  batchId: string | null;
  serials: readonly string[];
}): StockEdit | null {
  const note = input.note.trim();
  if (input.quantity <= 0 || input.quantity > input.onHand) return null;
  if (input.reason === 'wOther' && note === '') return null;
  const words = [input.reason === 'wOther' ? null : sw(input.reason), note === '' ? null : note]
    .filter(Boolean)
    .join(' · ');
  return {
    onHand: Math.round((input.onHand - input.quantity) * 1000) / 1000,
    reason: 'damaged_or_lost',
    ...(words !== '' ? { note: words.slice(0, 200) } : {}),
    ...(input.batchId ? { batchId: input.batchId } : {}),
    ...(input.serials.length > 0 ? { serials: [...input.serials] } : {}),
  };
}

/** INV-14: of the units leaving, how many must be named by IMEI -- all but those that never had one. */
export const mustPick = (quantity: number, missing: number): number =>
  Math.max(0, quantity - missing);

/** One line of a count (INV-07, INV-12): a variant whole, or one batch of it. */
export interface CountLine {
  /** `variantId/batchId`, as the server tells a line apart. */
  key: string;
  productId: string;
  variantId: string;
  batchId: string | null;
  /** "চিকনকারি কুর্তি · সাদা M"; under a batch-kept product, the batch ("M · AV-2611 · 30 জুন"). */
  name: string;
  /** The product's name over its batch lines; null for a variant counted whole. */
  group: string | null;
  expected: number;
  avgCost: number | null;
  serial: boolean;
  missing: number;
}

/** "30 জুন" for a YYYY-MM-DD day. */
export function dayMonth(day: string): string {
  const [, month, date] = day.split('-').map(Number);
  return `${String(date ?? '')} ${hw(`month_${String(month ?? 1)}` as HubWordKey)}`;
}

/** The lines a product is counted in: each variant whole, or each of its batches (the web's check-lines.ts). */
export function countLinesOf(product: StockProduct, batches?: readonly StockBatch[]): CountLine[] {
  if (!takesStock(product)) return [];
  return linesOf(product).flatMap((line) => {
    const variant = line.name.replace(/ · /g, ' ');
    const whole: CountLine = {
      key: `${line.variantId}/`,
      productId: product.productId,
      variantId: line.variantId,
      batchId: null,
      name: variant !== '' ? `${product.name} · ${variant}` : product.name,
      group: null,
      expected: line.onHand,
      avgCost: line.avgCost,
      serial: product.serialTracked,
      missing: line.missing,
    };
    const own = product.batchTracked
      ? (batches ?? []).filter((batch) => batch.variantId === line.variantId)
      : [];
    if (own.length === 0) return [whole];
    return own.map((batch) => ({
      ...whole,
      key: `${line.variantId}/${batch.id}`,
      batchId: batch.id,
      name: [variant, batch.batchCode, batch.expiresOn ? dayMonth(batch.expiresOn) : sw('noExpiry')]
        .filter(Boolean)
        .join(' · '),
      group: product.name,
      expected: amount(batch.quantity),
      serial: false,
      missing: 0,
    }));
  });
}

/** INV-14: of a serial line counted short, how many units must be named -- all but those that never had an IMEI. */
export const mustName = (line: CountLine, counted: number | null | undefined): number =>
  line.serial && counted != null && counted < line.expected
    ? Math.max(0, line.expected - counted - line.missing)
    : 0;

/** A count's difference: counted less expected; null while the line isn't counted. */
export const changeOf = (line: CountLine, counted: number | null | undefined): number | null =>
  counted == null ? null : Math.round((counted - line.expected) * 1000) / 1000;

/** "+1", "−1" or "0", as a count writes a difference. */
export function changeText(change: number): string {
  if (change === 0) return '0';
  return change > 0 ? `+${String(change)}` : `−${String(Math.abs(change))}`;
}

/** What a count comes to so far: lines counted and changed, and at average cost what was lost and found. */
export function countSummary(
  lines: readonly CountLine[],
  counted: Readonly<Record<string, number>>,
): { counted: number; changed: number; lost: number; gained: number } {
  let done = 0;
  let changed = 0;
  let lost = 0;
  let gained = 0;
  for (const line of lines) {
    const change = changeOf(line, counted[line.key]);
    if (change === null) continue;
    done += 1;
    if (change === 0) continue;
    changed += 1;
    const value = Math.abs(change) * (line.avgCost ?? 0);
    if (change < 0) lost += value;
    else gained += value;
  }
  return { counted: done, changed, lost, gained };
}

/** Whether a count can be saved: something counted, and every short serial line's missing IMEIs named. */
export function countReady(
  lines: readonly CountLine[],
  counted: Readonly<Record<string, number>>,
  named: Readonly<Record<string, readonly string[]>>,
): boolean {
  const done = lines.filter((line) => counted[line.key] != null);
  return (
    done.length > 0 &&
    done.every((line) => (named[line.key]?.length ?? 0) >= mustName(line, counted[line.key]))
  );
}

/** POST /stock-checks's lines: the counted ones only, a batch's by its id, a short serial line's missing IMEIs. */
export function countedBody(
  lines: readonly CountLine[],
  counted: Readonly<Record<string, number>>,
  named: Readonly<Record<string, readonly string[]>>,
): CountedLine[] {
  return lines.flatMap((line) => {
    const value = counted[line.key];
    if (value == null) return [];
    const missing = mustName(line, value) > 0 ? (named[line.key] ?? []) : [];
    return [
      {
        variantId: line.variantId,
        ...(line.batchId ? { batchId: line.batchId } : {}),
        counted: value,
        ...(missing.length > 0 ? { missingSerials: [...missing] } : {}),
      },
    ];
  });
}

/** What a count covers (G-39's title): the whole shop, one category, or the products picked. */
export type CountScope =
  | { kind: 'all' }
  | { kind: 'category'; id: string; name: string }
  | { kind: 'products'; ids: string[] };

/** G-39: the running count, kept on the phone until it is saved (the web saves a count at once and keeps none). */
export interface CountDraft {
  scope: CountScope;
  counted: Record<string, number>;
  named: Record<string, string[]>;
  note: string;
  startedAt: string;
  /** How many lines it has, for G-39's "12টার মধ্যে 7টা গোনা" without reading the stock again. */
  lines: number;
}

export function scopeTitle(scope: CountScope): string {
  if (scope.kind === 'all') return sw('pickAll');
  if (scope.kind === 'category') return scope.name;
  return sw('someProducts', { n: scope.ids.length });
}

/** A day as the counts say it: "আজ 10:52", "গতকাল 17:10", or "5 ডিসেম্বর" before that. */
export function whenText(iso: string, now: Date): string {
  const word = dayWord(iso, now);
  if (word === hw('today') || word === hw('yesterday')) return `${word} ${clock(iso)}`;
  const { y, m, d } = dhaka(new Date(iso));
  return dayMonth(`${String(y)}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
}

/** G-39's running row: "আজ · 12টার মধ্যে 7টা গোনা". */
export function draftLine(draft: CountDraft, now: Date): string {
  const word = dayWord(draft.startedAt, now);
  const day =
    word === hw('today') || word === hw('yesterday') ? word : whenText(draft.startedAt, now);
  return `${day} · ${sw('countedOf', { all: draft.lines, n: Object.keys(draft.counted).length })}`;
}

/** G-39's past count: its note, or its number. */
export const checkTitle = (check: Pick<StockCheckSummary, 'note' | 'number'>): string =>
  check.note ?? sw('countNo', { n: check.number });

/** G-39's past count's line: when, who counted, how many lines, how many changed (the web's list). */
export function checkLine(check: StockCheckSummary, now: Date): string {
  return [
    whenText(check.createdAt, now),
    check.actor?.name ? sw('checkBy', { name: check.actor.name }) : null,
    sw('linesN', { n: check.totals.lines }),
    sw('changedN', { n: check.totals.changed }),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** What a count came to (found less lost), for someone who may see costs; null otherwise. */
export function checkNet(check: StockCheckSummary): number | null {
  const { valueGained, valueLost } = check.totals;
  if (valueGained === undefined || valueLost === undefined) return null;
  return Number(valueGained) - Number(valueLost);
}

/** A saved line's name: the product (or "ডিলিট করা প্রোডাক্ট"), its variant and its batch. */
export function checkLineName(check: StockCheck, line: StockCheckLine): string {
  const splits = check.products.find((each) => each.productId === line.productId)?.splits ?? [];
  const names = optionNames(splits);
  const variant = line.optionIds.flatMap((id) => names.get(id) ?? []).join(' ');
  const batch = line.batch
    ? [line.batch.batchCode, line.batch.expiresOn ? dayMonth(line.batch.expiresOn) : null]
        .filter(Boolean)
        .join(' · ')
    : '';
  return [line.productName ?? sw('productGone'), variant, batch].filter(Boolean).join(' · ');
}

/** SecureStore keeps short values: the running count is kept in parts this long. */
export const DRAFT_PART = 1800;

/** The running count as the parts SecureStore keeps. */
export function draftParts(draft: CountDraft): string[] {
  const text = JSON.stringify(draft);
  const parts: string[] = [];
  for (let at = 0; at < text.length; at += DRAFT_PART) parts.push(text.slice(at, at + DRAFT_PART));
  return parts;
}

/** The running count read back from its parts; null when there is none or it doesn't read. */
export function draftOf(parts: readonly (string | null)[]): CountDraft | null {
  if (parts.length === 0 || parts.some((part) => part === null)) return null;
  try {
    const value = JSON.parse(parts.join('')) as Partial<CountDraft>;
    if (!value.scope || typeof value.startedAt !== 'string') return null;
    return {
      scope: value.scope,
      counted: value.counted ?? {},
      named: value.named ?? {},
      note: value.note ?? '',
      startedAt: value.startedAt,
      lines: value.lines ?? 0,
    };
  } catch {
    return null;
  }
}
