import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { WebView, type WebViewHandle, type WebViewNavigation } from './webview';
import { APP_HOST, USER_AGENT_MARK } from '../config';
import { openLink } from '../lib/custom-tab';
import { readPageMessage, sessionScript, webLinkAction } from '../lib/web-links';
import type { AppSession } from '../session/app-session';
import { color } from '../ui/theme';

/**
 * SELLER-APP-PLAN SA-3 (the owner 2026-12-07: "fully release the app within this week"): every screen not yet drawn
 * natively is the dashboard's own page inside the app, with the same session -- the cookie is shared with the web view
 * and the anti-CSRF token is handed to the page before it loads, so there is no second sign-in and changes work. The
 * page knows it runs in the app (its user agent) and leaves out its own tab bar and install steps. Back walks the page's
 * history first; the sign-in pages hand over to the app's own sign-in; any other site opens by `linkWay` (item 4).
 */
export function WebScreen(props: {
  session: AppSession;
  path: string;
  /** A path to go to now (a tapped notification), once. */
  goTo?: string | null;
  focused?: boolean;
  onSignedOut: () => void;
  /** Each dashboard path the page reaches, e.g. to leave sign-up for the tabs once the shop is made. */
  onPath?: (path: string) => void;
}): React.JSX.Element {
  const view = useRef<WebViewHandle>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const { session, onSignedOut, onPath, goTo, focused = true } = props;

  useEffect(() => {
    if (!goTo) return;
    view.current?.injectJavaScript(`window.location.assign(${JSON.stringify(goTo)});true;`);
  }, [goTo]);

  useEffect(() => {
    if (!focused) return undefined;
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack) return false;
      view.current?.goBack();
      return true;
    });
    return () => {
      handler.remove();
    };
  }, [canGoBack, focused]);

  const onShouldStart = useCallback(
    (request: WebViewNavigation): boolean => {
      const action = webLinkAction(request.url, APP_HOST);
      if (action === 'stay') return true;
      if (action === 'signed-out') {
        onSignedOut();
        return false;
      }
      // Item 4: another app's link opens that app; a web page, a tab over the app (never the browser app).
      openLink(request.url);
      return false;
    },
    [onSignedOut],
  );

  return (
    <View style={styles.box}>
      <WebView
        ref={view}
        source={{ uri: `${APP_HOST}${props.path}` }}
        applicationNameForUserAgent={USER_AGENT_MARK}
        injectedJavaScriptBeforeContentLoaded={sessionScript(session.csrfToken)}
        sharedCookiesEnabled
        thirdPartyCookiesEnabled={false}
        domStorageEnabled
        javaScriptEnabled
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={onShouldStart}
        onNavigationStateChange={(state) => {
          setCanGoBack(state.canGoBack);
          if (onPath && state.url.startsWith(APP_HOST))
            onPath(state.url.slice(APP_HOST.length) || '/');
        }}
        onMessage={(event) => {
          const message = readPageMessage(event.nativeEvent.data);
          if (message?.type === 'csrf') void session.tokenFromPage(message.token);
        }}
        style={styles.view}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, backgroundColor: color.surface },
  view: { flex: 1, backgroundColor: color.surface },
});
