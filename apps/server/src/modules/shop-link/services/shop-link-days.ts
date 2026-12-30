import { DAY_MS, dhakaDate, startOfDayDhaka } from '../../../common/time';

// SHOP-LINK-CHANGE-DESIGN SLC-3, SLC-6, SLC-10 (approved 2026-12-29): the days a change fixes, counted on Dhaka's
// calendar (UTC+6 all year, so a day is always 24 hours). A change on 29 Dec with the hold at 30 keeps the old link
// working through 28 Jan ("পুরনো লিংক 28 Jan 2027 পর্যন্ত কাজ করবে।") and stops it as 29 Jan begins; with the wait at 90
// the next own change may be made from 29 Mar ("আবার বদলাতে পারবেন 29 Mar 2027 থেকে").

/** The moment the old link stops: the start of the day after its last day (the change's day + the hold's days). */
export function worksUntilOf(changedAt: Date, holdDays: number): Date {
  return new Date(startOfDayDhaka(changedAt).getTime() + (holdDays + 1) * DAY_MS);
}

/** The old link's last working day, YYYY-MM-DD in Dhaka. */
export function lastDayOf(worksUntil: Date): string {
  return dhakaDate(new Date(worksUntil.getTime() - DAY_MS));
}

/** The first moment the shop's next own change may be made: the start of the change's day + the wait's days. */
export function waitUntilOf(changedAt: Date, waitDays: number): Date {
  return new Date(startOfDayDhaka(changedAt).getTime() + waitDays * DAY_MS);
}

/** The day the next own change may be made, or null when one may be made now. */
export function nextChangeOn(waitUntil: Date | null, now: Date): string | null {
  return waitUntil !== null && waitUntil > now ? dhakaDate(waitUntil) : null;
}

/** How many days the old link was held for (its last day less the change's day), for SLC-12's under-8-days rule. */
export function heldDays(changedAt: Date, worksUntil: Date): number {
  return Math.round((worksUntil.getTime() - startOfDayDhaka(changedAt).getTime()) / DAY_MS) - 1;
}
