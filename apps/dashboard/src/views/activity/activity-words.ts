import {
  ACTIVITY_GROUPS,
  type ActivityGroup,
  ActorType,
  AuditAction,
  AuditResult,
} from '@lytronix/validators';
import { formatTaka } from '@lytronix/ui';
import type { ActivityEntry } from '@/types/activity';

type T = (key: string, options?: Record<string, unknown>) => string;

/** A chip on the Activity page: everything, one group of actions, or the failures. */
export type ActivityChip = 'all' | ActivityGroup | 'failed';

/** The chips in the prototype's order, each with its label. */
export const ACTIVITY_CHIPS: readonly { chip: ActivityChip; label: string }[] = [
  { chip: 'all', label: 'all' },
  { chip: 'signIns', label: 'fSignins' },
  { chip: 'staff', label: 'fStaff' },
  { chip: 'money', label: 'fMoney' },
  { chip: 'stock', label: 'fStock' },
  { chip: 'failed', label: 'fFailed' },
];

const FAILURE: string = AuditResult.Failure;

/** True when the entry records a refused or failed attempt (AUD-03), the only result the timeline shows. */
export const isFailure = (entry: ActivityEntry): boolean => entry.result === FAILURE;

/** AUD-04: what a chip asks the server for -- its group's actions, or the failures -- so a page is never filtered locally. */
export function filterOf(chip: ActivityChip): { actions?: readonly string[]; result?: string } {
  if (chip === 'all') return {};
  if (chip === 'failed') return { result: FAILURE };
  return { actions: ACTIVITY_GROUPS[chip] };
}

// The word for an actor with no name of its own; the entry's actor type is a plain string from the server.
const ACTOR_WORDS: Partial<Record<string, string>> = {
  [ActorType.PlatformSupport]: 'actorSupport',
  [ActorType.System]: 'actorSystem',
  [ActorType.ApiKey]: 'actorKey',
};

/** AUD-08: who the entry names -- the staff member, else Lytro support, the system or a key, never an operator. */
export function actorOf(entry: ActivityEntry, t: T): string {
  if (entry.actorName) return entry.actorName;
  return t(ACTOR_WORDS[entry.actorType] ?? 'actorSomeone');
}

function summaryOf(entry: ActivityEntry): Record<string, unknown> {
  return typeof entry.summary === 'object' && entry.summary !== null
    ? (entry.summary as Record<string, unknown>)
    : {};
}

const isFigure = (value: unknown): value is string | number =>
  typeof value === 'string' || typeof value === 'number';

/** The values a sentence may carry: who, the amount, and a shop link's two ends (SLC-18). */
export const SENTENCE_VALUES: readonly string[] = ['actor', 'amount', 'from', 'to'];

const SHOP_LINK_CHANGED: string = AuditAction.ShopLinkChanged;

/** A link's whole address as the sentence writes it (`megh-fashion.lytro.app`); a bare slug from the summary. */
type HostOf = (slug: string) => string;

/**
 * The entry's one sentence: who did what, or what a payment or a job did; the amount where the entry carries one. A shop
 * link's change names the link left and the link now, each as its whole address (SHOP-LINK-CHANGE-DESIGN SLC-18).
 */
export function sentenceOf(entry: ActivityEntry, t: T, hostOf: HostOf = (slug) => slug): string {
  const summary = summaryOf(entry);
  const amount = isFigure(summary['amount']) ? formatTaka(String(summary['amount'])) : '';
  const values: Record<string, unknown> = { actor: actorOf(entry, t), amount };
  if (entry.action === SHOP_LINK_CHANGED) {
    const from = summary['from'];
    const to = summary['to'];
    values['from'] = typeof from === 'string' ? hostOf(from) : '';
    values['to'] = typeof to === 'string' ? hostOf(to) : '';
  }
  return t(`act.${entry.action}`, { ...values, defaultValue: entry.action });
}

/** The line under it: what the entry was about, from its summary -- a name, or a stock change from one figure to another. */
export function detailOf(entry: ActivityEntry): string | null {
  // A shop link's change says its two ends in the sentence itself.
  if (entry.action === SHOP_LINK_CHANGED) return null;
  const summary = summaryOf(entry);
  const name = summary['name'] ?? summary['hostname'];
  if (typeof name === 'string' && name.trim() !== '') return name;
  const from = summary['from'];
  const to = summary['to'];
  if (isFigure(from) && isFigure(to)) return `${String(from)} → ${String(to)}`;
  return null;
}
