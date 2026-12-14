/**
 * SELLER-APP-DESIGN §4.2: the app's four Android channels. A channel's sound can't change once made, so ids carry a
 * version; the server files every alert under these same ids (fcm-push.provider.ts `PHONE_CHANNELS`).
 */
export interface ChannelSpec {
  id: string;
  name: { bn: string; en: string };
  /** A sound file bundled with the app, or null for the phone's own sound. */
  sound: string | null;
  high: boolean;
  vibration: number[] | null;
}

/** The new orders' channel, with Lytro's own sharp tone (new_order.wav); the live orders ring on it too (C-11e). */
export const NEW_ORDER_CHANNEL = 'new_order_v1';

export const PHONE_CHANNELS: readonly ChannelSpec[] = [
  {
    id: NEW_ORDER_CHANNEL,
    name: { bn: 'নতুন অর্ডার', en: 'New orders' },
    sound: 'new_order.wav',
    high: true,
    vibration: [0, 180, 120, 180],
  },
  {
    id: 'payment_v1',
    name: { bn: 'পেমেন্ট এসেছে', en: 'Payments' },
    sound: 'payment.wav',
    high: false,
    vibration: [0, 200],
  },
  {
    id: 'lytro_chat_v1',
    name: { bn: 'লিট্রো চ্যাট', en: 'Lytro chat' },
    sound: null,
    high: false,
    vibration: null,
  },
  {
    id: 'other_v1',
    name: { bn: 'অন্যান্য', en: 'Other' },
    sound: null,
    high: false,
    vibration: null,
  },
];
