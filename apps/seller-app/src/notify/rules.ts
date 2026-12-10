import type { NotificationGroup, NotificationSwitch } from './model';
import { nw, nwOf } from './words';

/** The groups in the web's order (Part 37's `P37_KINDS`). */
export const GROUPS: readonly NotificationGroup[] = [
  'orders',
  'payments',
  'couriers',
  'stock',
  'media',
  'account',
];

/** One kind's row: its name and the line under it where the web draws one. */
export interface KindRow {
  kind: string;
  name: string;
  line: string | null;
  on: boolean;
  locked: boolean;
}

/** F-15's groups as the web lays them out: each with its kinds in the server's order; an empty group isn't drawn. */
export function prefGroups(
  kinds: readonly NotificationSwitch[],
): { group: NotificationGroup; title: string; rows: KindRow[] }[] {
  return GROUPS.flatMap((group) => {
    const rows = kinds
      .filter((each) => each.group === group)
      .map((each) => ({
        kind: each.kind,
        name: nwOf('nk', each.kind) ?? each.kind,
        line: nwOf('nkD', each.kind),
        on: each.on,
        locked: each.locked,
      }));
    return rows.length === 0 ? [] : [{ group, title: nw(`gr.${group}`), rows }];
  });
}

/**
 * PUT /notifications/preferences takes the whole list switched off: every unlocked kind that is off once this one is
 * flipped (the web's `flip`). Locked kinds are never sent.
 */
export function offAfter(
  kinds: readonly NotificationSwitch[],
  changed: string,
  on: boolean,
): string[] {
  return kinds
    .filter((each) => !each.locked && (each.kind === changed ? !on : !each.on))
    .map((each) => each.kind);
}

/** The kinds as they show at once, before the server answers (the switch moves on the tap). */
export function flipped(
  kinds: readonly NotificationSwitch[],
  changed: string,
  on: boolean,
): NotificationSwitch[] {
  return kinds.map((each) => (each.kind === changed && !each.locked ? { ...each, on } : each));
}

/** F-15's first row: the order tone and whether this phone shows notifications. */
export function soundLine(granted: boolean): string {
  return nw(granted ? 'soundOn' : 'soundOff');
}

/** The owner's email card: where the money and plan mail goes, or the way to add one. */
export function mailLine(email: string | null): string {
  return email ? nw('mailD', { e: email }) : nw('mailNone');
}

/** The language line: the language email and push come in. */
export function languageLine(language: 'bn' | 'en'): string {
  return nw('langLine', { l: nw(language === 'en' ? 'langEn' : 'langBn') });
}

/** S-07: a channel's line, how it sounds and shakes (the sketch's words); none for a channel the app doesn't name. */
export function channelLine(id: string): string {
  return nwOf('ch', id) ?? '';
}

/**
 * S-07's lead tile by channel (the sketch's `ch()`): new orders marigold with the order icon and the amber ▶, payments
 * blue, the chat teal, the rest grey.
 */
export function channelLook(id: string): { icon: string; bg: string; fg: string; main: boolean } {
  if (id.startsWith('new_order'))
    return { icon: 'orders', bg: '#ffefcc', fg: '#5a3c00', main: true };
  if (id.startsWith('payment')) return { icon: 'pay', bg: '#dde8ff', fg: '#0b3a7a', main: false };
  if (id.startsWith('lytro_chat'))
    return { icon: 'chat', bg: '#d3f2ee', fg: '#043b36', main: false };
  return { icon: 'bell', bg: '#e8efed', fg: '#3a4644', main: false };
}
