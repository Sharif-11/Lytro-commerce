import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { ApiClientError } from '@lytronix/api-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, View } from 'react-native';
import { openInTab } from '../../lib/custom-tab';
import { copyText } from '../../../modules/lytro-share/src';
import { failureOf, useHub, type RootParams } from '../../hub/hub-context';
import { taka } from '../../hub/rules';
import { Icon, Note, T } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import type { PayMethod, PayView } from '../model';
import {
  credits,
  dayMonth,
  methodLine,
  payScreenOf,
  pickerSections,
  rowTime,
  trxShapeOk,
  waitsForNews,
  walletName,
  type PayScreen,
} from '../rules';
import {
  Kv,
  MenuPage,
  NoPin,
  PayChip,
  PayHead,
  PayIcon,
  PayMark,
  PayState,
  Pill,
  Row,
  Sec,
  WideBtn,
} from '../ui';
import { bw } from '../words';
import { SendMoneyPage, type Typed, type TypedProblem } from './send-money';

/** Where paying Lytro starts (SELLER-APP-DESIGN §7f): the payment, a top-up or not, and the wallet picked before. */
export interface PayParams {
  paymentId: string;
  topUp: boolean;
  method?: string;
  /** A plan that gives credits: G-50's "বেসিক নিলে: …" line. */
  creditNote?: { plan: string; credit: string };
}

/** The server's word for a refused field (API-16 `details.fields`), as the page words it. */
export function problemOf(error: unknown): TypedProblem {
  if (!(error instanceof ApiClientError)) return null;
  const fields = error.details['fields'];
  if (!Array.isArray(fields)) return null;
  for (const row of fields as { field?: unknown; problem?: unknown }[]) {
    if (row.field === 'senderNumber') return 'sender';
    if (row.field === 'transactionId') return row.problem === 'already_used' ? 'used' : 'shape';
  }
  return null;
}

/**
 * Paying Lytro, natively (G-40…G-56): the method picker from the console's ways, bKash's own checkout handed to the
 * browser (automatic), Send Money and bank drawn as the web page, then the page's states read from the same session —
 * matching the SMS, paid, on and being checked (trust first), waiting for Lytro, the amount not matching, rejected.
 * The page's window and its ring are the server's; the app reads them every 3 seconds while something can change.
 */
export function PayScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<NavigationProp<RootParams>>();
  const route = useRoute<RouteProp<RootParams, 'Pay'>>();
  const { paymentId, topUp } = route.params;
  const [view, setView] = useState<PayView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(route.params.method ?? null);
  const [byHand, setByHand] = useState(false);
  const [typed, setTyped] = useState<Typed>({ transactionId: '', senderNumber: '' });
  const [problem, setProblem] = useState<TypedProblem>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [until, setUntil] = useState<string | null>(null);
  const live = useRef(true);

  const read = useCallback(() => {
    hub.billing
      .payView(paymentId, topUp)
      .then((answer) => {
        if (!live.current) return;
        setView(answer);
        setError(null);
      })
      .catch((failure: unknown) => {
        if (live.current) setError(failureOf(failure).text);
      });
  }, [hub.billing, paymentId, topUp]);

  useEffect(() => {
    live.current = true;
    read();
    const tick = setInterval(() => {
      setNow(new Date());
    }, 1000);
    // Back from bKash's own checkout in the browser: read what it came to.
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') read();
    });
    return () => {
      live.current = false;
      clearInterval(tick);
      foreground.remove();
    };
  }, [read]);

  const screen: PayScreen | null = view ? payScreenOf(view, chosen, now, byHand) : null;

  // The waiting screens change by themselves: read again every 3 seconds, as the page polls.
  const polling = screen !== null && waitsForNews(screen);
  useEffect(() => {
    if (!polling) return undefined;
    const poll = setInterval(read, 3000);
    return () => {
      clearInterval(poll);
    };
  }, [polling, read]);

  // Paid: the plan's new end, for "চালু থাকছে · … পর্যন্ত".
  useEffect(() => {
    if (screen !== 'verified') return;
    hub.reloadHome();
    void hub.reloadMe().then((me) => {
      setUntil(me?.tenant?.periodEnd ?? null);
    });
  }, [screen]);

  const back = useCallback((): boolean => {
    if (
      (screen === 'wallet' || screen === 'bank' || screen === 'hand') &&
      (view?.methods.length ?? 0) > 1
    ) {
      setChosen(null);
      setByHand(false);
      setProblem(null);
      return true;
    }
    navigation.goBack();
    return true;
  }, [screen, view?.methods.length, navigation]);

  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', back);
    return () => {
      handler.remove();
    };
  }, [back]);

  const verify = (method: PayMethod): void => {
    const transactionId = typed.transactionId.trim().toUpperCase();
    const sender = typed.senderNumber.trim();
    if (!trxShapeOk(transactionId)) {
      setProblem('shape');
      return;
    }
    if (method.kind !== 'bank' && sender === '') {
      setProblem('sender');
      return;
    }
    setBusy(true);
    setProblem(null);
    hub.billing
      .pay(paymentId, topUp, {
        method: method.method,
        transactionId,
        ...(method.kind !== 'bank' ? { senderNumber: sender } : {}),
      })
      .then((answer) => {
        setView(answer);
        setNow(new Date());
        hub.reloadHome();
      })
      .catch((failure: unknown) => {
        const refused = problemOf(failure);
        if (refused !== null) setProblem(refused);
        else {
          hub.toast(failureOf(failure).text);
          read();
        }
      })
      .finally(() => {
        setBusy(false);
      });
  };

  const home = (): void => {
    navigation.navigate('Tabs', { screen: 'home' });
  };
  const toBilling = (): void => {
    if (topUp) navigation.navigate('Tabs', { screen: 'money' });
    else navigation.navigate('Billing');
  };

  if (view === null || screen === null)
    return (
      <MenuPage title={bw('payT')}>
        {error ? (
          <Note kind="err" icon="warn">
            {error}
          </Note>
        ) : null}
      </MenuPage>
    );

  const picked = view.methods.find((method) => method.method === chosen) ?? null;
  if ((screen === 'wallet' || screen === 'bank') && picked)
    return (
      <SendMoneyPage
        method={picked}
        amount={view.amount}
        expiresAt={view.expiresAt}
        now={now}
        typed={typed}
        problem={problem}
        busy={busy}
        onTyped={(next) => {
          setTyped(next);
          setProblem(null);
        }}
        onVerify={() => {
          verify(picked);
        }}
        onBack={back}
        onClose={() => {
          navigation.goBack();
        }}
        onCopy={(value) => {
          copyText(value);
          hub.toast(bw('ppCopied', { n: value }));
        }}
      />
    );

  return (
    <PayBody
      view={view}
      screen={screen}
      now={now}
      until={until}
      creditNote={route.params.creditNote ?? null}
      onPick={(method) => {
        setChosen(method);
        setProblem(null);
      }}
      onHand={() => {
        // Item 4: the payment page in a tab over the app, so paying ends back in the app (this screen reads again).
        if (view.pageUrl) openInTab(`${view.pageUrl}?w=${chosen ?? 'bkash'}`);
      }}
      onSelf={() => {
        // "নিজে টাকা পাঠান": the same wallet by Send Money, as the page's hand=1 does.
        setChosen(chosen ?? view.method ?? view.methods[0]?.method ?? null);
        setByHand(true);
      }}
      onRetry={() => {
        setByHand(false);
        setChosen(view.method ?? view.methods[0]?.method ?? null);
      }}
      onHome={home}
      onBilling={toBilling}
      onAgain={() => {
        if (topUp)
          navigation.navigate('Tabs', { screen: 'money', params: { topUp: true, at: Date.now() } });
        else navigation.navigate('Plans');
      }}
      onBack={back}
    />
  );
}

/** Every screen of the flow but Send Money and bank, from the page's session (the preview build shows each). */
export function PayBody(props: {
  view: PayView;
  screen: PayScreen;
  now: Date;
  until: string | null;
  creditNote: { plan: string; credit: string } | null;
  onPick: (method: string) => void;
  onHand: () => void;
  onSelf: () => void;
  onRetry: () => void;
  onHome: () => void;
  onBilling: () => void;
  onAgain: () => void;
  onBack: () => void;
}): React.JSX.Element {
  const { view } = props;
  const method = view.submitted?.method ?? view.method;
  const amount = taka(view.amount);
  const what =
    view.kind === 'top_up' ? bw('topUpFor', { credits: credits(view.amount) }) : view.label;
  const head = <PayHead method={method} what={what} amount={amount} />;
  const addon = view.kind === 'addon' || view.trust?.what === 'addon';
  const foot = (
    label: string,
    onPress: () => void,
    second?: { label: string; onPress: () => void },
  ): React.JSX.Element => (
    <>
      {second ? (
        <WideBtn
          tone="outline"
          label={second.label}
          onPress={second.onPress}
          style={{ flex: 1, backgroundColor: '#fff' }}
        />
      ) : null}
      <WideBtn label={label} onPress={onPress} style={{ flex: second ? 1.3 : 1 }} />
    </>
  );
  const typedRows = (
    <View style={styles.kvs}>
      {view.submitted ? <Kv k={bw('trxId')} v={view.submitted.transactionId} /> : null}
      {view.submitted?.senderNumber ? (
        <Kv k={bw('sentFrom')} v={view.submitted.senderNumber} />
      ) : null}
    </View>
  );
  const waiting = (why: string): React.JSX.Element => (
    <MenuPage title={bw('payT')} onBack={props.onBack} foot={foot(bw('toHome'), props.onHome)}>
      {head}
      <PayState
        visual={<PayIcon bg="#d3f2ee" fg="#006b63" icon="schedule" />}
        title={bw('lytroConfirms')}
        text={`${why}\n${bw('notified')}`}
      />
    </MenuPage>
  );
  switch (props.screen) {
    case 'none':
      return (
        <MenuPage title={bw('payT')} onBack={props.onBack}>
          {head}
          <PayState
            visual={<PayIcon bg="#eef1f0" fg="#4b5563" icon="lock" />}
            title={bw('noMethodsT')}
            text=""
          />
        </MenuPage>
      );
    case 'pick':
    case 'wallet':
    case 'bank': {
      const { wallets, banks } = pickerSections(view.methods);
      const row = (each: PayMethod): React.JSX.Element => (
        <Row
          key={each.method}
          onPress={() => {
            props.onPick(each.method);
          }}
          padV={12}
          lead={<PayMark method={each.method} size={44} />}
          title={walletName(each.method)}
          sub={methodLine(each)}
          right={<Icon name="chev" size={20} color={color.onSurfaceVariant} />}
        />
      );
      return (
        <MenuPage title={bw('payT')} onBack={props.onBack}>
          <PayHead method={null} what={what} amount={amount} />
          {wallets.length > 0 ? <Sec title={bw('mobileBanking')} /> : null}
          {wallets.map(row)}
          {banks.length > 0 ? <Sec title={bw('bankTransfer')} /> : null}
          {banks.map(row)}
          <NoPin />
        </MenuPage>
      );
    }
    case 'hand':
      return (
        <MenuPage
          title={bw('payT')}
          onBack={props.onBack}
          foot={foot(bw('goOn'), props.onHand, {
            label: bw('sendYourself'),
            onPress: props.onSelf,
          })}
        >
          {head}
          <PayState
            visual={
              <View style={[styles.circle, { backgroundColor: '#fff' }]}>
                <PayMark method={method ?? 'bkash'} size={64} />
              </View>
            }
            title={bw('handT', { wallet: walletName(method) })}
            text={bw('handP')}
          />
          <NoPin />
        </MenuPage>
      );
    case 'gateway-cancelled':
    case 'gateway-failed':
      return (
        <MenuPage
          title={bw('payT')}
          onBack={props.onBack}
          foot={foot(bw('gwRetry', { wallet: walletName(view.method) }), props.onRetry, {
            label: bw('sendYourself'),
            onPress: props.onSelf,
          })}
        >
          {head}
          <PayState
            visual={<PayIcon bg="#ffefcc" fg="#5a3c00" icon="warn" />}
            title={bw(props.screen === 'gateway-cancelled' ? 'gwCancelT' : 'gwFailT', {
              wallet: walletName(view.method),
            })}
            text={bw('gwP')}
          />
        </MenuPage>
      );
    case 'checking':
      return (
        <MenuPage title={bw('payT')} onBack={props.onBack}>
          {head}
          <PayState visual={<Ring />} title={bw('checkingT')} text={bw('checkingP')} />
          {typedRows}
        </MenuPage>
      );
    case 'verified': {
      const text =
        view.kind === 'top_up'
          ? bw('paidTopUpP', { credits: credits(view.amount) })
          : !addon && props.until
            ? bw('paidPlanP', { plan: view.label, date: dayMonth(props.until) })
            : bw('paidOtherP');
      return (
        <MenuPage
          title={bw('payT')}
          onBack={props.onBack}
          foot={foot(view.kind === 'top_up' ? bw('toWallet') : bw('toBilling'), props.onBilling)}
        >
          <PayState
            visual={<PayIcon bg="#d3f2ee" fg="#006b63" icon="check" />}
            title={bw('paidT')}
            text={text}
          />
          <View style={[styles.kvs, { paddingTop: 12 }]}>
            <Kv k={bw('forWhat')} v={what} />
            <Kv k={bw('money')} v={amount} />
            {method ? <Kv k={bw('methodK')} v={<PayChip method={method} />} /> : null}
            {view.submitted ? <Kv k={bw('trxId')} v={view.submitted.transactionId} /> : null}
            {view.submitted ? (
              <Kv k={bw('timeK')} v={rowTime(view.submitted.submittedAt, props.now)} />
            ) : null}
          </View>
        </MenuPage>
      );
    }
    case 'trusted':
      return (
        <MenuPage title={bw('payT')} onBack={props.onBack} foot={foot(bw('toHome'), props.onHome)}>
          <PayState
            visual={<PayIcon bg="#ffefcc" fg="#5a3c00" icon="schedule" />}
            title={bw(addon ? 'tfAddonT' : 'tfPlanT')}
            text={bw(addon ? 'tfAddonP' : 'tfPlanP')}
          />
          <View style={[styles.kvs, { paddingTop: 12 }]}>
            <Kv
              k={bw('forWhat')}
              v={
                view.trust?.until
                  ? bw('tfUntil', { what: view.label, date: dayMonth(view.trust.until) })
                  : view.label
              }
            />
            <Kv k={bw('stateK')} v={<Pill label={bw('st.trusted')} tone="p" />} />
            {method ? <Kv k={bw('methodK')} v={<PayChip method={method} />} /> : null}
            {view.submitted ? <Kv k={bw('trxId')} v={view.submitted.transactionId} /> : null}
          </View>
          <View style={{ height: 10 }} />
          {props.creditNote ? (
            <Note kind="calm" icon="wallet">
              {bw('creditsWhenTaken', {
                plan: props.creditNote.plan,
                credits: credits(props.creditNote.credit),
              })}
            </Note>
          ) : null}
        </MenuPage>
      );
    case 'top-up-waits':
      return (
        <MenuPage
          title={bw('payT')}
          onBack={props.onBack}
          foot={foot(bw('toWallet'), props.onBilling)}
        >
          {head}
          <PayState
            visual={<PayIcon bg="#d3f2ee" fg="#006b63" icon="schedule" />}
            title={bw('lytroConfirms')}
            text={bw('topUpWaitP')}
          />
        </MenuPage>
      );
    case 'waits-open':
      return waiting(bw('waitOpen'));
    case 'waits-rejected':
      return waiting(bw('waitRejected'));
    case 'manual':
      return waiting(bw('manualP'));
    case 'late':
      return (
        <MenuPage title={bw('payT')} onBack={props.onBack} foot={foot(bw('toHome'), props.onHome)}>
          {head}
          <PayState
            visual={<PayIcon bg="#d3f2ee" fg="#006b63" icon="schedule" />}
            title={bw('lateT')}
            text={`${bw('lateP')}\n${bw('notified')}`}
          />
          {typedRows}
        </MenuPage>
      );
    case 'review': {
      const reason = view.review?.reason ?? 'other';
      return (
        <MenuPage title={bw('payT')} onBack={props.onBack} foot={foot(bw('toHome'), props.onHome)}>
          {head}
          <PayState
            visual={<PayIcon bg="#ffefcc" fg="#5a3c00" icon="warn" />}
            title={bw(
              reason === 'amount'
                ? 'reviewT'
                : reason === 'sender'
                  ? 'reviewSenderT'
                  : 'reviewOtherT',
            )}
            text={bw(
              reason === 'amount'
                ? 'reviewP'
                : reason === 'sender'
                  ? 'reviewSenderP'
                  : 'reviewOtherP',
            )}
          />
          <View style={[styles.kvs, { paddingTop: 10 }]}>
            {view.submitted ? <Kv k={bw('trxId')} v={view.submitted.transactionId} /> : null}
            <Kv k={bw('money')} v={amount} />
          </View>
        </MenuPage>
      );
    }
    case 'rejected':
      return (
        <MenuPage
          title={bw('payT')}
          onBack={props.onBack}
          foot={foot(bw('payAgain'), props.onAgain)}
        >
          {head}
          <PayState
            visual={<PayIcon bg="#ffdad6" fg="#410002" icon="warn" />}
            title={bw('rejectedT')}
            text={view.trust?.on ? bw(addon ? 'tfAddonBack' : 'tfPlanBack') : ''}
          />
          {view.rejected?.note ? (
            <View style={styles.said}>
              <T size={13.5} line={1.5}>
                {bw('lytroSaid', { note: view.rejected.note })}
              </T>
            </View>
          ) : null}
          <T
            size={13}
            color={color.onSurfaceVariant}
            style={{ paddingHorizontal: 20, paddingBottom: 8 }}
          >
            {bw('payAgainFromBilling')}
          </T>
        </MenuPage>
      );
    case 'expired':
    case 'cancelled':
      return (
        <MenuPage
          title={bw('payT')}
          onBack={props.onBack}
          foot={foot(bw('payAgain'), props.onAgain)}
        >
          {head}
          <PayState
            visual={
              <PayIcon
                bg="#eef1f0"
                fg="#4b5563"
                icon={props.screen === 'expired' ? 'schedule' : 'close'}
              />
            }
            title={bw(props.screen === 'expired' ? 'expiredT' : 'cancelledT')}
            text={bw(props.screen === 'expired' ? 'expiredP' : 'cancelledP')}
          />
        </MenuPage>
      );
  }
}

/** G-48's ring (`payRing`): 84dp, 7dp, teal over its pale track on two sides. */
function Ring(): React.JSX.Element {
  return <View style={styles.ring} />;
}

const styles = StyleSheet.create({
  kvs: { paddingHorizontal: 20 },
  circle: {
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 7,
    borderColor: '#d3f2ee',
    borderTopColor: '#006b63',
    borderRightColor: '#006b63',
  },
  said: {
    marginTop: 6,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
});
