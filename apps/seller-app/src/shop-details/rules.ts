import { facebookPageUrlOf, messengerUsernameOf } from '@lytronix/validators/common';
import { localPhone } from '../hub/rules';
import type { ShopSettings, ShopSettingsChange } from './model';
import { sw } from './words';

/** What F-07's fields hold while they are changed. */
export interface ShopForm {
  shopName: string;
  phone: string;
  whatsapp: string;
  messenger: string;
  facebookPage: string;
  email: string;
  address: string;
}

/** The Facebook page as a seller writes it: the stored https://www.facebook.com/<page> without its scheme. */
export function shortPageLink(url: string): string {
  return url.replace(/^https:\/\/(www\.)?/i, '');
}

/** A saved number in a field, as people write it: +8801712345678 becomes 01712345678. */
function forField(value: string | null): string {
  if (value === null) return '';
  return localPhone(value) ?? value;
}

/** The form as the saved settings fill it (the web's Shop details on load). */
export function formOf(settings: ShopSettings): ShopForm {
  return {
    shopName: settings.shopName,
    phone: forField(settings.contactPhone),
    whatsapp: forField(settings.whatsapp),
    messenger: settings.messenger ?? '',
    facebookPage: settings.facebookPage ? shortPageLink(settings.facebookPage) : '',
    email: settings.contactEmail ?? '',
    address: settings.businessAddress ?? '',
  };
}

const blankToNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());

/** A typed phone as the server takes it (+8801XXXXXXXXX), null when blank, undefined when it isn't one. */
function phoneOf(typed: string): string | null | undefined {
  if (typed.trim() === '') return null;
  const local = localPhone(typed);
  return local === null ? undefined : `+88${local}`;
}

/** A field's problem, in the web's words. */
export type ShopErrors = Partial<
  Record<'phone' | 'whatsapp' | 'messenger' | 'facebookPage', string>
>;

/**
 * PATCH /shop-settings's body from the form, or the problems the web finds before sending (the support phone and
 * WhatsApp as Bangladeshi mobile numbers, Messenger as a username or m.me link, the page as a facebook.com link).
 * A blank field clears what was saved.
 */
export function shopChange(
  form: ShopForm,
): { change: ShopSettingsChange; errors: null } | { change: null; errors: ShopErrors } {
  const errors: ShopErrors = {};
  const contactPhone = phoneOf(form.phone);
  const whatsapp = phoneOf(form.whatsapp);
  if (contactPhone === undefined) errors.phone = sw('phoneInvalid');
  if (whatsapp === undefined) errors.whatsapp = sw('waE');
  if (form.messenger.trim() !== '' && messengerUsernameOf(form.messenger) === null)
    errors.messenger = sw('msE');
  if (form.facebookPage.trim() !== '' && facebookPageUrlOf(form.facebookPage) === null)
    errors.facebookPage = sw('fbE');
  if (Object.keys(errors).length > 0 || contactPhone === undefined || whatsapp === undefined)
    return { change: null, errors };
  return {
    change: {
      shopName: form.shopName.trim(),
      contactPhone,
      contactEmail: blankToNull(form.email),
      businessAddress: blankToNull(form.address),
      whatsapp,
      messenger: blankToNull(form.messenger),
      facebookPage: blankToNull(form.facebookPage),
    },
    errors: null,
  };
}

/**
 * Small-fixes batch 4 (the web's WhatsAppAsk): while the shop has no WhatsApp, the owner's own phone is offered for it
 * with one tap -- only to whoever may manage settings, only while the WhatsApp box is empty, and not once "অন্য নম্বর"
 * put it away. The card stands where the WhatsApp field would (F-07); put away, the field shows.
 */
export function whatsappOffer(
  settings: ShopSettings | null,
  typed: string,
  putAway: boolean,
  manage: boolean,
): string | null {
  if (!settings || !manage || putAway) return null;
  if (settings.whatsapp !== null || typed.trim() !== '') return null;
  return settings.whatsappOffer;
}

/** The image types a logo may be (the web's isImageFile). */
export const LOGO_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
