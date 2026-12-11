import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewHandle, type WebViewMessageEvent } from '../web/webview';
import { APP_HOST, TURNSTILE_SITE_KEY } from '../config';
import { openLink } from '../lib/custom-tab';

/** How long a request waits for Cloudflare's answer before going without (the web's TOKEN_WAIT_MS). */
const TOKEN_WAIT_MS = 10_000;

interface CheckMessage {
  token?: string | null;
  expired?: boolean;
  tap?: boolean;
}

/**
 * SELLER-APP-PLAN SA-38 (SA-Q4, the owner 2026-11-24: "yes"): the web's own Cloudflare Turnstile before a code is
 * texted (apps/dashboard/src/lib/turnstile.ts), in a small web view served from the dashboard's host so the site key
 * accepts it. As on the web, it works out of sight ("interaction-only"), so the screen is as drawn, and shows
 * Cloudflare's box in place only when Cloudflare wants a tap. A build without a site key has no check.
 */
export function useHumanCheck(): {
  element: React.JSX.Element | null;
  next: () => Promise<string | undefined>;
} {
  const view = useRef<WebViewHandle>(null);
  const waiting = useRef<((token: string | undefined) => void)[]>([]);
  const ready = useRef<string | null>(null);
  const failed = useRef(false);
  const [tapWanted, setTapWanted] = useState(false);

  const html = useMemo(
    () =>
      TURNSTILE_SITE_KEY === null
        ? ''
        : `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=ready&render=explicit" async defer></script>
</head><body style="margin:0;background:transparent;display:flex;justify-content:center"><div id="w"></div><script>
function post(m){window.ReactNativeWebView.postMessage(JSON.stringify(m));}
function ready(){turnstile.render('#w',{sitekey:${JSON.stringify(TURNSTILE_SITE_KEY)},action:'signin',
appearance:'interaction-only',callback:function(t){post({token:t});},'error-callback':function(){post({token:null});},
'expired-callback':function(){post({expired:true});},'before-interactive-callback':function(){post({tap:true});},
'after-interactive-callback':function(){post({tap:false});}});}
</script></body></html>`,
    [],
  );

  const answer = useCallback((token: string | undefined) => {
    const pending = waiting.current.splice(0);
    pending.forEach((resolve) => {
      resolve(token);
    });
  }, []);

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const data = JSON.parse(event.nativeEvent.data) as CheckMessage;
      if (data.tap !== undefined) {
        setTapWanted(data.tap);
        return;
      }
      if (data.expired) {
        ready.current = null;
        return;
      }
      // Cloudflare couldn't decide (blocked, offline): requests go without, and the server says what it wanted.
      failed.current = data.token === null;
      const token = data.token ?? undefined;
      if (waiting.current.length > 0) answer(token);
      else ready.current = token ?? null;
    },
    [answer],
  );

  const next = useCallback((): Promise<string | undefined> => {
    if (TURNSTILE_SITE_KEY === null) return Promise.resolve(undefined);
    const token = ready.current;
    ready.current = null;
    // Each token is spent once; the widget makes the next one.
    view.current?.injectJavaScript('try{turnstile.reset();}catch(e){}true;');
    if (token !== null) return Promise.resolve(token);
    if (failed.current) return Promise.resolve(undefined);
    return new Promise((resolve) => {
      waiting.current.push(resolve);
      setTimeout(() => {
        const at = waiting.current.indexOf(resolve);
        if (at < 0) return;
        waiting.current.splice(at, 1);
        resolve(undefined);
      }, TOKEN_WAIT_MS);
    });
  }, [answer]);

  const element =
    TURNSTILE_SITE_KEY === null ? null : (
      <View
        style={tapWanted ? styles.shown : styles.unseen}
        pointerEvents={tapWanted ? 'auto' : 'none'}
      >
        <WebView
          ref={view}
          originWhitelist={['*']}
          source={{ html, baseUrl: APP_HOST }}
          onMessage={onMessage}
          // Item 4: the widget's own links (Privacy, Help) open a new window; Android gave it to the browser app.
          onOpenWindow={(event) => {
            openLink(event.nativeEvent.targetUrl);
          }}
          style={styles.view}
          scrollEnabled={false}
        />
      </View>
    );
  return { element, next };
}

const styles = StyleSheet.create({
  shown: { height: 72, marginTop: 14, marginHorizontal: 16 },
  // Out of the layout and out of sight, but alive, so its token is ready before the number is typed.
  unseen: { position: 'absolute', left: 0, top: 0, width: 300, height: 72, opacity: 0 },
  view: { backgroundColor: 'transparent' },
});
