import Constants from 'expo-constants';
import { sellsIn } from './channel';

interface Extra {
  apiHost?: string;
  turnstileSiteKey?: string | null;
  preview?: boolean;
  downloadUrl?: string;
  channel?: 'play' | 'direct';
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
export const USER_AGENT_MARK = `LytroSellerApp/${APP_VERSION}${extra.channel === 'play' ? ' LytroPlay' : ''}`;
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

/**
 * PLAY-RELEASE-PLAN §2 (the owner's "Status only", 2026-12-14): which store this build is for. The Google Play bundle
 * (LYTRO_CHANNEL=play) shows the plan and the credits as they are, with no buy, renew, top-up or upgrade and no word
 * about paying anywhere else (Play's payments policy), and no Listener download (decision 6). The download from
 * download.lytro.app keeps every buying screen.
 */
export const CHANNEL: 'play' | 'direct' = extra.channel === 'play' ? 'play' : 'direct';

/** LYTRO_PREVIEW builds only: the channel a preview screen is drawn as (the PL-* previews draw the Play build's). */
let previewChannel: 'play' | 'direct' | null = null;

/**
 * The comparison's PL-* screens (apps/seller-app/compare) draw the Play build's money screens from the preview build.
 * Only a preview build listens: a release never changes its channel.
 */
export function showPreviewAs(channel: 'play' | 'direct' | null): void {
  if (PREVIEW) previewChannel = channel;
}

/** The store this build is for, as its screens draw it (a preview's own, else the build's). */
export function channelNow(): 'play' | 'direct' {
  return previewChannel ?? CHANNEL;
}

/** The one question every buying place asks (PLAY-RELEASE-PLAN §2): may this build sell plans, credits or add-ons? */
export function canBuy(channel: 'play' | 'direct' = channelNow()): boolean {
  return sellsIn(channel);
}

/** The app's listing on Google Play, which the Play build's Update screen opens (PL-16). */
export const PLAY_LISTING_URL = 'https://play.google.com/store/apps/details?id=app.lytro.seller';
