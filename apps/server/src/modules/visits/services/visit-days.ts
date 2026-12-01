import { DAY_MS, dhakaDate, dhakaDayStart } from '../../../common/time';

/** The Dhaka days, oldest first, that end with the day: `count` of them. */
export function daysEnding(day: string, count: number): string[] {
  const end = dhakaDayStart(day).getTime();
  return Array.from({ length: count }, (_, index) =>
    dhakaDate(new Date(end - (count - 1 - index) * DAY_MS)),
  );
}

/** The Dhaka day `count` days before the day. */
export function dayBefore(day: string, count: number): string {
  return dhakaDate(new Date(dhakaDayStart(day).getTime() - count * DAY_MS));
}
