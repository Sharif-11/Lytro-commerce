import { phoneShown } from '@lytronix/validators';
import type { Handover } from '@/types/created-shops';

/** An address as the seller types it: its host, without the scheme or a trailing slash. */
function hostOf(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

/**
 * OPERATOR-CREATED-SHOPS-PLAN CS-6 (the sketch's `cs-handover`): the message the operator sends the seller themselves,
 * on WhatsApp or Messenger, always in Bangla; Lytro sends nothing.
 */
export function handoverMessage(handover: Handover): string {
  return [
    `আসসালামু আলাইকুম! আপনার পেজের জন্য লিট্রো-তে একটা অনলাইন শপ বানিয়ে রেখেছি: ${hostOf(handover.shopUrl)}`,
    '',
    `সাইন ইন করুন: ${hostOf(handover.dashboardUrl)}`,
    `ফোন: ${phoneShown(handover.phone)}`,
    `অস্থায়ী পাসওয়ার্ড: ${handover.password}`,
    '(চাইলে পাসওয়ার্ড ছাড়া, এই ফোনে কোড নিয়েও ঢুকতে পারবেন।)',
    '',
    'প্রথমবার ঢুকলে নিজের পাসওয়ার্ড দিয়ে নেবেন, তারপর অর্ডার নেওয়া শুরু হবে। কোনো প্রশ্ন থাকলে জানাবেন।',
  ].join('\n');
}

/** The list's phone, its middle hidden (017•••••482). */
export function phoneMasked(phone: string): string {
  const shown = phoneShown(phone);
  return shown.length < 7 ? shown : `${shown.slice(0, 3)}•••••${shown.slice(-3)}`;
}
