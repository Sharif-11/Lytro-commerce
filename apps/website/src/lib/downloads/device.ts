// SITE-PAGES-DESIGN §6b: where the seller app's Android download buttons go. The choice is made in the visitor's browser,
// never on the server, because the pages are cached and one cached page serves every device. The server renders each
// button with the app's page as its address and the file beside it; the button swaps in the file when this browser can
// take it.

/** The seller app's page, with the QR, the steps, the iPhone card and the note for Facebook's browser. */
export const APP_PAGE = '/app';

/** Its install steps, where "How to install?" under a button lands. */
export const APP_INSTALL_STEPS = '/app#install';

// The browsers inside Facebook, Messenger and Instagram, where an APK download fails: their user agents carry FBAN or
// FBAV (Facebook's apps), FB_IAB (their in-app browser) or Instagram.
const IN_APP_BROWSER = /FBAN|FBAV|FB_IAB|Instagram/i;
const ANDROID = /Android/i;

/** Whether this is the browser inside Facebook, Messenger or Instagram. */
export function isInAppBrowser(userAgent: string): boolean {
  return IN_APP_BROWSER.test(userAgent);
}

/** Whether this browser takes an APK at once: an Android phone's own browser, not one inside another app. */
export function takesApk(userAgent: string): boolean {
  return ANDROID.test(userAgent) && !isInAppBrowser(userAgent);
}

/**
 * The address a download button opens: the newest file on an Android phone's own browser, the app's page everywhere
 * else (a computer, an iPhone, an in-app browser), and the page too when there is no file to offer.
 */
export function downloadAddress(userAgent: string, file: string | null): string {
  return file !== null && takesApk(userAgent) ? file : APP_PAGE;
}
