import { z } from 'zod';
import { FieldProblemCode } from '../validation/field-problem';

// A point in time, as the API's docs describe it. Zod 4's JSON Schema has no Date and the docs are written by Zod's own
// converter (nestjs-zod 5, main.ts), so a plain z.date() stopped the server starting (2026-11-17). On the wire a date is
// an ISO 8601 string, which Date's own JSON writes and z.coerce.date reads, so that is what the docs say of it.
const DATE_TIME_JSON = { type: 'string', format: 'date-time' } as const;

function documentedAsDateTime<T extends z.ZodType>(schema: T): T {
  schema._zod.toJSONSchema = () => ({ ...DATE_TIME_JSON });
  return schema;
}

/** A point in time a response carries: a Date, written as an ISO 8601 string. */
export function dateField() {
  return documentedAsDateTime(z.date());
}

/** A point in time a request sends: anything `new Date()` reads, documented as an ISO 8601 string. */
export function coercedDateField() {
  return documentedAsDateTime(z.coerce.date());
}

// A calendar day in Asia/Dhaka, written YYYY-MM-DD: a period's ends (INV-18), a batch's expiry date (INV-12).
export const calendarDayField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Use YYYY-MM-DD.' })
  .max(10)
  .refine(
    (value) => {
      // A month or day past any calendar's (2031-13-01) parses to nothing, and toISOString would throw on it.
      const at = Date.parse(`${value}T00:00:00Z`);
      return !Number.isNaN(at) && new Date(at).toISOString().startsWith(value);
    },
    {
      message: 'Not a real date.',
      params: { problem: FieldProblemCode.InvalidDate },
    },
  );

/** INV-18, STA-01: a period's ends, the last on or after the first; either may be left out for its default. */
export function checkPeriod(
  value: { dateFrom?: string | undefined; dateTo?: string | undefined },
  ctx: z.RefinementCtx,
): void {
  if (value.dateFrom && value.dateTo && value.dateFrom > value.dateTo) {
    ctx.addIssue({
      code: 'custom',
      path: ['dateTo'],
      message: 'Choose a day on or after the start date.',
      params: { problem: FieldProblemCode.NotAllowed },
    });
  }
}

/**
 * The part of the day a Bangla time names, by the hour of a 24-hour clock (BRAND-IDENTITY §5), as the dashboard writes a
 * time (`সকাল 11:42`) and the dashboard and the website write the help line's hours (`সকাল 9টা থেকে রাত 10টা`).
 */
export function banglaPartOfDay(hour24: number): string {
  if (hour24 < 5) return 'রাত';
  if (hour24 < 12) return 'সকাল';
  if (hour24 < 16) return 'দুপুর';
  if (hour24 < 19) return 'বিকাল';
  return 'রাত';
}

const BANGLA_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];
const ENGLISH_MONTHS = [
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

/**
 * QUANTITY-DISCOUNT-DESIGN OD-1, OD-13: an offer's time in Dhaka, as every screen says it -- "31 ডিসেম্বর, রাত 11:59" or
 * "31 Dec, 11:59 pm" (Dhaka has no daylight saving: UTC+6 all year).
 */
export function offerTimeText(when: string, language: 'bn' | 'en'): string {
  const dhaka = new Date(new Date(when).getTime() + 6 * 60 * 60 * 1000);
  const day = String(dhaka.getUTCDate());
  const hour = dhaka.getUTCHours();
  const minute = String(dhaka.getUTCMinutes()).padStart(2, '0');
  const twelve = String(hour % 12 === 0 ? 12 : hour % 12);
  if (language === 'bn') {
    return `${day} ${BANGLA_MONTHS[dhaka.getUTCMonth()] ?? ''}, ${banglaPartOfDay(hour)} ${twelve}:${minute}`;
  }
  return `${day} ${ENGLISH_MONTHS[dhaka.getUTCMonth()] ?? ''}, ${twelve}:${minute} ${hour < 12 ? 'am' : 'pm'}`;
}
