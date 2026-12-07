import type { ComponentType, Ref } from 'react';
import { WebView as RawWebView, type WebViewProps } from 'react-native-webview';

/** What the app calls on a web view. */
export type WebViewHandle = Pick<RawWebView, 'goBack' | 'injectJavaScript' | 'reload'>;

/**
 * react-native-webview 14 types its component with extra props defaulting to `undefined`, which TypeScript intersects
 * with its own props into `never`; this is the same component with its props as they are.
 */
export const WebView = RawWebView as unknown as ComponentType<
  WebViewProps & { ref?: Ref<WebViewHandle> }
>;

export type { WebViewMessageEvent, WebViewNavigation } from 'react-native-webview';
