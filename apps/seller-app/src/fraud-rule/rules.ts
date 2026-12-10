import { credits } from '../billing/rules';
import type { CourierConnection } from '../couriers/model';
import { holds } from '../couriers/rules';
import type { Viewer } from '../hub/model';
import { frw } from './words';

/**
 * F-16, Settings › Fake order check (the web's FraudRuleView; FRD-05, D7-50): every new COD order's phone checked by
 * itself, from a smallest amount if one is set; where the figures come from; what a check costs. Kept free of React
 * Native so it is tested on its own.
 */

/** GET/PUT /fraud-checks/rule. */
export interface FraudRule {
  codOrders: boolean;
  minAmount: string | null;
}

/** The rule is read with fraud:read; changed with fraud:manage (staff without it see it without the switch or Save). */
export function changesRule(viewer: Viewer): boolean {
  return holds(viewer, 'fraud:manage');
}

/** A smallest amount as typed: whole taka or up to two decimals. */
const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;

/** The rule's smallest amount as the field shows it: `500` for `500.00`, empty for none. */
export function amountText(amount: string | null): string {
  return amount === null ? '' : String(Number(amount));
}

/** What is wrong with the typed amount, or null: above ৳0 with at most two decimals, or empty. */
export function minProblem(typed: string): string | null {
  const text = typed.trim();
  if (text === '') return null;
  return AMOUNT.test(text) && Number(text) > 0 ? null : frw('p37FrRuleMinBad');
}

/** PUT /fraud-checks/rule's body: the smallest amount only while the check is on. */
export function ruleBody(on: boolean, typed: string): FraudRule {
  const text = typed.trim();
  return { codOrders: on, minAmount: on && text !== '' ? text : null };
}

/** Whether what is on the screen differs from the saved rule (the foot's সেভ করুন shows then). */
export function ruleChanged(saved: FraudRule, on: boolean, typed: string): boolean {
  if (saved.codOrders !== on) return true;
  if (!on) return false;
  const now = ruleBody(on, typed).minAmount;
  const before = saved.minAmount;
  if (now === null || before === null) return now !== before;
  return Number(now) !== Number(before);
}

/** Steadfast among the shop's couriers: true or false, or undefined while unknown (not read, or not allowed). */
export function steadfastConnected(
  connections: readonly CourierConnection[] | null,
): boolean | undefined {
  if (connections === null) return undefined;
  return connections.some((each) => each.courierKey === 'steadfast');
}

/** What a check costs, from Lytro's rate (null when the rate isn't read): free now, or the credits Steadfast's answer takes. */
export function costText(rates: readonly { key: string; value: string }[] | null): string | null {
  const rate = rates?.find((each) => each.key === 'fraud_check')?.value ?? null;
  if (rate === null) return null;
  return Number(rate) === 0 ? frw('p37FrCostD') : frw('p37FrCostRate', { c: credits(rate) });
}
