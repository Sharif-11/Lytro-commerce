import { requireOptionalNativeModule, type EventSubscription } from 'expo';

/** What another app shared with Lytro, or one of the app's own links (SELLER-APP-DESIGN §7e). */
export type SharePayload =
  | { kind: 'text'; text: string }
  | { kind: 'images'; uris: string[]; mime: string }
  | { kind: 'link'; link: string };

interface LytroShareNative {
  takeLaunchShare(): SharePayload | null;
  publishShareTargets(orderLabel: string, productLabel: string): boolean;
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
