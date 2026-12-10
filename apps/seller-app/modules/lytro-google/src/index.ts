import { requireOptionalNativeModule } from 'expo';

/** What Google's account sheet answered (android/…/LytroGoogleModule.kt). */
export type GoogleAnswer =
  | { outcome: 'token'; idToken: string }
  | { outcome: 'cancelled' }
  /** `reason`: Credential Manager's own type, for nobody but a developer reading the code. */
  | { outcome: 'failed'; reason?: string };

interface LytroGoogleNative {
  signIn(serverClientId: string, nonce: string): Promise<GoogleAnswer>;
}

// Absent outside an Android build (unit tests, Expo Go): the Google row is then never shown.
const native = requireOptionalNativeModule<LytroGoogleNative>('LytroGoogle');

/** Whether this build can show Google's account sheet. */
export const googleOnPhone: boolean = native !== null;

/** Google's account sheet for the server's web client and one-time nonce (SELLER-APP-DESIGN §3.6, O-03). */
export async function signInWithGoogle(
  serverClientId: string,
  nonce: string,
): Promise<GoogleAnswer> {
  if (native === null) return { outcome: 'failed', reason: 'unavailable' };
  return native.signIn(serverClientId, nonce);
}
