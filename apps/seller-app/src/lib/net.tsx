import NetInfo from '@react-native-community/netinfo';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

/** How long "আবার অনলাইন" (C-95) stays after the connection comes back. */
export const BACK_ONLINE_MS = 3000;

/**
 * SA-17 and C-94…C-97 (the polish): the phone's connection as the shop's screens read it.
 * - `online`: false while Android reports no connection.
 * - `back`: true for a moment after it came back (C-95's green bar).
 * - `round`: counts each return and each আবার চেষ্টা করুন; a page that hadn't loaded reads again on it.
 * - `pageBars`: the bar is drawn under each page's own header (a shop open); elsewhere the app's one bar at the top.
 * - `blank`: the screens (by their navigation key) that show C-96's "never loaded" page, so their bar stays away.
 */
export interface Net {
  online: boolean;
  back: boolean;
  round: number;
  pageBars: boolean;
  retry: () => void;
  blank: ReadonlySet<string>;
  markBlank: (key: string, on: boolean) => void;
}

const ALWAYS_ONLINE: Net = {
  online: true,
  back: false,
  round: 0,
  pageBars: false,
  retry: () => undefined,
  blank: new Set(),
  markBlank: () => undefined,
};

export const NetContext = createContext<Net>(ALWAYS_ONLINE);

export function useNet(): Net {
  return useContext(NetContext);
}

/** The value a preview screen draws (compare/): offline, just back, or none. */
export function previewNet(state: 'offline' | 'back'): Net {
  return { ...ALWAYS_ONLINE, online: state !== 'offline', back: state === 'back', pageBars: true };
}

/** Watches Android's connection for the whole app (App), and gives each screen its state. */
export function NetProvider(props: {
  online: boolean;
  pageBars: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  const [round, setRound] = useState(0);
  const [back, setBack] = useState(false);
  const [blank, setBlank] = useState<ReadonlySet<string>>(new Set());
  const was = useRef(props.online);
  useEffect(() => {
    const before = was.current;
    was.current = props.online;
    if (before || !props.online) {
      if (!props.online) setBack(false);
      return undefined;
    }
    // Back online: what hadn't loaded reads again, and the green bar shows for a moment.
    setRound((n) => n + 1);
    setBack(true);
    const done = setTimeout(() => {
      setBack(false);
    }, BACK_ONLINE_MS);
    return () => {
      clearTimeout(done);
    };
  }, [props.online]);
  const retry = useCallback(() => {
    void NetInfo.refresh().then((state) => {
      if (state.isConnected !== false) setRound((n) => n + 1);
    });
  }, []);
  const markBlank = useCallback((key: string, on: boolean) => {
    setBlank((now) => {
      if (now.has(key) === on) return now;
      const next = new Set(now);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  const value = useMemo<Net>(
    () => ({
      online: props.online,
      back,
      round,
      pageBars: props.pageBars,
      retry,
      blank,
      markBlank,
    }),
    [props.online, back, round, props.pageBars, retry, blank, markBlank],
  );
  return <NetContext.Provider value={value}>{props.children}</NetContext.Provider>;
}
