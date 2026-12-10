import type { Identity, IdentityKind, OauthProvider } from './model';
import { pw } from './words';

/** AUTH-03 (packages/validators' common limits): a password's length. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 20;
/** The email box's limit (addIdentityCodeSchema's value). */
export const EMAIL_MAX_LENGTH = 254;
export const CODE_LENGTH = 6;

/** A Bangladeshi mobile number however it is written (the dashboard's password rules). */
const MOBILE_NUMBER = /^(?:\+?88)?0?1[3-9]\d{8}$/;

/** A phone as the app writes it: 01711234567, digits together, with no +88. */
export function phoneDigits(value: string): string {
  const digits = value
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6))
    .replace(/\D/g, '');
  return digits.startsWith('880') ? digits.slice(2) : digits;
}

/** The name a way to sign in goes by in the rows, the dialogs and the toasts (the web's providerName). */
export function providerName(kind: IdentityKind): string {
  switch (kind) {
    case 'google':
      return pw('google');
    case 'facebook':
      return pw('facebook');
    case 'email':
      return pw('email');
    default:
      return pw('phone');
  }
}

const ORDER: readonly IdentityKind[] = ['phone', 'email', 'google', 'facebook'];

/** F-36's লগইনের উপায় line: the kinds held, in O-26's order ("ফোন, Google"), or নেই. */
export function waysLine(identities: readonly Identity[]): string {
  const held = ORDER.filter((kind) => identities.some((each) => each.kind === kind));
  return held.length === 0 ? pw('none') : held.map(providerName).join(', ');
}

/** The first of a kind on the account. */
export function heldOf(identities: readonly Identity[], kind: IdentityKind): Identity | null {
  return identities.find((each) => each.kind === kind) ?? null;
}

/** What a way's row offers: add it, remove it, or nothing (a phone stays: the web never removes one). */
export type WayAction = 'add' | 'remove' | 'none';

/** One row of O-26. */
export interface WayRow {
  kind: IdentityKind;
  title: string;
  /** The number (digits together), the address, the provider's account, or নেই / কানেক্ট করা নেই. */
  value: string;
  /** An address or a number, drawn in the phone's Roboto as the sketch's `.num` and its email. */
  latin: boolean;
  held: Identity | null;
  action: WayAction;
}

/**
 * O-26's rows (the web's Account identities, AUTH-26): the phone (added from the phone sheet when there is none; one
 * held is kept, as the web keeps it), the email (added with its code, or removed), then Google and Facebook while one
 * is held or the provider is switched on (GET /auth/providers), as the web shows them.
 */
export function wayRows(
  identities: readonly Identity[],
  providers: readonly OauthProvider[],
): WayRow[] {
  const rows: WayRow[] = [];
  const phone = heldOf(identities, 'phone');
  rows.push({
    kind: 'phone',
    title: pw('phoneNumber'),
    value: phone ? phoneDigits(phone.value) : pw('none'),
    latin: phone !== null,
    held: phone,
    action: phone ? 'none' : 'add',
  });
  const email = heldOf(identities, 'email');
  rows.push({
    kind: 'email',
    title: pw('email'),
    value: email ? email.value : pw('none'),
    latin: email !== null,
    held: email,
    action: email ? 'remove' : 'add',
  });
  for (const kind of ['google', 'facebook'] as const) {
    const held = heldOf(identities, kind);
    if (!held && !providers.includes(kind)) continue;
    rows.push({
      kind,
      title: providerName(kind),
      value: held ? held.value : pw('notConnected'),
      latin: held !== null && held.value.includes('@'),
      held,
      action: held ? 'remove' : 'add',
    });
  }
  return rows;
}

/** O-27: removing a way asks first, unless it is the last one, which can't go (the server says so too). */
export function removeStep(identities: readonly Identity[]): 'ask' | 'only-way' {
  return identities.length <= 1 ? 'only-way' : 'ask';
}

/** Which way "আগে আরেকটা যোগ করুন" adds: the email while there is none (the web's), else a phone. */
export function addFirst(identities: readonly Identity[]): 'email' | 'phone' {
  return heldOf(identities, 'email') === null ? 'email' : 'phone';
}

/**
 * The password row's line: a phone signs in with a password, so with one it is set and can be changed; without one,
 * O-26's line says a phone turns password sign-in on.
 */
export function passwordLine(identities: readonly Identity[], staff: boolean): string {
  return staff || heldOf(identities, 'phone') !== null ? pw('passwordSet') : pw('passwordNone');
}

/** The password step's three rules (the dashboard's checkPassword), checked as the person types. */
export interface PasswordCheck {
  length: boolean;
  digit: boolean;
  notPhone: boolean;
}

export function checkPassword(password: string): PasswordCheck {
  return {
    length: password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
    digit: /\d/.test(password),
    notPhone: password.length > 0 && !MOBILE_NUMBER.test(password.replace(/[\s-]/g, '')),
  };
}

export function passesEveryRule(check: PasswordCheck): boolean {
  return check.length && check.digit && check.notPhone;
}

/** The change sheet's button: the current one typed and the new one passing every rule (the web's `ready`). */
export function passwordReady(current: string, next: string): boolean {
  return current !== '' && passesEveryRule(checkPassword(next));
}

/** The email sheet's কোড পাঠান: anything typed (the server checks the address, as on the web). */
export function emailReady(email: string): boolean {
  return email.trim() !== '';
}

/** The code's ভেরিফাই করুন: six digits typed. */
export function codeReady(code: string): boolean {
  return /^\d{6}$/.test(code);
}

/** The language row's value, in its own words. */
export function languageName(language: 'bn' | 'en'): string {
  return language === 'bn' ? pw('bangla') : pw('english');
}

/** F-36's round mark: the name's first letter, or null to draw the person icon. */
export function initialOf(name: string | null): string | null {
  const first = Array.from((name ?? '').trim())[0];
  return first === undefined ? null : first.toUpperCase();
}

/** F-36's head: the name, else the phone, else the email; and the phone under it (digits together). */
export function headOf(
  name: string | null,
  identities: readonly Identity[],
  staffPhone: string | null,
): { title: string; line: string | null } {
  const phone = staffPhone ?? heldOf(identities, 'phone')?.value ?? null;
  const email = heldOf(identities, 'email')?.value ?? null;
  const line = phone ? phoneDigits(phone) : email;
  const title = name?.trim() ? name.trim() : (line ?? '');
  return { title, line: title === line ? null : line };
}
