import { daysUntil } from '../billing/rules';
import type { MeShop, Viewer } from '../hub/model';
import { mw } from './words';

/**
 * The menu's and the settings' own rules (F-01, F-02), pure for the tests: who sees which row (STF-11: hidden, never
 * disabled, as the web's shell/hubs and settings rows), and the rows' lines.
 */

/** The owner holds every permission; staff hold what their roles give (the web's `allows`, any of these). */
export function allowsAny(viewer: Viewer, anyOf: readonly string[]): boolean {
  return viewer.isOwner || anyOf.length === 0 || anyOf.some((p) => viewer.permissions.includes(p));
}

/** The web's settings section (shell/hubs): whoever may change or read any one of its pages. */
export const SETTINGS_ANY_OF: readonly string[] = [
  'settings:manage',
  'keys:manage',
  'wallets:read',
  'listener:read',
  'couriers:manage',
  'orders:manage',
  'sms:read',
  'fraud:read',
];

/** The menu card's line: the person's name, their role (মালিক, or their roles), and the plan. */
export function whoLine(me: MeShop | null): string {
  if (me === null) return '';
  const role = me.isOwner
    ? mw('roleOwner')
    : (me.roles ?? []).length > 0
      ? (me.roles ?? []).join(', ')
      : mw('staffOf');
  return [me.name ?? '', role, planName(me)].filter((part) => part !== '').join(' · ');
}

/** The plan's name as the web's menu says it: ট্রায়াল on the trial, else the plan's own name. */
export function planName(me: MeShop | null): string {
  if (me?.tenant === null || me?.tenant === undefined) return '';
  return me.tenant.state === 'trial' ? mw('trial') : (me.tenant.planName ?? '');
}

/** বিলিং's line: the plan and the days left in it (the web's `ux2.mPlanS`), else the web's billing line. */
export function billingLine(me: MeShop | null, now: Date): string {
  const plan = planName(me);
  const end = me?.tenant?.periodEnd ?? null;
  if (plan === '' || end === null) return mw('billingSub');
  return mw('planDays', { plan, n: daysUntil(end, now) });
}

/** টিম's line: the seats in use against the plan's, the owner among them (`mTeamS`); none until read. */
export function seatsLine(seats: { used: number; total: number | null } | null): string {
  if (seats === null) return '';
  return seats.total === null
    ? mw('teamSeatsUnlimited', { used: seats.used })
    : mw('teamSeats', { used: seats.used, total: seats.total });
}

/** The tutorials' line: how many videos with a file this person hasn't watched, else the web's `menuSub`. */
export function tutorialsLine(
  parts: readonly { video: unknown; watched: boolean }[] | null,
): string {
  const fresh = (parts ?? []).filter((part) => part.video !== null && !part.watched).length;
  return fresh > 0 ? mw('tutorialsNew', { n: fresh }) : mw('tutorialsSub');
}

const twelve = (hour: number): number => (hour % 12 === 0 ? 12 : hour % 12);

/** The validators' `banglaPartOfDay`: the part of the day an hour falls in. */
function partOfDay(hour: number): string {
  if (hour < 5) return 'রাত';
  if (hour < 12) return 'সকাল';
  if (hour < 16) return 'দুপুর';
  if (hour < 19) return 'বিকাল';
  return 'রাত';
}

/** The web's `wholeHour(…, at)`: "সকাল 9টায়", or "9 am". */
export function wholeHour(hour: number, language: 'bn' | 'en'): string {
  return language === 'bn'
    ? `${partOfDay(hour)} ${String(twelve(hour))}টায়`
    : `${String(twelve(hour))} ${hour < 12 ? 'am' : 'pm'}`;
}

/** Lytro সাপোর্ট's line (the web's `useHelpSubLine`): the ways, and open now or when it opens. */
export function supportLine(
  hours: { opensHour: number; open: boolean },
  language: 'bn' | 'en',
): string {
  const ways = mw('waysBoth');
  return hours.open
    ? mw('supportOpen', { ways })
    : mw('supportOpens', { ways, at: wholeHour(hours.opensHour, language) });
}

/** ট্যাক্স's line on the settings (the web's `sTax*`): none, the default and how many, or how many. */
export function taxLine(
  taxes: { classes: readonly { id: string; name: string }[]; defaultId: string | null } | null,
): string {
  const classes = taxes?.classes ?? [];
  if (classes.length === 0) return mw('taxNone');
  const fallback = classes.find((each) => each.id === taxes?.defaultId);
  const one = classes.length === 1;
  return fallback
    ? mw(one ? 'taxDefaultOne' : 'taxDefault', { name: fallback.name, count: classes.length })
    : mw(one ? 'taxCountOne' : 'taxCount', { count: classes.length });
}

/** Where a settings row goes: a native screen (E1), or the dashboard's own page inside the app (E2's). */
export type SettingsTarget =
  | { screen: 'ShopDetails' | 'Delivery' | 'Categories' | 'Couriers' | 'PaymentMethods' }
  | { screen: 'Sms' | 'NotificationPrefs' | 'FraudChecks' | 'Tax' | 'Listener' | 'ApiKeys' }
  | { screen: 'Export' }
  | { web: string };

export interface SettingsRow {
  key: string;
  icon: string;
  title: string;
  sub: string;
  to: SettingsTarget;
}

export interface SettingsGroup {
  title: string;
  rows: SettingsRow[];
}

/**
 * F-02's groups, in the sketch's order, each row as the web's settings row (its title, line and who sees it). A group
 * with no row for this person goes. The storefront, brand, domain and Meta pages are E2's: the dashboard's page.
 */
export function settingsGroups(viewer: Viewer, taxSub: string): SettingsGroup[] {
  const may = (anyOf: readonly string[] | 'owner'): boolean =>
    anyOf === 'owner' ? viewer.isOwner : allowsAny(viewer, anyOf);
  const row = (
    key: string,
    icon: string,
    title: string,
    sub: string,
    to: SettingsTarget,
    anyOf: readonly string[] | 'owner',
  ): SettingsRow[] => (may(anyOf) ? [{ key, icon, title, sub, to }] : []);
  const groups: SettingsGroup[] = [
    {
      title: mw('gShop'),
      rows: [
        ...row('shop', 'store', mw('shop'), mw('shopSub'), { screen: 'ShopDetails' }, [
          'settings:manage',
        ]),
        ...row('brand', 'spark', mw('brand'), mw('brandSub'), { web: '/settings/brand' }, [
          'settings:manage',
        ]),
        ...row('delivery', 'truck', mw('delivery'), mw('deliverySub'), { screen: 'Delivery' }, [
          'settings:manage',
        ]),
        ...row('categories', 'box', mw('categories'), '', { screen: 'Categories' }, [
          'products:read',
        ]),
      ],
    },
    {
      title: mw('gOrdersMoney'),
      rows: [
        ...row('couriers', 'truck', mw('couriers'), mw('couriersSub'), { screen: 'Couriers' }, [
          'couriers:manage',
          'orders:manage',
        ]),
        ...row('methods', 'pay', mw('methods'), mw('methodsSub'), { screen: 'PaymentMethods' }, [
          'wallets:read',
        ]),
        ...row('sms', 'sms', mw('sms'), mw('smsSub'), { screen: 'Sms' }, ['sms:read']),
        ...row(
          'notifications',
          'bell',
          mw('notifications'),
          mw('notificationsSub'),
          { screen: 'NotificationPrefs' },
          [],
        ),
        ...row('fraud', 'shield', mw('fraud'), mw('fraudSub'), { screen: 'FraudChecks' }, [
          'fraud:read',
        ]),
        ...row('tax', 'receipt', mw('tax'), taxSub, { screen: 'Tax' }, ['settings:manage']),
      ],
    },
    {
      title: mw('gStoreLinks'),
      rows: [
        ...row(
          'storefront',
          'store',
          mw('storefront'),
          mw('storefrontSub'),
          { web: '/settings/storefront' },
          ['settings:manage'],
        ),
        ...row('domain', 'link', mw('domain'), '', { web: '/settings/storefront/domain' }, [
          'settings:manage',
        ]),
        ...row('ads', 'facebook', mw('ads'), mw('adsSub'), { web: '/settings/meta' }, [
          'settings:manage',
        ]),
        ...row('listener', 'call', mw('listener'), mw('listenerSub'), { screen: 'Listener' }, [
          'listener:read',
        ]),
        ...row('api', 'apps', mw('apiKeys'), mw('apiKeysSub'), { screen: 'ApiKeys' }, [
          'keys:manage',
        ]),
        ...row('export', 'download', mw('export'), mw('exportSub'), { screen: 'Export' }, 'owner'),
      ],
    },
  ];
  return groups.filter((group) => group.rows.length > 0);
}

/** F-01's rows, by who may see them (the web's menu sections, the sketch's help and you). */
export interface MenuRows {
  team: boolean;
  activity: boolean;
  billing: boolean;
  usage: boolean;
  notices: boolean;
  settings: boolean;
  ads: boolean;
}

export function menuRows(viewer: Viewer): MenuRows {
  return {
    team: allowsAny(viewer, ['staff:read']),
    activity: allowsAny(viewer, ['audit:read']),
    billing: allowsAny(viewer, ['payments:read']),
    usage: allowsAny(viewer, ['payments:read']),
    notices: allowsAny(viewer, ['notices:read']),
    // Notifications are everyone's own (the web's settings row with no permission), so Settings is too.
    settings: true,
    ads: allowsAny(viewer, ['settings:manage']),
  };
}
