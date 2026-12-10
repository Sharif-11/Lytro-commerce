import type { TaxClass, TaxClasses } from './model';
import { tw } from './words';

/** A rate as typed: 0 to 100, up to two decimals (the web's RATE). */
const RATE = /^\d{1,3}(\.\d{1,2})?$/;

export function rateOf(typed: string): number | null {
  const value = typed.trim();
  return RATE.test(value) && Number(value) <= 100 ? Number(value) : null;
}

/** "5.00" as the row writes it: "5". */
export function rateText(rate: string): string {
  return String(Number(rate));
}

/** A class's row: its name, its rate and whether new products start with it. */
export function classRows(
  taxes: TaxClasses,
): { id: string; name: string; sub: string; isDefault: boolean; each: TaxClass }[] {
  return taxes.classes.map((each) => ({
    id: each.id,
    name: each.name,
    sub: `${rateText(each.rate)}%`,
    isDefault: each.id === taxes.defaultId,
    each,
  }));
}

/** The default's name, or ট্যাক্স নেই. */
export function defaultName(taxes: TaxClasses): string {
  return taxes.classes.find((each) => each.id === taxes.defaultId)?.name ?? tw('none');
}

/** A new class can be saved: a name, and a rate the server takes. */
export function newClassReady(name: string, rate: string): boolean {
  return name.trim() !== '' && rateOf(rate) !== null;
}

/** The rate's problem as typed (shown once something is typed): null when it's good. */
export function rateProblem(rate: string): string | null {
  return rate.trim() !== '' && rateOf(rate) === null ? tw('rateHelp') : null;
}

/** A change sends only what changed; nothing changed closes the sheet without a call. */
export function changeOf(
  each: TaxClass,
  name: string,
  rate: string,
): { name?: string; rate?: number } | null {
  const typed = name.trim();
  const value = rateOf(rate);
  if (typed === '' || value === null) return null;
  const change = {
    ...(typed !== each.name ? { name: typed } : {}),
    ...(value !== Number(each.rate) ? { rate: value } : {}),
  };
  return Object.keys(change).length === 0 ? null : change;
}

/** The class just made, found by its name (the answer names no new id; a name is the shop's alone, whatever its case). */
export function madeClass(after: TaxClasses, name: string): TaxClass | null {
  const typed = name.trim().toLowerCase();
  return after.classes.find((each) => each.name.toLowerCase() === typed) ?? null;
}
