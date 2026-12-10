import {
  CREDITS_PER_TAKA,
  renderSmsTemplate,
  SMS_REQUIRED_VARIABLE,
  smsUnitsOf,
  smsVariablesIn,
  smsWithName,
} from '@lytronix/validators/common';
import { credits, dayMonth } from '../billing/rules';
import type {
  SmsEvent,
  SmsEventSetting,
  SmsLogRow,
  SmsReport,
  SmsReportRow,
  SmsSettings,
} from './model';
import { sw, swOf } from './words';

/** The variables a template may name (SMS_VARIABLES), in the order the editor's chips offer them. */
export const VARIABLES = ['order_number', 'amount', 'customer_name', 'tracking_link'] as const;
export type Variable = (typeof VARIABLES)[number];

/** Who sees what (STF-11): the owner holds every permission; staff hold what their roles give. */
export function may(
  viewer: { isOwner: boolean; permissions: readonly string[] },
  permission: string,
): boolean {
  return viewer.isOwner || viewer.permissions.includes(permission);
}

/** SMS-09: the parts an SMS takes, its characters over the unit size, whatever the language (the server's one count). */
export function partsOf(text: string, unitSize: number): number {
  return smsUnitsOf(text, unitSize);
}

/** "1 পার্ট" / "2 parts". */
export function partsText(n: number): string {
  return sw(n === 1 ? 'partsOne' : 'partsN', { n });
}

/** The shop's Lytro address, `<slug>.<platform>`, as the web's sample tracking link names it. */
export function smsHost(slug: string, siteUrl: string): string {
  const platform = siteUrl.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return `${slug}.${platform}`;
}

/**
 * SMS-10: a template as an SMS reads, with the web's sample order (its number and tracking link of their real lengths),
 * the SMS name in front.
 */
export function sampleOf(template: string, smsName: string, host: string): string {
  return smsWithName(
    smsName,
    renderSmsTemplate(template, {
      order_number: '261106-0017',
      amount: '1,250',
      customer_name: 'রহিম উদ্দিন',
      tracking_link: `https://${host}/track/AB3XK9QZ`,
    }),
  );
}

/** A sample's characters, parts and what each SMS costs (F-14's line under the preview, the web's p37TplCost). */
export interface SmsCost {
  text: string;
  chars: number;
  parts: number;
  /** In taka, as the server charges: parts × the rate. */
  each: number;
  line: string;
}

export function costOf(text: string, settings: Pick<SmsSettings, 'unitSize' | 'rate'>): SmsCost {
  const chars = Array.from(text).length;
  const parts = partsOf(text, settings.unitSize);
  const each = parts * Number(settings.rate);
  return {
    text,
    chars,
    parts,
    each,
    line: sw('tplCost', { c: chars, p: partsText(parts), m: credits(each) }),
  };
}

/**
 * F-14: the SMS name's live preview. An empty name is the shop's (SMS-16); the order-placed SMS is the one shown, as
 * the web's NameSheet shows it.
 */
export function namePreview(
  settings: Pick<SmsSettings, 'shopName' | 'events' | 'unitSize' | 'rate'>,
  typed: string,
  host: string,
): SmsCost {
  const shown = typed.trim() || settings.shopName;
  const placed = settings.events.find((each) => each.event === 'order_placed');
  return costOf(sampleOf(placed?.template ?? '', shown, host), settings);
}

/** What the name sheet sends: the name typed, or null for the shop's own. */
export function nameBody(typed: string): { smsName: string | null } {
  const name = typed.trim();
  return { smsName: name === '' ? null : name };
}

/**
 * SMS-13: the monthly cap typed in whole credits, sent in taka; under 100 credits (৳1) is refused before it is sent. An
 * empty box is no cap only through the sheet's own "remove" (the web's CapSheet).
 */
export function capOf(typed: string): { ok: true; taka: number } | { ok: false } {
  const text = typed.trim();
  const value = Number(text);
  if (text === '' || !/^\d+$/.test(text) || !Number.isInteger(value) || value < CREDITS_PER_TAKA)
    return { ok: false };
  return { ok: true, taka: value / CREDITS_PER_TAKA };
}

/** The cap as the sheet starts it: whole credits, or empty. */
export function capTyped(cap: string | null): string {
  return cap === null ? '' : String(Math.round(Number(cap) * CREDITS_PER_TAKA));
}

/** How much of the cap this cycle has spent, 0-100 (none without a cap). */
export function capShare(
  settings: Pick<SmsSettings, 'spentThisMonth' | 'monthlySpendCap'>,
): number {
  const cap = settings.monthlySpendCap ? Number(settings.monthlySpendCap) : null;
  if (!cap) return 0;
  return Math.min(100, Math.round((Number(settings.spentThisMonth) / cap) * 100));
}

/** F-12's মাসিক SMS লিমিট row: the cap (or none), and this cycle's spend. */
export function capLine(settings: Pick<SmsSettings, 'spentThisMonth' | 'monthlySpendCap'>): string {
  const spent = `${sw('spend')} ${credits(settings.spentThisMonth)}`;
  return settings.monthlySpendCap
    ? `${credits(settings.monthlySpendCap)} · ${spent}`
    : `${sw('noCap')} · ${spent}`;
}

/** The banners over the settings, as the web's SettingsTab shows them, in its order. */
export interface SmsBanners {
  cap: { tone: 'capped' | 'near'; text: string } | null;
  /** The SMS switched on can't be paid for (the owner, 2026-11-19). */
  short: string | null;
  /** Every customer SMS is off: they start off on purpose. */
  allOff: boolean;
}

export function bannersOf(
  settings: SmsSettings,
  balance: { amount: string } | null,
  readOnly: boolean,
): SmsBanners {
  const share = capShare(settings);
  const cap = settings.monthlySpendCap ? Number(settings.monthlySpendCap) : null;
  const end = dayMonth(settings.cycleEnd);
  const anyOn = settings.events.some((each) => each.on);
  const shopper = settings.events.filter((each) => each.recipient === 'shopper');
  return {
    cap:
      cap && share >= 100
        ? { tone: 'capped', text: sw('capped', { c: credits(cap), d: end }) }
        : cap && share >= 80
          ? {
              tone: 'near',
              text: sw('cap80', {
                p: share,
                s: credits(settings.spentThisMonth),
                c: credits(cap),
                d: end,
              }),
            }
          : null,
    short:
      anyOn && balance && Number(balance.amount) < Number(settings.rate)
        ? sw('smsShort', { need: credits(settings.rate), have: credits(balance.amount) })
        : null,
    allOff: !readOnly && shopper.every((each) => !each.on),
  };
}

/**
 * F-12's two groups, as the web's SettingsTab: the shopper's SMS, and the owner's with the line under it. An owner with
 * no phone (O-25) sees their own SMS off and is asked for the number; staff only read the line.
 */
export interface SmsGroups {
  shopper: SmsEventSetting[];
  owner: SmsEventSetting[];
  ownerHint: string;
  askPhone: boolean;
}

export function groupsOf(settings: SmsSettings, isOwner: boolean, readOnly: boolean): SmsGroups {
  const askPhone = (settings.ownerPhone ?? null) === null && isOwner && !readOnly;
  const owner = settings.events
    .filter((each) => each.recipient === 'owner')
    .map((each) => (askPhone ? { ...each, on: false } : each));
  return {
    shopper: settings.events.filter((each) => each.recipient === 'shopper'),
    owner,
    ownerHint: settings.ownerPhone
      ? sw('toYouD', { p: settings.ownerPhone })
      : askPhone
        ? sw('toYouDNoPhone')
        : sw('toYouDNone'),
    askPhone,
  };
}

/** SMS-12: an SMS's estimate, per order before any, else about a month; "if on" when off. */
export function estimateLine(setting: Pick<SmsEventSetting, 'on' | 'estimate'>): string {
  if (setting.estimate.basis === 'per_order')
    return sw('estOrder', { c: credits(setting.estimate.cost) });
  const c = credits(setting.estimate.cost);
  return setting.on ? sw('est30', { c, n: setting.estimate.count }) : sw('estOff', { c });
}

/** An event's name and when it goes. */
export function eventWords(event: SmsEvent): { name: string; when: string } {
  return { name: swOf('ev', event), when: swOf('evW', event) };
}

function variableName(variable: Variable): string {
  return swOf('var', variable);
}

/** The editor's words: each `{variable}` as `[its name]`, so no braces show (the web's toEditor). */
export function toEditor(template: string): string {
  return template.replace(/\{([a-z_]+)\}/g, (whole, variable: string) =>
    (VARIABLES as readonly string[]).includes(variable)
      ? `[${variableName(variable as Variable)}]`
      : whole,
  );
}

/** Back from the editor's words; a bracket naming nothing it knows stays as typed. */
export function fromEditor(words: string): string {
  let template = words;
  for (const variable of VARIABLES)
    template = template.split(`[${variableName(variable)}]`).join(`{${variable}}`);
  return template;
}

/** A variable inserted where the cursor is (or over what is selected). */
export function insertAt(
  words: string,
  selection: { start: number; end: number },
  variable: Variable,
): { words: string; cursor: number } {
  const token = `[${variableName(variable)}]`;
  const start = Math.max(0, Math.min(selection.start, words.length));
  const end = Math.max(start, Math.min(selection.end, words.length));
  return {
    words: `${words.slice(0, start)}${token}${words.slice(end)}`,
    cursor: start + token.length,
  };
}

/** SMS-19: the server's own rules, said before anything is sent: the order number stays, and nothing it can't fill. */
export function templateProblem(
  template: string,
  setting: Pick<SmsEventSetting, 'template' | 'variables'>,
): string | null {
  if (template === setting.template) return null;
  const named = smsVariablesIn(template);
  if (!named.includes(SMS_REQUIRED_VARIABLE)) return sw('tplKeep');
  const unknown = named.find((each) => !setting.variables.includes(each));
  if (unknown !== undefined)
    return sw('tplUnknown', {
      x: (VARIABLES as readonly string[]).includes(unknown)
        ? variableName(unknown as Variable)
        : unknown,
    });
  return null;
}

/** One log row as F-13 draws it: the state's chip, what follows it, the money and the words. */
export interface LogLine {
  tone: 'ok' | 'bad' | 'warn';
  state: string;
  /** After the chip: "1 পার্ট · 55 ক্রেডিট", the reason it was blocked, or why it failed. */
  after: string;
  /** The SMS's words, or the code's kind with "কোড দেখানো হয় না". */
  text: string;
}

export function logLine(row: SmsLogRow): LogLine {
  const kind = swOf(row.kind.endsWith('_code') ? 'k' : 'ev', row.kind);
  const text = row.body ?? `${kind} · ${sw('logCode')}`;
  if (row.status === 'sent') {
    const money = Number(row.cost) === 0 ? sw('logFree') : credits(row.cost);
    return { tone: 'ok', state: sw('st.sent'), after: `${partsText(row.units)} · ${money}`, text };
  }
  if (row.status === 'failed')
    return { tone: 'bad', state: sw('st.failed'), after: sw('failedD'), text };
  return {
    tone: 'warn',
    state: sw('st.blocked'),
    after: row.blockedReason ? swOf('bl', row.blockedReason) : '',
    text,
  };
}

/** A phone as the app writes it, its digits together: +8801711234567 and 8801711234567 read 01711234567. */
export function phoneShown(phone: string): string {
  return phone.replace(/[\s-]/g, '').replace(/^\+?88(?=01\d{9}$)/, '');
}

/** The next log page's `before`: the last row's id, or null when the page wasn't full. */
export function nextBefore(rows: readonly SmsLogRow[], pageSize: number): number | null {
  return rows.length < pageSize ? null : (rows[rows.length - 1]?.id ?? null);
}

export interface KindTotal {
  kind: SmsReportRow['kind'];
  name: string;
  sent: number;
  failed: number;
  blocked: number;
  units: number;
  cost: number;
}

/** SMS-14: the report by kind over its days, and all of them together (the web's ReportTab). */
export function reportTotals(days: readonly SmsReportRow[]): {
  kinds: KindTotal[];
  all: Omit<KindTotal, 'kind' | 'name'>;
} {
  const kinds: KindTotal[] = [];
  for (const day of days) {
    let total = kinds.find((each) => each.kind === day.kind);
    if (!total) {
      total = {
        kind: day.kind,
        name: swOf(day.kind.endsWith('_code') ? 'k' : 'ev', day.kind),
        sent: 0,
        failed: 0,
        blocked: 0,
        units: 0,
        cost: 0,
      };
      kinds.push(total);
    }
    total.sent += day.sent;
    total.failed += day.failed;
    total.blocked += day.blocked;
    total.units += day.units;
    total.cost += Number(day.cost);
  }
  const all = kinds.reduce(
    (sum, row) => ({
      sent: sum.sent + row.sent,
      failed: sum.failed + row.failed,
      blocked: sum.blocked + row.blocked,
      units: sum.units + row.units,
      cost: sum.cost + row.cost,
    }),
    { sent: 0, failed: 0, blocked: 0, units: 0, cost: 0 },
  );
  return { kinds, all };
}

/** Each day of the report with its cost, and each as a share of the dearest day (the bars). */
export function reportDays(report: SmsReport): { day: string; cost: number; share: number }[] {
  const byDay = new Map<string, number>();
  for (const row of report.days) byDay.set(row.day, (byDay.get(row.day) ?? 0) + Number(row.cost));
  const list: string[] = [];
  const last = Date.parse(report.dateTo);
  for (let at = Date.parse(report.dateFrom); at <= last; at += 24 * 60 * 60 * 1000)
    list.push(new Date(at).toISOString().slice(0, 10));
  const max = Math.max(0.01, ...list.map((day) => byDay.get(day) ?? 0));
  return list.map((day) => {
    const cost = byDay.get(day) ?? 0;
    return { day, cost, share: cost / max };
  });
}

/** SMS-14: at most 92 days at a time, from the first to the last, both given. */
export function rangeFits(from: string | null, to: string | null): boolean {
  if (!from || !to) return false;
  const days = (Date.parse(to) - Date.parse(from)) / (24 * 60 * 60 * 1000);
  return days >= 0 && days < 92;
}
