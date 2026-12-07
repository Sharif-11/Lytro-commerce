import { useCallback, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewHandle, type WebViewMessageEvent } from '../web/webview';
import { APP_HOST, TURNSTILE_SITE_KEY } from '../config';

/**
 * SELLER-APP-PLAN SA-38 (SA-Q4, the owner 2026-11-24: "yes"): the web's own Cloudflare Turnstile before a code is
 * texted, in a small web view served from the dashboard's host so the site key accepts it. It works out of sight and
 * shows Cloudflare's box in place only when Cloudflare asks. A build without a site key has no check, as the web.
 */
export function useHumanCheck(): {
  element: React.JSX.Element | null;
  next: () => Promise<string | undefined>;
} {
  const view = useRef<WebViewHandle>(null);
  const waiting = useRef<((token: string | undefined) => void)[]>([]);
  const ready = useRef<string | null>(null);

  const html = useMemo(
    () =>
      TURNSTILE_SITE_KEY === null
        ? ''
        : `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=ready&render=explicit" async defer></script>
</head><body style="margin:0;background:transparent"><div id="w"></div><script>
function post(m){window.ReactNativeWebView.postMessage(JSON.stringify(m));}
function ready(){turnstile.render('#w',{sitekey:${JSON.stringify(TURNSTILE_SITE_KEY)},size:'flexible',
callback:function(t){post({token:t});},'error-callback':function(){post({token:null});},
'expired-callback':function(){post({expired:true});}});}
</script></body></html>`,
    [],
  );

  const onMessage = useCallback((event: WebViewMessageEvent) => {
    const data = JSON.parse(event.nativeEvent.data) as { token?: string | null; expired?: boolean };
    if (data.expired) {
      ready.current = null;
      return;
    }
    const token = data.token ?? undefined;
    const pending = waiting.current.shift();
    if (pending) pending(token);
    else ready.current = token ?? null;
  }, []);

  const next = useCallback((): Promise<string | undefined> => {
    if (TURNSTILE_SITE_KEY === null) return Promise.resolve(undefined);
    const token = ready.current;
    ready.current = null;
    // Each token is spent once; the widget makes the next one.
    view.current?.injectJavaScript('try{turnstile.reset();}catch(e){}true;');
    if (token !== null) return Promise.resolve(token);
    return new Promise((resolve) => waiting.current.push(resolve));
  }, []);

  const element =
    TURNSTILE_SITE_KEY === null ? null : (
      <View style={styles.box}>
        <WebView
          ref={view}
          originWhitelist={['*']}
          source={{ html, baseUrl: APP_HOST }}
          onMessage={onMessage}
          style={styles.view}
          scrollEnabled={false}
        />
      </View>
    );
  return { element, next };
}

const styles = StyleSheet.create({
  box: { height: 68 },
  view: { backgroundColor: 'transparent' },
});
