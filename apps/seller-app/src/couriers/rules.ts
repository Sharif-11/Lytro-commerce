import { PICKUP_STORE_ADDRESS_MIN, PICKUP_STORE_NAME_MIN } from '@lytronix/validators/common';
import { currentLanguage } from '../i18n';
import type { CourierKey, Viewer } from '../hub/model';
import { localPhone } from '../hub/rules';
import type {
  ConnectBody,
  CourierAdapter,
  CourierConnection,
  NewPickupStore,
  PickupStore,
} from './model';
import { crw, type CourierWordKey } from './words';

/**
 * E1's couriers (F-08, F-09, the web's couriers/connection), the rules the screens show: who may do what, each
 * courier's card and lines, what a connect sheet asks for and sends, the pickup store's form. The web's own rules
 * (apps/dashboard/src/views/couriers), kept free of React Native so they are tested on their own.
 */

/**
 * STF-11 for the permissions the app's Permission list doesn't name yet (couriers:manage, fraud:*): the owner holds every
 * one; staff hold what their roles give. Any one of `permissions` is enough.
 */
export function holds(viewer: Viewer, ...permissions: string[]): boolean {
  return viewer.isOwner || permissions.some((each) => viewer.permissions.includes(each));
}

/** Connecting, its keys, its store, the default and disconnecting: couriers:manage. */
export function managesCouriers(viewer: Viewer): boolean {
  return holds(viewer, 'couriers:manage');
}

/** Who sees the couriers at all (Settings' row): who may connect them, or book with them. */
export function seesCouriers(viewer: Viewer): boolean {
  return holds(viewer, 'couriers:manage', 'orders:manage');
}

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_HOURS = 24;
// Past this, hours read better as days: "3 days", not "72 hours" (the web's spanWords).
const HOURS_BEFORE_DAYS = 48;

/** A span of time in words, for "শেষ 2 দিন আগে" (the web's spanWords): minutes, hours, then days. */
export function spanText(sinceIso: string, now: Date): string {
  const english = currentLanguage() === 'en';
  const words = (many: CourierWordKey, one: CourierWordKey, count: number): string =>
    crw(english && count === 1 ? one : many, { count });
  const minutes = Math.max(
    1,
    Math.round((now.getTime() - new Date(sinceIso).getTime()) / MINUTE_MS),
  );
  if (minutes < HOUR_MINUTES) return words('lpMinutes', 'lpMinutesOne', minutes);
  const hours = Math.round(minutes / HOUR_MINUTES);
  if (hours < HOURS_BEFORE_DAYS) return words('lpHours', 'lpHoursOne', hours);
  return words('lpDays', 'lpDaysOne', Math.round(hours / DAY_HOURS));
}

/** A line's colour: the web's success, warning and plain tones. */
export type LineTone = 'ok' | 'warn' | 'bad' | 'plain';

/**
 * Whether a connection's messages arrive (CRR-02, CRR-15, D6-3; the web's messageLine), or that Pathao refused its
 * login: arriving with when the last came; arriving without the token, or the night check finding news no message
 * brought; none yet.
 */
export function messageLine(
  connection: CourierConnection,
  now: Date,
): { text: string; tone: LineTone } {
  if (connection.state === 'login_refused') return { text: crw('crLoginEnded'), tone: 'bad' };
  if (connection.messagesMissedAt !== null) return { text: crw('crMsgBroken'), tone: 'warn' };
  switch (connection.messages) {
    case 'token_missing':
      return { text: crw('crMsgToken'), tone: 'warn' };
    case 'arriving':
      return {
        text: crw('crMsgArriving', {
          t: connection.lastMessageAt ? spanText(connection.lastMessageAt, now) : '',
        }),
        tone: 'ok',
      };
    case 'none_yet':
      return { text: crw('crMsgNone'), tone: 'plain' };
  }
}

/** A card's tag: ডিফল্ট, কানেক্টেড (the sketch's, for another connected courier), রিটায়ার হচ্ছে. */
export interface CardTag {
  label: string;
  tone: 'default' | 'ok' | 'warn';
}

/** One card of F-08: a connected courier (its tags and lines) or one still to connect (what it asks for). */
export type CourierCard =
  | {
      kind: 'connected';
      key: CourierKey;
      name: string;
      tags: CardTag[];
      lines: { text: string; tone: LineTone }[];
      /** Opens its own page (couriers:manage); staff who may only book see the card alone. */
      opens: boolean;
    }
  | { kind: 'offered'; key: CourierKey; name: string; asks: string; adapter: CourierAdapter };

const ASKS_WORD: Record<CourierKey, CourierWordKey> = {
  steadfast: 'crAsksSteadfast',
  pathao: 'crAsksPathao',
  redx: 'crAsksRedX',
};

/**
 * F-08's cards, as the web lists them: the connected couriers first (the server's order), each with its tags, its
 * pickup store and its messages; then, for whoever may connect them, the couriers still to connect with what each asks
 * for. A retiring courier is offered only to a shop already connected to it (the server leaves it out otherwise).
 */
export function courierCards(
  connections: readonly CourierConnection[],
  adapters: readonly CourierAdapter[],
  manage: boolean,
  now: Date,
): CourierCard[] {
  const connected: CourierCard[] = connections.map((connection) => {
    const tags: CardTag[] = [];
    if (connection.isDefault) tags.push({ label: crw('crDefault'), tone: 'default' });
    else tags.push({ label: crw('crConnected'), tone: 'ok' });
    if (connection.retiring) tags.push({ label: crw('crRetiring'), tone: 'warn' });
    const lines: { text: string; tone: LineTone }[] = [];
    if (connection.pickupStore)
      lines.push({
        text: crw('storeLine', { label: crw('crStore'), name: connection.pickupStore.name }),
        tone: 'plain',
      });
    lines.push(messageLine(connection, now));
    return {
      kind: 'connected',
      key: connection.courierKey,
      name: connection.name,
      tags,
      lines,
      opens: manage,
    };
  });
  if (!manage) return connected;
  const offered: CourierCard[] = adapters
    .filter((adapter) => !connections.some((each) => each.courierKey === adapter.key))
    .map((adapter) => ({
      kind: 'offered',
      key: adapter.key,
      name: adapter.name,
      asks: crw(ASKS_WORD[adapter.key]),
      adapter,
    }));
  return [...connected, ...offered];
}

/** A retiring courier's banner (Slice 6.6): the shop's default now where it moved, else what to connect instead. */
export function retiringText(
  retiring: CourierConnection,
  connections: readonly CourierConnection[],
  names: Partial<Record<CourierKey, string>>,
  standalone = false,
): string {
  const current = standalone
    ? undefined
    : connections.find((each) => each.isDefault && each.courierKey !== retiring.courierKey);
  if (current) return crw('crRetiringMoved', { c: retiring.name, s: current.name });
  const suggested = retiring.suggestedKey ? (names[retiring.suggestedKey] ?? '') : '';
  return crw('crRetiringB', { c: retiring.name, s: suggested });
}

/** The couriers by name, for a key alone (the web's COURIER_NAME). */
export const COURIER_NAME: Readonly<Record<CourierKey, string>> = {
  steadfast: 'Steadfast',
  pathao: 'Pathao',
  redx: 'RedX',
};

/** What connecting is for: a new connection, new keys for one, or Pathao's login again. */
export type ConnectMode = 'connect' | 'replace' | 'login';

/** The fields a connect sheet asks for: all the courier's, or only Pathao's email and password to log in again. */
export function connectFields(adapter: CourierAdapter, mode: ConnectMode): string[] {
  return mode === 'login'
    ? adapter.credentialFields.filter((field) => field === 'username' || field === 'password')
    : [...adapter.credentialFields];
}

/**
 * Whether the sheet can be sent: a new connection needs every field; new keys need what is typed (a blank one keeps
 * what is saved); a login again needs the password.
 */
export function connectReady(
  fields: readonly string[],
  values: Readonly<Record<string, string>>,
  mode: ConnectMode,
): boolean {
  const filled = (field: string): boolean => (values[field] ?? '').trim() !== '';
  if (mode === 'connect') return fields.length > 0 && fields.every(filled);
  if (mode === 'login') return filled('password');
  return fields.some(filled);
}

/** POST /couriers/connections's body: each field trimmed, a blank one sent blank (it keeps what is saved). */
export function connectBody(
  key: CourierKey,
  fields: readonly string[],
  values: Readonly<Record<string, string>>,
): ConnectBody {
  return {
    courierKey: key,
    credentials: Object.fromEntries(fields.map((field) => [field, (values[field] ?? '').trim()])),
  };
}

/** A field's name as the courier's own panel names it (the web's FIELD_LABEL). */
export function fieldLabel(field: string): string {
  switch (field) {
    case 'apiKey':
      return 'API key';
    case 'secretKey':
      return 'Secret key';
    case 'clientId':
      return 'Client ID';
    case 'clientSecret':
      return 'Client secret';
    case 'apiToken':
      return 'API token';
    case 'username':
      return crw('crEmail');
    case 'password':
      return crw('crPassword');
    default:
      return field;
  }
}

/** SEC-08: every key, secret and password is masked as it is typed; only the login's email and Pathao's client ID show. */
export function isSecret(field: string): boolean {
  return field !== 'username' && field !== 'clientId';
}

/** The sheet's title and its lead, by what it is for. */
export function connectWords(
  adapter: CourierAdapter,
  mode: ConnectMode,
): { title: string; lead: string; button: string } {
  const LEAD: Record<CourierKey, CourierWordKey> = {
    steadfast: 'crSfLead',
    pathao: 'crPtLead',
    redx: 'crRxLead',
  };
  if (mode === 'login')
    return { title: crw('crLoginT'), lead: crw('crLoginD'), button: crw('crLogIn') };
  if (mode === 'replace')
    return { title: crw('crReplace'), lead: crw('crReplaceD'), button: crw('crTestConnect') };
  return {
    title: crw('crConnectT', { c: adapter.name }),
    lead: crw(LEAD[adapter.key]),
    button: crw('crTestConnect'),
  };
}

/**
 * Why the courier refused (the web's ConnectRefusal): Steadfast locks a key out after 10 failures in 5 minutes, so
 * Lytro stops at 5; another limit in the server's words; the courier's own sentence; else the server's.
 */
export function refusalText(
  failure: { code: string | null; text: string; details: Record<string, unknown> },
  adapter: CourierAdapter,
): string {
  if (failure.code === 'rate_limited' && adapter.key === 'steadfast')
    return crw('crTooMany', { c: adapter.name });
  const said = failure.details.courierMessage;
  if (failure.code === 'conflict' && typeof said === 'string')
    return crw('crRefused', { c: adapter.name, m: said });
  return failure.text;
}

/** RedX's address carries its key inside it, so only Steadfast and Pathao take the token; Pathao calls it Secret. */
export function tokenLabel(key: CourierKey): string | null {
  return key === 'redx' ? null : key === 'pathao' ? crw('crSecret') : crw('crToken');
}

/** The paste steps, numbered, naming the panel's own menu words (agreed 2026-11-06). */
export function pasteSteps(key: CourierKey): string[] {
  const STEPS: Record<CourierKey, CourierWordKey[]> = {
    steadfast: ['crSf1', 'crSf2', 'crSf3', 'crSf4'],
    pathao: ['crPt1', 'crPt2', 'crPt3', 'crPt4'],
    redx: ['crRx1', 'crRx2', 'crRx3'],
  };
  return STEPS[key].map((step) => crw(step));
}

/** The pickup store row's line: its name, or that none is chosen (RedX then takes its own default). */
export function storeSub(connection: CourierConnection): string {
  return (
    connection.pickupStore?.name ??
    (connection.courierKey === 'redx' ? crw('crStoreNoneRedx') : crw('crStoreNone'))
  );
}

/**
 * The default's switch (CRR-05): a shop always has one default, so only turning a courier on moves it; turning the
 * default off does nothing (another courier's switch moves it). Answers whether to send the change.
 */
export function defaultChange(connection: CourierConnection, on: boolean): boolean {
  return on && !connection.isDefault;
}

/** The store sheet's state: the chosen store (a tap, else the courier's), whether Save can go, and the store in use. */
export function storeChoice(
  stores: readonly PickupStore[],
  chosenId: string | null,
  tapped: string | null,
): { picked: string | null; canSave: boolean; current: string | null } {
  const picked = tapped ?? chosenId;
  const pickedStore = stores.find((store) => store.id === picked);
  return {
    picked,
    canSave: picked !== null && picked !== chosenId && pickedStore?.active === true,
    current: stores.find((store) => store.id === chosenId)?.name ?? null,
  };
}

/** A new pickup store as typed (the web's NewStoreSheet draft). */
export interface StoreDraft {
  storeName: string;
  contactName: string;
  contactNumber: string;
  cityId: string;
  zoneId: string;
  areaId: string;
  storeAddress: string;
  use: boolean;
}

export function newStoreDraft(personName: string | null): StoreDraft {
  return {
    storeName: '',
    contactName: personName ?? '',
    contactNumber: '',
    cityId: '',
    zoneId: '',
    areaId: '',
    storeAddress: '',
    use: true,
  };
}

/** What the courier would refuse, said here first, field by field (the web's `mine`). */
export function storeProblems(draft: StoreDraft): Partial<Record<keyof StoreDraft, string>> {
  const problems: Partial<Record<keyof StoreDraft, string>> = {};
  if (draft.storeName.trim().length < PICKUP_STORE_NAME_MIN)
    problems.storeName = crw('crStoreNameErr');
  if (draft.contactName.trim().length < PICKUP_STORE_NAME_MIN)
    problems.contactName = crw('crStoreNameErr');
  if (localPhone(draft.contactNumber) === null) problems.contactNumber = crw('crStorePhoneErr');
  if (draft.cityId === '') problems.cityId = crw('crStorePlaceErr');
  if (draft.zoneId === '') problems.zoneId = crw('crStorePlaceErr');
  if (draft.areaId === '') problems.areaId = crw('crStorePlaceErr');
  if (draft.storeAddress.trim().length < PICKUP_STORE_ADDRESS_MIN)
    problems.storeAddress = crw('crStoreAddrErr');
  return problems;
}

/** POST /couriers/connections/:key/stores's body: trimmed, the phone as the server keeps it (01XXXXXXXXX). */
export function newStoreBody(draft: StoreDraft): NewPickupStore {
  return {
    storeName: draft.storeName.trim(),
    contactName: draft.contactName.trim(),
    contactNumber: localPhone(draft.contactNumber) ?? draft.contactNumber,
    storeAddress: draft.storeAddress.trim(),
    cityId: draft.cityId,
    zoneId: draft.zoneId,
    areaId: draft.areaId,
    use: draft.use,
  };
}

/** The server's own field problems (ApiClientError's details.fields), by field. */
export function fieldProblems(details: Record<string, unknown>): Record<string, string> {
  const fields = details.fields;
  if (!Array.isArray(fields)) return {};
  const out: Record<string, string> = {};
  for (const entry of fields as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { field, message } = entry as { field?: unknown; message?: unknown };
    if (typeof field === 'string' && typeof message === 'string') out[field] = message;
  }
  return out;
}

/** After a new store: a toast and the sheet closed, the store waiting for the courier to switch it on, or kept. */
export function storeAddedOutcome(added: {
  stores: readonly PickupStore[];
  chosenId: string | null;
  addedId: string | null;
}): { kind: 'waiting'; id: string } | { kind: 'chosen' } | { kind: 'kept' } {
  const made = added.stores.find((store) => store.id === added.addedId);
  if (made && !made.active) return { kind: 'waiting', id: made.id };
  return added.chosenId !== null && added.chosenId === added.addedId
    ? { kind: 'chosen' }
    : { kind: 'kept' };
}

/** The courier's own page names it with its Default and Retiring tags only (the web's ConnectionName). */
export function pageTags(connection: CourierConnection): CardTag[] {
  const tags: CardTag[] = [];
  if (connection.isDefault) tags.push({ label: crw('crDefault'), tone: 'default' });
  if (connection.retiring) tags.push({ label: crw('crRetiring'), tone: 'warn' });
  return tags;
}

/** Slice 6.6: a courier back on Lytro, said for 7 days on the list. */
export function backTexts(connections: readonly CourierConnection[]): string[] {
  return connections
    .filter((each) => each.backSince !== null)
    .map((each) => crw('crBack', { c: each.name }));
}

/** A link's courier key (`/settings/couriers/<key>`), or null for one Lytro has no adapter for. */
export function courierKeyOf(text: string): CourierKey | null {
  return text === 'steadfast' || text === 'pathao' || text === 'redx' ? text : null;
}
