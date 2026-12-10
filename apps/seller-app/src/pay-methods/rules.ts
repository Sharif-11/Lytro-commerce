import {
  bdMobileNumber,
  PAYMENT_METHOD_TYPES,
  phoneShown,
  phoneShownInternational,
  walletNumber,
} from '@lytronix/validators/common';
import type {
  AccountMethod,
  BankAccountInput,
  GatewayTest,
  PaymentAccount,
  PaymentAccountInput,
  PaymentMethodInput,
  PaymentMethodRow,
  PaymentMethodsView,
  PaymentWay,
  RateValue,
  WalletType,
} from './model';
import { pw } from './words';

/**
 * Settings > Payment methods' rules (E1: F-10, F-11, F-37, F-38), the web's own (apps/dashboard/src/views/
 * payment-methods: index, method-card, account-sheets, gateway-sheet, words) with no React in them, so they are tested.
 */

/** A coloured `.st` tag (the sketch's tagS): its words and colours. */
export interface TagLook {
  label: string;
  bg: string;
  fg: string;
}

const GREEN = { bg: '#dcf2dc', fg: '#14521a' };
const GREY = { bg: '#e8efed', fg: '#3a4644' };
const AMBER = { bg: '#ffefcc', fg: '#5a3c00' };

/** A method's own name: the wallets' are brands, a bank transfer's is words. */
export function methodName(method: AccountMethod): string {
  switch (method) {
    case 'bkash':
      return 'bKash';
    case 'nagad':
      return 'Nagad';
    case 'rocket':
      return 'Rocket';
    case 'upay':
      return 'Upay';
    case 'bank':
      return pw('bank');
  }
}

export function typeWord(type: WalletType | null): string {
  switch (type) {
    case 'agent':
      return pw('agent');
    case 'merchant':
      return pw('merchant');
    case 'personal':
    case null:
      return pw('personal');
  }
}

/** What the customer does for each account type (the web's hint under the chips). */
export function typeHint(type: WalletType): string {
  return type === 'agent' ? pw('typeA') : type === 'merchant' ? pw('typeM') : pw('typeP');
}

/** F-38's order of the account types, as the sketch draws them. */
export const WALLET_TYPES: readonly WalletType[] = ['personal', 'merchant', 'agent'];

/** What an account is called on the page: its wallet number, digits together, or its bank account number. */
export function accountNumberOf(account: PaymentAccount): string {
  return account.number === null ? (account.accountNumber ?? '') : phoneShown(account.number);
}

/** An account as the server takes it back: every save sends the method's whole list (WAL-01). */
export function bodyOf(account: PaymentAccount): PaymentAccountInput {
  const shared = { id: account.id, accountName: account.accountName, active: account.active };
  if (account.number !== null) {
    return {
      ...shared,
      number: account.number,
      accountType: account.accountType ?? 'personal',
      ...(account.note !== null ? { note: account.note } : {}),
    };
  }
  return {
    ...shared,
    bankName: account.bankName ?? '',
    accountNumber: account.accountNumber ?? '',
    ...(account.branch !== null ? { branch: account.branch } : {}),
    ...(account.routingNumber !== null ? { routingNumber: account.routingNumber } : {}),
    ...(account.swiftCode !== null ? { swiftCode: account.swiftCode } : {}),
    ...(account.instructions !== null ? { instructions: account.instructions } : {}),
  };
}

/** The method's list with one account put in (a new one last) or changed in its place. */
export function listWith(
  row: PaymentMethodRow,
  account: PaymentAccount | null,
  body: PaymentAccountInput,
): PaymentMethodInput {
  const accounts = account
    ? row.accounts.map((each) => (each.id === account.id ? body : bodyOf(each)))
    : [...row.accounts.map(bodyOf), body];
  return { enabled: row.enabled, accounts };
}

/** The method's list with one account the active one (WAL-03: at most one). */
export function listActive(row: PaymentMethodRow, chosen: PaymentAccount): PaymentMethodInput {
  return {
    enabled: row.enabled,
    accounts: row.accounts.map((account) => ({
      ...bodyOf(account),
      active: account.id === chosen.id,
    })),
  };
}

/** The method's list without one account. */
export function listWithout(row: PaymentMethodRow, gone: PaymentAccount): PaymentMethodInput {
  return {
    enabled: row.enabled,
    accounts: row.accounts.filter((each) => each.id !== gone.id).map(bodyOf),
  };
}

/** The method switched on or off, its accounts kept as they are. */
export function listSwitched(row: PaymentMethodRow, on: boolean): PaymentMethodInput {
  return { enabled: on, accounts: row.accounts.map(bodyOf) };
}

/** The lengths a method's wallet number may have (Rocket's may carry a twelfth digit). */
export function lengthsOf(method: AccountMethod): readonly number[] {
  const types = PAYMENT_METHOD_TYPES as Record<string, { numberLengths: readonly number[] }>;
  return types[method]?.numberLengths ?? [11];
}

/** What a wallet's sheet typed: the number, the account's name, its type and the note. */
export interface WalletTyped {
  number: string;
  accountName: string;
  type: WalletType;
  note: string;
}

/**
 * A wallet account checked as the web's sheet checks it before saving: a number of the method's length starting 01,
 * and not one already saved for the method. The body keeps the account's id and whether it is active (a new one isn't).
 */
export function walletBody(
  row: PaymentMethodRow,
  account: PaymentAccount | null,
  typed: WalletTyped,
): { body: PaymentAccountInput } | { error: string } {
  const lengths = lengthsOf(row.method);
  const local = walletNumber(typed.number, lengths);
  if (local === null) return { error: pw('badNo', { digits: lengths.join(` ${pw('or')} `) }) };
  if (row.accounts.some((each) => each.id !== account?.id && each.number === local))
    return { error: pw('dupNo') };
  const note = typed.note.trim();
  return {
    body: {
      ...(account ? { id: account.id } : {}),
      accountName: typed.accountName.trim(),
      number: local,
      accountType: typed.type,
      ...(note === '' ? {} : { note }),
      active: account?.active ?? false,
    },
  };
}

/** Whether a wallet sheet can be sent: a number and a name typed. */
export function walletReady(typed: WalletTyped): boolean {
  return typed.number.trim() !== '' && typed.accountName.trim() !== '';
}

/** What a bank sheet typed. */
export interface BankTyped {
  bankName: string;
  accountName: string;
  accountNumber: string;
  branch: string;
  routingNumber: string;
  swiftCode: string;
  instructions: string;
}

export function bankReady(typed: BankTyped): boolean {
  return (
    typed.bankName.trim() !== '' &&
    typed.accountName.trim() !== '' &&
    typed.accountNumber.trim() !== ''
  );
}

/** A bank account as the server takes it (WAL-14): what's optional left out when empty. */
export function bankBody(account: PaymentAccount | null, typed: BankTyped): BankAccountInput {
  const optional = (value: string): string | undefined =>
    value.trim() === '' ? undefined : value.trim();
  const branch = optional(typed.branch);
  const routingNumber = optional(typed.routingNumber);
  const swiftCode = optional(typed.swiftCode);
  const instructions = optional(typed.instructions);
  return {
    ...(account ? { id: account.id } : {}),
    accountName: typed.accountName.trim(),
    bankName: typed.bankName.trim(),
    accountNumber: typed.accountNumber.trim(),
    ...(branch ? { branch } : {}),
    ...(routingNumber ? { routingNumber } : {}),
    ...(swiftCode ? { swiftCode } : {}),
    ...(instructions ? { instructions } : {}),
    active: account?.active ?? false,
  };
}

export function bankTypedOf(account: PaymentAccount | null): BankTyped {
  return {
    bankName: account?.bankName ?? '',
    accountName: account?.accountName ?? '',
    accountNumber: account?.accountNumber ?? '',
    branch: account?.branch ?? '',
    routingNumber: account?.routingNumber ?? '',
    swiftCode: account?.swiftCode ?? '',
    instructions: account?.instructions ?? '',
  };
}

/** The server's word on one of the saved list's fields, by the place this account has in that list. */
export function problemsAt(fields: Record<string, string>, index: number): Record<string, string> {
  const prefix = `accounts.${String(index)}.`;
  return Object.fromEntries(
    Object.entries(fields).flatMap(([field, message]) =>
      field.startsWith(prefix) ? [[field.slice(prefix.length), message]] : [],
    ),
  );
}

/** A typed phone as the server takes it (`+8801…`), however it is written; null when it isn't a Bangladeshi mobile. */
export function phoneToSend(typed: string): string | null {
  const local = bdMobileNumber(typed);
  return local === null ? null : `+88${local}`;
}

/** The number a code went to, as the web writes it: one run of digits with its country code. */
export function phoneSentTo(phone: string): string {
  return phoneShownInternational(phone);
}

/** A saved phone in a field, as people write it: `+8801712345678` → `01712345678`. */
export function phoneLocal(phone: string): string {
  return phoneShown(phone);
}

/** What a phone field takes as typed: digits, spaces, + and dashes. */
export function phoneTyped(text: string): string {
  return text.replace(/[^\d\s+-]/g, '');
}

/** A rate as the page writes a fee: two decimals, as the prototype's 1.00 and 0.10. */
export function feeOf(value: string | undefined): string {
  return value === undefined ? '–' : Number(value).toFixed(2);
}

export function feesOf(rates: readonly RateValue[] | null): {
  automated: string;
  listener: string;
} {
  const rateOf = (key: string): string | undefined =>
    rates?.find((rate) => rate.key === key)?.value;
  return {
    automated: feeOf(rateOf('gateway_verification_pct')),
    listener: feeOf(rateOf('listener_verification_pct')),
  };
}

export function wayWord(way: PaymentWay): string {
  return way === 'automated'
    ? pw('wayAuto')
    : way === 'listener'
      ? pw('wayListener')
      : pw('wayManual');
}

/** F-37's row: how a wallet's payments are checked. */
export function checkLine(way: PaymentWay): string {
  return way === 'automated'
    ? pw('wayAuto')
    : way === 'listener'
      ? pw('checkListener')
      : pw('checkManual');
}

/** A method's line under its name (the web's card head). */
export function cardSubOf(row: PaymentMethodRow): string {
  const active = row.accounts.find((account) => account.active);
  const count = row.accounts.length;
  if (!row.enabled)
    return count > 0 ? pw(count === 1 ? 'offSavedOne' : 'offSaved', { count }) : pw('off');
  if (active) return pw('activeIs', { number: accountNumberOf(active) });
  return count > 0 ? pw('noneActiveShort') : pw('noAccount');
}

/** The warning an owner sees on a method that is on but can't take money yet. */
export function warningOf(row: PaymentMethodRow, owner: boolean): string | null {
  if (!row.enabled || !owner) return null;
  if (row.accounts.length === 0) return pw('needAccount');
  return row.accounts.some((account) => account.active) ? null : pw('noneActive');
}

/** One row of F-10 or F-37. */
export interface MethodLine {
  method: AccountMethod;
  title: string;
  sub: string;
  /** Its state on the right, when it has accounts. */
  tag: TagLook | null;
  /** F-37's যোগ on the right: no account yet, and the owner may add one. */
  add: boolean;
  /** F-10: greyed, with the lock, until the owner's phone is verified (TVR-01). */
  locked: boolean;
  retiring: boolean;
}

/** TVR-01: with no verified owner phone the shop takes cash on delivery only (F-10). */
export function noPhone(view: PaymentMethodsView): boolean {
  return !view.ownerPhoneVerified;
}

/**
 * The page's rows. With no verified phone (F-10): every method, greyed and locked. With one (F-37): each wallet the shop
 * set up (switched on, or with an account), and the bank always, its যোগ there until it has an account. A wallet not
 * set up yet is added from অ্যাকাউন্ট যোগ (F-38).
 */
export function linesOf(view: PaymentMethodsView, owner: boolean): MethodLine[] {
  if (noPhone(view)) {
    return view.methods.map((row) => ({
      method: row.method,
      title: methodName(row.method),
      sub: pw('locked'),
      tag: null,
      add: false,
      locked: true,
      retiring: row.retiring === true,
    }));
  }
  return view.methods
    .filter((row) => row.kind === 'bank' || row.enabled || row.accounts.length > 0)
    .map((row) => lineOf(row, owner));
}

function lineOf(row: PaymentMethodRow, owner: boolean): MethodLine {
  const active = row.accounts.find((account) => account.active);
  const primary = active ?? row.accounts[0];
  const count = row.accounts.length;
  const name = methodName(row.method);
  const title =
    row.kind === 'wallet' && primary ? `${name} ${typeWord(primary.accountType)}` : name;
  let sub: string;
  if (count === 0) sub = pw('noAccount');
  else if (!row.enabled) sub = pw(count === 1 ? 'offSavedOne' : 'offSaved', { count });
  else if (!active) sub = pw('noneActiveShort');
  else if (row.kind === 'bank')
    sub = [active.bankName, active.accountNumber].filter((part) => part).join(' · ');
  else sub = `${accountNumberOf(active)} · ${checkLine(row.way)}`;
  const tag: TagLook | null =
    count === 0
      ? null
      : !row.enabled
        ? { label: pw('off'), ...GREY }
        : active
          ? { label: pw('active'), ...GREEN }
          : null;
  return {
    method: row.method,
    title,
    sub,
    tag,
    add: count === 0 && owner,
    locked: false,
    retiring: row.retiring === true,
  };
}

/** The retiring tag beside a method's name. */
export function retiringTag(): TagLook {
  return { label: pw('retiring'), ...AMBER };
}

/** The account's chips in the method's sheet: its type, Active, Automated, Test. */
export function accountChips(account: PaymentAccount): TagLook[] {
  const chips: TagLook[] = [];
  if (account.accountType) chips.push({ label: typeWord(account.accountType), ...GREY });
  if (account.active) chips.push({ label: pw('active'), ...GREEN });
  if (account.automated) chips.push({ label: pw('automated'), ...GREEN });
  if (account.automated && account.sandbox) chips.push({ label: pw('test'), ...AMBER });
  return chips;
}

/** An account's second line in the method's sheet: the bank and the name, or the name. */
export function accountLine(account: PaymentAccount): string {
  return account.bankName ? `${account.bankName} · ${account.accountName}` : account.accountName;
}

/** The wallets F-38 offers, in the page's order: every wallet the server shows the shop. */
export function walletsOf(view: PaymentMethodsView): PaymentMethodRow[] {
  return view.methods.filter((row) => row.kind === 'wallet');
}

/** The first time: nothing switched on and no account anywhere (the web's pmFirst). */
export function firstTime(view: PaymentMethodsView): boolean {
  return view.methods.every((row) => !row.enabled && row.accounts.length === 0);
}

/**
 * F-37's note about the listener: on a method that takes money by the listener, how many phones are paired (and that
 * bKash's SMS are matched), or that none is and staff check by hand for now. Null when no method uses the listener.
 */
export function listenerNote(
  view: PaymentMethodsView,
  phones: number | null,
): { ok: boolean; text: string } | null {
  if (phones === null) return null;
  const uses = view.methods.some((row) => row.enabled && row.way === 'listener');
  if (!uses) return null;
  if (phones > 0)
    return {
      ok: true,
      text: `${pw(phones === 1 ? 'pairedOne' : 'paired', { count: phones })} ${pw('pairedHow')}`,
    };
  return { ok: false, text: pw('noPaired') };
}

/** The account automated checkout runs on: the one chosen with keys, else any with keys (WAL-10). */
export function keyedAccount(row: PaymentMethodRow): PaymentAccount | undefined {
  return (
    row.accounts.find((account) => account.automated && account.hasCredentials) ??
    row.accounts.find((account) => account.hasCredentials)
  );
}

/** The account the keys' sheet starts on: the one with keys, one whose keys don't read, the active one, the first. */
export function gatewayStart(row: PaymentMethodRow): string {
  const saved = keyedAccount(row);
  const unreadable = row.accounts.find((account) => account.credentialsUnreadable);
  return (
    saved?.id ??
    unreadable?.id ??
    row.accounts.find((account) => account.active)?.id ??
    row.accounts[0]?.id ??
    ''
  );
}

/** What a test of bKash's keys found, as the sheet says it. */
export function gatewayAnswer(answer: GatewayTest): { tone: 'ok' | 'warn' | 'bad'; text: string } {
  if (answer.ok) return { tone: 'ok', text: pw('gwOk') };
  if (answer.code === 'token_limit') return { tone: 'warn', text: pw('gwLimit') };
  if (answer.code === 'timeout' || answer.code === 'unreachable')
    return { tone: 'warn', text: pw('gwUnreachable') };
  return { tone: 'bad', text: pw('gwBad', { code: answer.code ?? '' }) };
}
