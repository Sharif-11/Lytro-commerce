/**
 * The owner's fixes (2026-12-11, item 4: "sometimes the app redirects to the previous browser app"): how a link leaves
 * the app. Another app's own link -- a call, an SMS, WhatsApp, Messenger, Facebook, YouTube, Play, a listener pairing
 * -- opens that app (`app`). Any other web page opens in a browser tab over the app (`tab`), and back returns to the app:
 * never the phone's browser app.
 */
export type LinkWay = 'tab' | 'app';

/** Hosts whose links Android hands to their own apps (WhatsApp, Messenger, Facebook, YouTube, Play). */
const APP_HOSTS = [
  'wa.me',
  'api.whatsapp.com',
  'm.me',
  'facebook.com',
  'm.facebook.com',
  'youtube.com',
  'm.youtube.com',
  'youtu.be',
  'play.google.com',
];

function hostOf(parsed: URL): string {
  return parsed.hostname.toLowerCase().replace(/^www\./, '');
}

export function linkWay(url: string): LinkWay {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'app';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return 'app';
  return APP_HOSTS.includes(hostOf(parsed)) ? 'app' : 'tab';
}

/**
 * SELLER-APP-PLAN SA-3 (the web-view fallback): what the app does with an address the dashboard's page wants to open.
 * The dashboard's own pages stay in the web view; the sign-in pages mean the session ended, so the app's own sign-in
 * takes over; anything else leaves by `linkWay` (item 4): another app's link opens that app, a web page a tab over the
 * app. Android's web view says every load is the top frame, so a page's own frames (Cloudflare's human check) stay.
 */
export type WebLinkAction = 'stay' | 'signed-out' | LinkWay;

const SIGN_IN_PATHS = ['/sign-in', '/sign-up', '/forgot-password', '/staff-sign-in'];

/** Frames a dashboard page draws inside itself, never a page of their own. */
const FRAME_HOSTS = ['challenges.cloudflare.com'];

export function webLinkAction(url: string, appHost: string): WebLinkAction {
  let parsed: URL;
  let host: URL;
  try {
    parsed = new URL(url);
    host = new URL(appHost);
  } catch {
    return 'app';
  }
  if (parsed.protocol === 'about:' || parsed.protocol === 'data:' || parsed.protocol === 'blob:')
    return 'stay';
  if (parsed.origin !== host.origin) {
    return parsed.protocol === 'https:' && FRAME_HOSTS.includes(hostOf(parsed))
      ? 'stay'
      : linkWay(url);
  }
  return SIGN_IN_PATHS.some(
    (path) => parsed.pathname === path || parsed.pathname.startsWith(`${path}/`),
  )
    ? 'signed-out'
    : 'stay';
}

/** The dashboard's localStorage key for the session's anti-CSRF token (apps/dashboard/src/session/tenant-session.ts). */
export const DASHBOARD_CSRF_KEY = 'lytro.tenant.csrf';

/**
 * SA-6: the script that runs before each dashboard page loads inside the app. It hands the page the session's anti-CSRF
 * token (the cookie is already shared with the web view), so the page is signed in without a second sign-in, and tells
 * the app about a token the page itself was given later: as the page loads, and the moment the page stores one (a staff
 * member signing in on the web's own staff page, a password change), since the page moves on without loading again.
 */
export function sessionScript(csrfToken: string | null): string {
  const key = JSON.stringify(DASHBOARD_CSRF_KEY);
  const set =
    csrfToken === null
      ? ''
      : `try{localStorage.setItem(${key},${JSON.stringify(csrfToken)});}catch(e){}`;
  const post = `function post(t){if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify({type:'csrf',token:t}));}}`;
  const watch = `try{var keep=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){keep.apply(this,arguments);if(this===window.localStorage&&k===${key}){post(String(v));}};}catch(e){}`;
  return `(function(){${post}${set}${watch}window.addEventListener('load',function(){try{post(localStorage.getItem(${key}));}catch(e){}});})();true;`;
}

/** A message the dashboard's page posts to the app. Anything else is ignored. */
export type PageMessage = { type: 'csrf'; token: string | null };

export function readPageMessage(data: string): PageMessage | null {
  try {
    const value = JSON.parse(data) as { type?: unknown; token?: unknown };
    if (value.type === 'csrf' && (typeof value.token === 'string' || value.token === null)) {
      return { type: 'csrf', token: value.token };
    }
  } catch {
    return null;
  }
  return null;
}
