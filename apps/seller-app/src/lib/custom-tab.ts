import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';
import { SITE_URL } from '../config';
import { linkWay } from './web-links';

/** SELLER-APP-DESIGN §7f, web-only on purpose: the developer docs, read in the browser (lytro.app/developers). */
export const DEVELOPERS_URL = `${SITE_URL}/developers`;

/**
 * A page read better in the browser, opened in a Custom Tab over the app (Chrome's, or the phone's browser that offers
 * one), in the app's own surface colour; the browser itself when no tab can open. The tab opens in the app's own task
 * (the owner's fixes, item 4): back, or the tab's ✕, returns to the app, and the launcher icon brings back the app with
 * the tab over it, never the phone's browser app with its older tabs.
 */
export function openInTab(url: string): void {
  WebBrowser.openBrowserAsync(url, {
    toolbarColor: '#f4fbf9',
    showTitle: true,
    enableBarCollapsing: true,
    createTask: false,
  }).catch(() => {
    void Linking.openURL(url).catch(() => undefined);
  });
}

/** Item 4: a link the seller opens -- another app's (a call, WhatsApp, Facebook) in that app, a web page in a tab. */
export function openLink(url: string): void {
  if (linkWay(url) === 'tab') openInTab(url);
  else void Linking.openURL(url).catch(() => undefined);
}
