/**
 * SELLER-APP-PLAN SA-3 (the web-view fallback): what the app does with an address the dashboard's page wants to open.
 * The dashboard's own pages stay in the web view; the sign-in pages mean the session ended, so the app's own sign-in
 * takes over; anything else (WhatsApp, a phone call, the shop's own storefront, Facebook) opens outside the app.
 */
export type WebLinkAction = 'stay' | 'signed-out' | 'outside';

const SIGN_IN_PATHS = ['/sign-in', '/sign-up', '/forgot-password', '/staff-sign-in'];

export function webLinkAction(url: string, appHost: string): WebLinkAction {
  let parsed: URL;
  let host: URL;
  try {
    parsed = new URL(url);
    host = new URL(appHost);
  } catch {
    return 'outside';
  }
  if (parsed.protocol === 'about:' || parsed.protocol === 'data:' || parsed.protocol === 'blob:')
    return 'stay';
  if (parsed.origin !== host.origin) return 'outside';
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
