import type { HelpLineView } from '@lytronix/validators';
import type { MeTenant } from '@/types/me';
import type { InstallWay } from './install-prompt';

// ONBOARDING-FLOW-DESIGN §7.6 (the owner, 2026-12-02): shop first, then the logo, then add. §7.7 and §7.8 (2026-12-02,
// 2026-12-03): then the app on the phone and Lytro's support number, before the product form.

/** How long the shop may take to draw in the tour before the seller goes on to the product form instead. */
export const WELCOME_LOAD_MS = 10_000;

/**
 * Whether a shop takes the tour: its owner, while it still shows its sample products, on its Lytro address (the frame
 * is the same site as the dashboard; a shop whose own domain already serves goes to the product form, as before).
 */
export function takesWelcome(
  isOwner: boolean,
  tenant: Pick<MeTenant, 'sampleProducts' | 'ownDomain'>,
): boolean {
  return isOwner && tenant.sampleProducts === true && tenant.ownDomain === null;
}

/**
 * §7.7: whether the install step shows for this browser -- a phone that can put the app on its home screen. A computer
 * (no way), the app already opened from its icon (no way) and an iPhone inside Facebook's browser (case E: Safari can't
 * be opened for it) skip it.
 */
export function installStepShows(way: InstallWay | null): boolean {
  return way !== null && way !== 'iphone-in-app';
}

/** §7.8: whether the support step shows: Lytro's help line has a WhatsApp (set in the console). */
export function supportStepShows(line: Pick<HelpLineView, 'whatsapp'> | undefined): boolean {
  return line?.whatsapp != null;
}

/**
 * §7.8: Lytro's support as a contact card: the name a phone finds by typing "Lytro", the number in its international
 * form. Lines end CRLF, as vCard asks.
 */
export function supportContactCard(phone: string, site: string): string {
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:;Lytro সাপোর্ট;;;',
    'FN:Lytro সাপোর্ট',
    'ORG:Lytro',
    `TEL;TYPE=CELL:${phone}`,
    `URL:${site}`,
    'END:VCARD',
    '',
  ].join('\r\n');
}

/** §7.7: the sample notification's order number, as today's first order would have it (`yymmdd-0001`, Dhaka's day). */
export function sampleOrderNumber(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string): string => parts.find((each) => each.type === type)?.value ?? '00';
  return `${part('year')}${part('month')}${part('day')}-0001`;
}
