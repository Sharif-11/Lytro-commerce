import Constants from 'expo-constants';

interface Extra {
  apiHost?: string;
  turnstileSiteKey?: string | null;
}

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/** The dashboard's host the app talks to (app.config.ts, LYTRO_APP_HOST): production's unless a build says otherwise. */
export const APP_HOST = (extra.apiHost ?? 'https://app.lytro.app').replace(/\/+$/, '');
export const API_BASE = `${APP_HOST}/api/v1`;
/** SA-38: the web's own Turnstile, before a code is texted; null when the build has no site key. */
export const TURNSTILE_SITE_KEY = extra.turnstileSiteKey ?? null;
export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';
/** How the dashboard's pages know they run inside the app (apps/dashboard/src/lib/install-prompt.ts `inSellerApp`). */
export const USER_AGENT_MARK = `LytroSellerApp/${APP_VERSION}`;
