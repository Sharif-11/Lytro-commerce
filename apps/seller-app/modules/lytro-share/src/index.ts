import { requireOptionalNativeModule, type EventSubscription } from 'expo';

/** What another app shared with Lytro, or one of the app's own links (SELLER-APP-DESIGN §7e). */
export type SharePayload =
  | { kind: 'text'; text: string }
  /** `target`: the Direct Share shortcut it was sent to (share_new_order for SH-14's screenshot), or empty. */
  | { kind: 'images'; uris: string[]; mime: string; target?: string; mimes?: string[] }
  | { kind: 'link'; link: string };

/** C-31: a photo picked for Lytro chat (expo-image-picker, the one picker), with its type and size. */
export interface PickedImage {
  uri: string;
  mime: string;
  bytes: number;
}

interface LytroShareNative {
  putFile(
    uri: string,
    url: string,
    headers: Record<string, string>,
    bytes: number,
  ): Promise<number>;
  takeLaunchShare(): SharePayload | null;
  publishShareTargets(orderLabel: string, productLabel: string): boolean;
  readClipboardText(): string | null;
  copyText(text: string): boolean;
  addListener(event: 'onShare', listener: (payload: SharePayload) => void): EventSubscription;
}

// Absent outside an Android build (unit tests, Expo Go): sharing then does nothing.
const native = requireOptionalNativeModule<LytroShareNative>('LytroShare');

export function takeLaunchShare(): SharePayload | null {
  return native?.takeLaunchShare() ?? null;
}

export function onShare(listener: (payload: SharePayload) => void): () => void {
  const subscription = native?.addListener('onShare', listener);
  return () => {
    subscription?.remove();
  };
}

export function publishShareTargets(orderLabel: string, productLabel: string): void {
  native?.publishShareTargets(orderLabel, productLabel);
}

/** SH-09: the copied text, read only because the seller tapped "মেসেজ পেস্ট করুন" (never on open). */
export function readClipboardText(): string | null {
  return native?.readClipboardText() ?? null;
}

/** Copies a line the seller asked for (a consignment, an error ID, a link). */
export function copyText(text: string): boolean {
  return native?.copyText(text) ?? false;
}

/** C-31 (LC-8): a picked photo PUT to its signed link; the HTTP status, 0 when it couldn't be read or sent. */
export function putFile(
  uri: string,
  url: string,
  headers: Record<string, string>,
  bytes: number,
): Promise<number> {
  return native ? native.putFile(uri, url, headers, bytes) : Promise.resolve(0);
}
