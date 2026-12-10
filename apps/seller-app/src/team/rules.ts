import { ApiClientError } from '@lytronix/api-client';
import { initialOf } from '../customers/rules';
import type { Viewer } from '../hub/model';
import { localPhone, taka } from '../hub/rules';
import type {
  RoleSummary,
  SeatUsage,
  StaffBody,
  StaffChange,
  StaffMember,
  UsageSuggestions,
} from './model';
import { tw, type TeamWordKey } from './words';

export { initialOf };

/**
 * STF-11: whoever holds a permission may use it; the owner holds every one. The team's permissions (staff:read,
 * staff:manage) aren't among the app's `Permission` names, so they are asked by their text here.
 */
export function holds(viewer: Viewer, permission: string): boolean {
  return viewer.isOwner || viewer.permissions.includes(permission);
}

/** F-03's lead (STF-02): the seats in use against the plan's, the owner's among them; unlimited seats say so. */
export function seatsLine(seats: SeatUsage): string {
  return seats.total === null
    ? tw('seatsUnlimited', { used: seats.used })
    : tw('seats', { used: seats.used, total: seats.total });
}

/**
 * STF-02: whether every seat is in use. Seats count the owner, so a plan with one seat (a plan that sets none gets
 * the owner's one, from the server) is full with the owner alone; unlimited seats never fill.
 */
export function seatsFull(seats: SeatUsage | null | undefined): boolean {
  return seats !== null && seats !== undefined && seats.total !== null && seats.used >= seats.total;
}

/** How many more people a plan's seats take (null: no limit). */
export function seatsFree(seats: SeatUsage): number | null {
  return seats.total === null ? null : Math.max(0, seats.total - seats.used);
}

/** A phone as the list shows it, one run of digits (01711234567); the server keeps +8801711234567. */
export function phoneShown(phone: string | null): string {
  if (phone === null) return '';
  return localPhone(phone) ?? phone;
}

/** A typed phone as the server takes it, +8801XXXXXXXXX; null while it isn't a whole Bangladeshi mobile number. */
export function phoneForServer(typed: string): string | null {
  const local = localPhone(typed);
  return local === null ? null : `+88${local}`;
}

/** A person as the list names them: their name, else their phone (the web's personLabel). */
export function personLabel(member: Pick<StaffMember, 'name' | 'phone'>): string {
  return member.name ?? phoneShown(member.phone);
}

/** The owner first, then the active, then the rest, each group as the server lists it (the web's sortPeople). */
export function sortPeople(members: readonly StaffMember[]): StaffMember[] {
  return [...members].sort(
    (a, b) => Number(b.isOwner) - Number(a.isOwner) || Number(b.active) - Number(a.active),
  );
}

/** The roles' names a member holds, in the server's order of the roles. */
export function roleNamesOf(roleIds: readonly string[], roles: readonly RoleSummary[]): string[] {
  return roleIds
    .map((id) => roles.find((role) => role.id === id)?.name)
    .filter((name): name is string => name !== undefined);
}

/**
 * F-03's row: the line under the name (the phone, digits together, and the web's "ইনঅ্যাক্টিভ" and "পাসওয়ার্ড সেট
 * হয়নি" marks) and the tag on its right (মালিক, else the roles held, else "কোনো রোল নেই").
 */
export function memberRow(
  member: StaffMember,
  roles: readonly RoleSummary[],
): { title: string; sub: string; tag: string; owner: boolean } {
  const marks = [
    member.name !== null ? phoneShown(member.phone) : '',
    member.active ? '' : tw('off'),
    member.active && member.mustSetPassword && !member.isOwner ? tw('noPassword') : '',
  ].filter((part) => part !== '');
  const names = roleNamesOf(member.roleIds, roles);
  return {
    title: personLabel(member),
    sub: marks.join(' · '),
    tag: member.isOwner ? tw('owner') : names.length > 0 ? names.join(', ') : tw('noRole'),
    owner: member.isOwner,
  };
}

/** What the roles box says: the roles picked, or "কোনো রোল নেই". */
export function rolesText(roleIds: readonly string[], roles: readonly RoleSummary[]): string {
  const names = roleNamesOf(roleIds, roles);
  return names.length > 0 ? names.join(', ') : tw('noRole');
}

/** A role ticked or unticked in the picker. */
export function toggledId(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((each) => each !== id) : [...ids, id];
}

/** What F-04 has typed. */
export interface StaffForm {
  phone: string;
  name: string;
  password: string;
  roleIds: string[];
}

/** POST /staff's body from F-04 (STF-01), or the phone's problem: the name is left out when blank. */
export function staffBody(form: StaffForm): { body: StaffBody } | { error: 'phone' } {
  const phone = phoneForServer(form.phone);
  if (phone === null) return { error: 'phone' };
  const name = form.name.trim();
  return {
    body: {
      phone,
      password: form.password,
      ...(name === '' ? {} : { name }),
      roleIds: [...form.roleIds],
    },
  };
}

/** PATCH /staff/:id's body from the edit sheet: a blank name clears it, the roles as ticked. */
export function staffChange(name: string, roleIds: readonly string[]): StaffChange {
  const trimmed = name.trim();
  return { name: trimmed === '' ? null : trimmed, roleIds: [...roleIds] };
}

/** Letters and digits that cannot be taken for one another when read out or copied: no 0 or o, no 1, l or i. */
export const PASSWORD_LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';

/** A random whole number below `below`, from the phone's secure source where it has one. */
function secureBelow(below: number): number {
  const source = (
    globalThis as {
      crypto?: { getRandomValues?: (array: Uint32Array) => Uint32Array };
    }
  ).crypto;
  const value = source?.getRandomValues
    ? (source.getRandomValues(new Uint32Array(1))[0] ?? 0)
    : Math.floor(Math.random() * 0xffffffff);
  return value % below;
}

/**
 * The first password an owner reads out to a new staff member (STF-01, STF-13), as the web makes it
 * (apps/dashboard/src/lib/first-password.ts): two random groups of four, `k7m4-p9qx`, sayable over the phone and
 * inside the platform's length rule. Changed at the first sign-in (AUTH-19).
 */
export class FirstPassword {
  constructor(private readonly randomBelow: (below: number) => number = secureBelow) {}

  suggest(): string {
    const group = (): string =>
      Array.from({ length: 4 }, () =>
        PASSWORD_LETTERS.charAt(this.randomBelow(PASSWORD_LETTERS.length)),
      ).join('');
    return `${group()}-${group()}`;
  }
}

export const firstPassword = new FirstPassword();

/** Whether a first password is one the web would make: two groups of four from PASSWORD_LETTERS. */
export function isFirstPassword(password: string): boolean {
  return /^[abcdefghjkmnpqrstuvwxyz23456789]{4}-[abcdefghjkmnpqrstuvwxyz23456789]{4}$/.test(
    password,
  );
}

/** One permission's switch (the web's PERMISSION_ROWS), with "ক্রেডিট খরচ করে" under paying. */
export interface PermissionRow {
  permission: string;
  label: TeamWordKey;
  note?: TeamWordKey;
}

/**
 * F-05: the web's permissions (STF-07, PERMISSION_ROWS), each in its words, under the sketch's groups: the orders and
 * customers, the products and stock, the money, then the team and the shop. Only the rows the web offers.
 */
export const PERMISSION_GROUPS: readonly { title: TeamWordKey; rows: readonly PermissionRow[] }[] =
  [
    {
      title: 'grpOrders',
      rows: [
        { permission: 'orders:read', label: 'pmOrdersRead' },
        { permission: 'orders:manage', label: 'pmOrdersManage' },
        { permission: 'orders:delete', label: 'pmOrdersDelete' },
        { permission: 'customers:read', label: 'pmCustomersRead' },
        { permission: 'customers:manage', label: 'pmCustomersManage' },
      ],
    },
    {
      title: 'grpProducts',
      rows: [
        { permission: 'products:read', label: 'pmProductsRead' },
        { permission: 'products:manage', label: 'pmProductsManage' },
        { permission: 'inventory:read', label: 'pmStockRead' },
        { permission: 'inventory:manage', label: 'pmStockManage' },
      ],
    },
    {
      title: 'grpMoney',
      rows: [
        { permission: 'balance:read', label: 'pmBalanceRead' },
        { permission: 'balance:manage', label: 'pmBalanceManage' },
        { permission: 'payments:read', label: 'pmPaymentsRead' },
        { permission: 'payments:manage', label: 'pmPaymentsManage', note: 'spends' },
      ],
    },
    {
      title: 'grpShop',
      rows: [
        { permission: 'staff:read', label: 'pmStaffRead' },
        { permission: 'staff:manage', label: 'pmStaffManage' },
        { permission: 'audit:read', label: 'pmAudit' },
        { permission: 'settings:manage', label: 'pmSettings' },
        { permission: 'keys:manage', label: 'pmKeys' },
      ],
    },
  ];

/** The rows in the web's own order (PERMISSION_ROWS), for a role's line. */
const WEB_ORDER: readonly string[] = [
  'orders:read',
  'orders:manage',
  'orders:delete',
  'customers:read',
  'customers:manage',
  'products:read',
  'products:manage',
  'inventory:read',
  'inventory:manage',
  'keys:manage',
  'staff:read',
  'staff:manage',
  'balance:read',
  'balance:manage',
  'payments:read',
  'payments:manage',
  'audit:read',
  'settings:manage',
];

const ROWS: ReadonlyMap<string, PermissionRow> = new Map(
  PERMISSION_GROUPS.flatMap((group) => group.rows).map((row) => [row.permission, row]),
);

// A "see" permission and the "change" one that goes with it: a role holding both says only the second.
const CHANGES: Readonly<Record<string, string>> = {
  'orders:read': 'orders:manage',
  'customers:read': 'customers:manage',
  'products:read': 'products:manage',
  'inventory:read': 'inventory:manage',
  'staff:read': 'staff:manage',
  'balance:read': 'balance:manage',
  'payments:read': 'payments:manage',
};

/** What a role lets someone do, from its permissions in the editor's words (the web's roleLine). */
export function roleLine(permissions: readonly string[]): string {
  const held = new Set(permissions);
  return WEB_ORDER.filter((permission) => {
    if (!held.has(permission)) return false;
    const change = CHANGES[permission];
    return change === undefined || !held.has(change);
  })
    .map((permission) => {
      const row = ROWS.get(permission);
      return row ? tw(row.label) : '';
    })
    .filter((words) => words !== '')
    .join(' · ');
}

/** "1 জন", "3 জন" (one person said as one in English). */
export function holdersText(count: number): string {
  return count === 1 ? tw('holdersOne', { count }) : tw('holders', { count });
}

/**
 * Every permission the server knows (the validators' Permission), for a role's draft: one the server keeps that the
 * editor doesn't offer (chat, SMS, the listener…) stays as it is; anything else is dropped, as the web's draftOf does.
 */
export const KNOWN_PERMISSIONS: ReadonlySet<string> = new Set([
  'audit:read',
  'balance:read',
  'balance:manage',
  'chat:read',
  'chat:reply',
  'chat:manage',
  'couriers:manage',
  'customers:read',
  'customers:manage',
  'fraud:read',
  'fraud:manage',
  'inventory:read',
  'inventory:manage',
  'keys:manage',
  'listener:read',
  'listener:manage',
  'notices:read',
  'orders:read',
  'orders:manage',
  'orders:delete',
  'payments:read',
  'payments:manage',
  'payments:verify',
  'products:read',
  'products:manage',
  'settings:manage',
  'sms:read',
  'sms:manage',
  'staff:read',
  'staff:manage',
  'wallets:read',
  'wallets:manage',
  'webhooks:read',
  'webhooks:manage',
]);

/** A role as the editor holds it while it is changed. */
export interface RoleDraft {
  name: string;
  permissions: string[];
}

export const EMPTY_ROLE: RoleDraft = { name: '', permissions: [] };

export function draftOf(role: RoleSummary): RoleDraft {
  return {
    name: role.name,
    permissions: role.permissions.filter((each) => KNOWN_PERMISSIONS.has(each)),
  };
}

/** The draft with one permission ticked or unticked. */
export function toggled(draft: RoleDraft, permission: string): RoleDraft {
  return {
    ...draft,
    permissions: draft.permissions.includes(permission)
      ? draft.permissions.filter((each) => each !== permission)
      : [...draft.permissions, permission],
  };
}

/** POST or PATCH /roles's body, or the name's problem. */
export function roleBody(
  draft: RoleDraft,
): { body: { name: string; permissions: string[] } } | { error: 'name' } {
  const name = draft.name.trim();
  if (name === '') return { error: 'name' };
  return { body: { name, permissions: [...draft.permissions] } };
}

/** Whether the draft differs from the role saved (the foot's সেভ করুন waits for a change). */
export function draftChanged(draft: RoleDraft, role: RoleSummary | null): boolean {
  if (role === null) return true;
  const saved = draftOf(role);
  if (draft.name.trim() !== saved.name) return true;
  const a = [...draft.permissions].sort();
  const b = [...saved.permissions].sort();
  return a.length !== b.length || a.some((each, index) => each !== b[index]);
}

/** A refusal for want of a free seat (STF-02, STF-04): the seat-full dialog opens instead of an error line. */
export function refusedForSeat(error: unknown): boolean {
  return error instanceof ApiClientError && error.code === 'plan_limit_reached';
}

/** STF-09: how many still hold a role the server refused to delete, or null for another refusal. */
export function heldBy(error: unknown, fallback: number): number | null {
  if (!(error instanceof ApiClientError) || error.code !== 'conflict') return null;
  const holders = Number(error.details['holders'] ?? fallback);
  return Number.isFinite(holders) ? holders : fallback;
}

/** STF-04: the ways to a seat the shop's usage suggests: the seat add-on with its monthly price, and a plan. */
export interface SeatWays {
  seat: { key: string; monthly: number } | null;
  plan: { planId: string; name: string } | null;
}

export function seatWays(usage: UsageSuggestions | null | undefined): SeatWays {
  const ways: SeatWays = { seat: null, plan: null };
  const suggestions = usage?.suggestions;
  if (!suggestions) return ways;
  for (const suggestion of [suggestions.first, suggestions.alternative]) {
    if (suggestion?.kind === 'plan')
      ways.plan ??= { planId: suggestion.planId, name: suggestion.name };
    if (suggestion?.kind !== 'addons') continue;
    const item = suggestion.items.find((each) => each.metric === 'seats');
    if (item) ways.seat ??= { key: item.key, monthly: item.monthly / item.quantity };
  }
  return ways;
}

/** What needed the seat: adding someone, or reactivating someone by name. */
export type SeatAsk = { kind: 'add' } | { kind: 'reactivate'; name: string };

/**
 * F-06's words (the web's seatFullText): what is in use, then the ways out the shop has -- or, to someone who may not
 * pay, the one they can take.
 */
export function seatFullText(
  ask: SeatAsk,
  seats: { used: number; total: number },
  ways: SeatWays,
  canPay: boolean,
): string {
  const lead =
    ask.kind === 'add'
      ? tw('stAddFullLead', { total: seats.total })
      : tw('stReactFullLead', { name: ask.name, used: seats.used, total: seats.total });
  if (!canPay) return `${lead} ${tw('stWaysNoPay')}`;
  const words = { price: ways.seat ? taka(ways.seat.monthly) : '', plan: ways.plan?.name ?? '' };
  const which = ways.seat ? (ways.plan ? 'Both' : 'Seat') : ways.plan ? 'Plan' : 'None';
  const key = `${ask.kind === 'add' ? 'stAddWays' : 'stWays'}${which}` as TeamWordKey;
  return `${lead} ${tw(key, words)}`;
}

/** Who may pay for a seat or a plan (the web's canPay: payments read and manage). */
export function canPay(viewer: Viewer): boolean {
  return holds(viewer, 'payments:manage') && holds(viewer, 'payments:read');
}
