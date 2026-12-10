import { SALES_PERIOD_DAYS_MAX } from '@lytronix/validators/common';
import { dayMonth } from '../billing/rules';
import { isoDay } from '../hub/rules';
import type { PeriodKey, SalesBucket, SalesBucketRow, SalesFigure, SalesPeriod } from './model';
import { saw, type SalesWordKey } from './words';

/**
 * Sales' periods and splits (the web's apps/dashboard/src/lib/sales-period.ts and views/sales; STA-01): only delivered
 * orders, by the day they came, on Dhaka's calendar; dates are YYYY-MM-DD, both ends included.
 */

export const PERIOD_KEYS: readonly PeriodKey[] = [
  'thisMonth',
  'lastMonth',
  'last3',
  'thisYear',
  'custom',
];

export const BUCKETS: readonly SalesBucket[] = ['week', 'month', 'quarter', 'year'];

const DAY_MS = 86_400_000;
/** Picked dates up to this long open by week, then up to 2 years by month, then by quarter (agreed 2026-11-03). */
const WEEKS_UP_TO_DAYS = 62;
const MONTHS_UP_TO_DAYS = 731;

const utc = (day: string): number => Date.parse(`${day}T00:00:00Z`);
const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The 1st of the month this many months from the one `day` is in. */
function monthStart(day: string, monthsOn: number): number {
  const date = new Date(utc(day));
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + monthsOn, 1);
}

/** Today in Dhaka, as the server's dates write it. */
export const todayOf = (now: Date): string => isoDay(now);

/** One of the named periods, ending today unless it is a month already over. */
export function periodOf(key: Exclude<PeriodKey, 'custom'>, today: string): SalesPeriod {
  switch (key) {
    case 'thisMonth':
      return { key, from: dayOf(monthStart(today, 0)), to: today };
    case 'lastMonth':
      return { key, from: dayOf(monthStart(today, -1)), to: dayOf(monthStart(today, 0) - DAY_MS) };
    case 'last3':
      return { key, from: dayOf(monthStart(today, -2)), to: today };
    case 'thisYear':
      return { key, from: `${today.slice(0, 4)}-01-01`, to: today };
  }
}

/** A product's trend: this month and the eleven before it (agreed 2026-11-03). */
export function trendPeriod(today: string): { from: string; to: string } {
  return { from: dayOf(monthStart(today, -11)), to: today };
}

/** As far back as the server reads (5 years), to tell a shop that never sold from a period that had none. */
export function longestPeriod(today: string): { from: string; to: string } {
  return { from: dayOf(utc(today) - (SALES_PERIOD_DAYS_MAX - 1) * DAY_MS), to: today };
}

/** How many days a period holds, both ends counted. */
export function daysIn(from: string, to: string): number {
  return Math.round((utc(to) - utc(from)) / DAY_MS) + 1;
}

/** What is wrong with picked dates: the end before the start, or longer than 5 years (SALES_PERIOD_DAYS_MAX). */
export function datesProblem(from: string, to: string): 'order' | 'long' | null {
  if (to < from) return 'order';
  return daysIn(from, to) > SALES_PERIOD_DAYS_MAX ? 'long' : null;
}

/** The split a period opens with (agreed 2026-11-03): readable bars, which the seller can still change. */
export function bucketFor(period: SalesPeriod): SalesBucket {
  if (period.key === 'thisMonth' || period.key === 'lastMonth') return 'week';
  if (period.key === 'last3' || period.key === 'thisYear') return 'month';
  const days = daysIn(period.from, period.to);
  if (days <= WEEKS_UP_TO_DAYS) return 'week';
  return days <= MONTHS_UP_TO_DAYS ? 'month' : 'quarter';
}

const PERIOD_WORD: Record<PeriodKey, SalesWordKey> = {
  thisMonth: 'thisMonth',
  lastMonth: 'lastMonth',
  last3: 'last3',
  thisYear: 'thisYear',
  custom: 'custom',
};

export const periodName = (key: PeriodKey): string => saw(PERIOD_WORD[key]);

const BUCKET_WORD: Record<SalesBucket, SalesWordKey> = {
  week: 'week',
  month: 'month',
  quarter: 'quarter',
  year: 'year',
};

export const bucketWord = (bucket: SalesBucket): string => saw(BUCKET_WORD[bucket]);

const CHART_WORD: Record<SalesBucket, SalesWordKey> = {
  week: 'byWeek',
  month: 'byMonth',
  quarter: 'byQuarter',
  year: 'byYear',
};

export const chartTitle = (bucket: SalesBucket): string => saw(CHART_WORD[bucket]);

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const monthShort = (day: string): string => MONTH_SHORT[Number(day.slice(5, 7)) - 1] ?? '';
const dayNumber = (day: string): string => String(Number(day.slice(8, 10)));

/**
 * A bar's name under the chart (the web's useBucketWords): "1–7" for a week, "Jul" for a month (the web writes months in
 * English short form in both languages), "Jul–Sep" for a quarter, "2026" for a year.
 */
export function barName(bucket: SalesBucket, row: { from: string; to: string }): string {
  switch (bucket) {
    case 'week':
      return row.from === row.to
        ? dayNumber(row.from)
        : `${dayNumber(row.from)}–${dayNumber(row.to)}`;
    case 'month':
      return monthShort(row.from);
    case 'quarter': {
      const first = monthShort(row.from);
      const last = monthShort(row.to);
      return first === last ? first : `${first}–${last}`;
    }
    case 'year':
      return row.from.slice(0, 4);
  }
}

/** The value over a bar, as the sketch writes it: "62.0k" from a thousand, the taka under it as it is. */
export function barValue(revenue: string): string {
  const value = Number(revenue);
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(Math.round(value));
}

/** The bars' heights over the sketch's 88dp, each against the period's best bucket (the web's least is 4%). */
export function barHeights(
  rows: readonly Pick<SalesBucketRow, 'revenue'>[],
  tallest = 88,
): number[] {
  const most = Math.max(...rows.map((row) => Number(row.revenue)), 0);
  return rows.map((row) =>
    most > 0 ? Math.max(4, Math.round((Number(row.revenue) / most) * tallest)) : 4,
  );
}

/** Units sold, added up in pieces (a product sold in one unit), for the product's month. */
export const unitsOf = (figure: Pick<SalesFigure, 'units'> | undefined): number =>
  (figure?.units ?? []).reduce((sum, each) => sum + Number(each.quantity), 0);

/** Whether a period holds any delivered order. */
export const sold = (figure: Pick<SalesFigure, 'orders'> | undefined): boolean =>
  (figure?.orders ?? 0) > 0;

/** E-01's period line: "এই মাস · শুধু ডেলিভারড অর্ডার, অর্ডার আসার দিন ধরে", picked dates written out. */
export function periodLine(period: SalesPeriod): string {
  const name =
    period.key === 'custom'
      ? `${dayWithMonth(period.from)} – ${dayWithMonth(period.to)}`
      : periodName(period.key);
  return `${name} · ${saw('how')}`;
}

/** "5 ডিসেম্বর 2026" / "5 Dec 2026" for a picked day (billing's dayMonth, in Dhaka). */
function dayWithMonth(day: string): string {
  return `${dayMonth(`${day}T06:00:00.000Z`)} ${day.slice(0, 4)}`;
}
