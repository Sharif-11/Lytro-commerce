import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';
import { SITE_URL } from '../config';

/** SELLER-APP-DESIGN §7f, web-only on purpose: the developer docs, read in the browser (lytro.app/developers). */
export const DEVELOPERS_URL = `${SITE_URL}/developers`;

/**
 * A page read better in the browser, opened in a Custom Tab over the app (Chrome's, or the phone's browser that offers
 * one), in the app's own surface colour; the browser itself when no tab can open.
 */
export function openInTab(url: string): void {
  WebBrowser.openBrowserAsync(url, {
    toolbarColor: '#f4fbf9',
    showTitle: true,
    enableBarCollapsing: true,
  }).catch(() => {
    void Linking.openURL(url).catch(() => undefined);
  });
}
