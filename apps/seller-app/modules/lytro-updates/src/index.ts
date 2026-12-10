import { requireOptionalNativeModule, type EventSubscription } from 'expo';

/** What Google Play says of a newer Lytro (android/…/LytroUpdatesModule.kt). */
export type UpdateCheck =
  { state: 'ready' } | { state: 'available'; versionCode: number } | { state: 'none' };

interface LytroUpdatesNative {
  check(): Promise<UpdateCheck>;
  download(): Promise<boolean>;
  restart(): Promise<boolean>;
  addListener(event: 'onReady', listener: () => void): EventSubscription;
}

// Absent outside an Android build (unit tests, Expo Go): no update is ever offered.
const native = requireOptionalNativeModule<LytroUpdatesNative>('LytroUpdates');

/** C-92: whether Play holds a newer Lytro, downloaded already or still to fetch. */
export async function checkUpdate(): Promise<UpdateCheck> {
  if (native === null) return { state: 'none' };
  return native.check();
}

/** Play's own sheet for the update, then the download in the background; false when declined or unavailable. */
export async function downloadUpdate(): Promise<boolean> {
  if (native === null) return false;
  return native.download();
}

/** Installs the downloaded update: Android reopens the app in a second. */
export async function restartIntoUpdate(): Promise<boolean> {
  if (native === null) return false;
  return native.restart();
}

/** Once the update Play is downloading is in. */
export function onUpdateReady(listener: () => void): () => void {
  const subscription = native?.addListener('onReady', listener);
  return () => {
    subscription?.remove();
  };
}
