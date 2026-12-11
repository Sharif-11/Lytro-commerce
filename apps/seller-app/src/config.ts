import Constants from 'expo-constants';

interface Extra {
  apiHost?: string;
  turnstileSiteKey?: string | null;
  preview?: boolean;
  downloadUrl?: string;
}

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/** The dashboard's host the app talks to (app.config.ts, LYTRO_APP_HOST): production's unless a build says otherwise. */
export const APP_HOST = (extra.apiHost ?? 'https://app.lytro.app').replace(/\/+$/, '');
export const API_BASE = `${APP_HOST}/api/v1`;
/** The site beside it (app.lytro.app's is lytro.app): the terms and the privacy policy, as the web links them. */
export const SITE_URL = APP_HOST.replace('://app.', '://');
/** SA-38: the web's own Turnstile, before a code is texted; null when the build has no site key. */
export const TURNSTILE_SITE_KEY = extra.turnstileSiteKey ?? null;
export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';
/** Where the downloaded app and its latest.json live (app.config.ts, LYTRO_DOWNLOAD_URL): the Update screen's target. */
export const DOWNLOAD_URL = (extra.downloadUrl ?? 'https://download.lytro.app/seller').replace(
  /\/+$/,
  '',
);
/** How the dashboard's pages know they run inside the app (apps/dashboard/src/lib/install-prompt.ts `inSellerApp`). */
export const USER_AGENT_MARK = `LytroSellerApp/${APP_VERSION}`;
/**
 * A build for the screen comparison only (LYTRO_PREVIEW, never a release): `lytro://preview/<screen>` opens a screen with
 * the sketch's own sample values, so it can be laid beside the sketch (apps/seller-app/compare).
 */
export const PREVIEW = extra.preview === true;

/**
 * SELLER-APP-DESIGN §3.6 (O-01d): the welcome's Facebook row. Built, and off: Meta locked the developer account on
 * 2026-12-03 and the sign-in's login config is empty; O-04's hand-off is the flow that comes with it.
 */
export const FACEBOOK_SIGN_IN = false;
