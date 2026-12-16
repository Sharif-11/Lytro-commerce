import { canBuy } from '../../config';
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { failureOf, useHub, type Failure, type RootParams } from '../../hub/hub-context';
import { Dialog, DialogText, TextButton } from '../../hub/ui/dialog';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { Btn, Icon, Note, Sheet, SkeletonRows, T } from '../../hub/ui/kit';
import { Card, LeadTile, Page } from '../../settings/kit';
import { color } from '../../ui/theme';
import { dayMonth } from '../../billing/rules';
import { ListenerApi } from '../listener-api';
import type { ListenerApp, ListenerPhone, ListenerPhones, PairingCode } from '../model';
import {
  activeOf,
  appLine,
  arrivedPhone,
  codeLeft,
  flagged,
  goneLine,
  goneOf,
  isFull,
  lastSeenWords,
  leadLine,
  mayManage,
  pairLink,
  PHONE_NAME_MAX,
  phoneLine,
  spacedCode,
} from '../rules';
import { lw } from '../words';

type Nav = NavigationProp<RootParams>;

/** While the pair sheet is open it looks for the new phone this often, so pairing shows by itself (the web's). */
const WAITING_POLL_MS = 5_000;

/**
 * F-31, the listener phone (the web's settings/listener, LSN-02, LSN-20, §7.37, §7.44): the phones reading this shop's
 * payment SMS, each with its health and today's receipts, a cancelled one kept with why; the Listener app's download;
 * and ফোন পেয়ার করুন for whoever may manage phones, until the plan's limit (LSN-08).
 */
export function ListenerScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const api = useMemo(() => new ListenerApi(hub.client), [hub.client]);
  const [phones, setPhones] = useState<ListenerPhones | null>(null);
  const [app, setApp] = useState<ListenerApp | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pairing, setPairing] = useState(false);
  const [appOpen, setAppOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [asking, setAsking] = useState<ListenerPhone | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelFailure, setCancelFailure] = useState<Failure | null>(null);
  const canManage = mayManage(hub.viewer);

  const load = useCallback(() => {
    api
      .phones()
      .then((answer) => {
        setPhones(answer);
        setFailure(null);
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      });
    api
      .app()
      .then(setApp)
      .catch(() => {
        setApp({ release: null });
      });
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const open = phones ? (activeOf(phones).find((each) => each.id === openId) ?? null) : null;

  return (
    <ListenerBody
      phones={phones}
      app={app}
      failure={failure}
      canManage={canManage}
      now={new Date()}
      onRetry={load}
      onPair={() => {
        setPairing(true);
      }}
      onFull={() => {
        hub.toast(lw('fullPlay'));
      }}
      onOpen={(phone) => {
        setOpenId(phone.id);
      }}
      onCancel={(phone) => {
        setCancelFailure(null);
        setAsking(phone);
      }}
      onDownload={(url) => {
        void Linking.openURL(url).catch(() => undefined);
      }}
      onPlans={() => {
        navigation.navigate('Plans');
      }}
      sheets={
        <>
          {pairing ? (
            <PairSheet
              api={api}
              known={phones?.devices.map((each) => each.id) ?? []}
              onClose={() => {
                setPairing(false);
                load();
              }}
              onNoApp={() => {
                setPairing(false);
                setAppOpen(true);
              }}
            />
          ) : null}
          <AppSheet
            open={appOpen}
            app={app}
            onClose={() => {
              setAppOpen(false);
            }}
            onDownload={(url) => {
              void Linking.openURL(url).catch(() => undefined);
            }}
          />
          {open ? (
            <PhoneSheet
              phone={open}
              canManage={canManage}
              now={new Date()}
              onClose={() => {
                setOpenId(null);
              }}
              onRename={(name) =>
                api.rename(open.id, name).then(() => {
                  setOpenId(null);
                  load();
                })
              }
              onCancel={() => {
                setOpenId(null);
                setCancelFailure(null);
                setAsking(open);
              }}
            />
          ) : null}
          <Dialog
            open={asking !== null}
            onClose={() => {
              setAsking(null);
            }}
            title={lw('cancelTitle')}
            buttons={
              <>
                <Btn
                  tone="danger"
                  label={lw('cancel')}
                  busy={cancelling}
                  onPress={() => {
                    if (!asking) return;
                    setCancelling(true);
                    api
                      .cancel(asking.id)
                      .then(() => {
                        hub.toast(lw('cancelled', { name: asking.name }));
                        setAsking(null);
                        load();
                      })
                      .catch((error: unknown) => {
                        setCancelFailure(failureOf(error));
                      })
                      .finally(() => {
                        setCancelling(false);
                      });
                  }}
                />
                <Btn
                  tone="text"
                  label={lw('keep')}
                  onPress={() => {
                    setAsking(null);
                  }}
                />
              </>
            }
          >
            <DialogText>{lw('cancelText', { name: asking?.name ?? '' })}</DialogText>
            {cancelFailure ? (
              <View style={{ marginTop: 10, marginHorizontal: -16 }}>
                <ErrorNote failure={cancelFailure} saving={false} />
              </View>
            ) : null}
          </Dialog>
        </>
      }
    />
  );
}

/** F-31 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function ListenerBody(props: {
  phones: ListenerPhones | null;
  app: ListenerApp | null;
  failure: Failure | null;
  canManage: boolean;
  now: Date;
  onRetry: () => void;
  onPair: () => void;
  /** PL-12: ফোন পেয়ার করুন tapped with every phone of the plan paired (the Play build keeps the button). */
  onFull?: () => void;
  onOpen: (phone: ListenerPhone) => void;
  onCancel: (phone: ListenerPhone) => void;
  onDownload: (url: string) => void;
  onPlans: () => void;
  sheets?: React.ReactNode;
}): React.JSX.Element {
  const { phones } = props;
  const active = phones ? activeOf(phones) : [];
  const gone = phones ? goneOf(phones) : [];
  const full = phones !== null && isFull(phones);
  return (
    <Page
      title={lw('title')}
      foot={
        // PL-12: the Play build keeps ফোন পেয়ার করুন when the plan's phones are all paired; a tap says so again.
        props.canManage && phones && (!full || !canBuy()) ? (
          <Btn
            label={lw('pair')}
            onPress={full ? (props.onFull ?? props.onPair) : props.onPair}
            style={{ flex: 1 }}
          />
        ) : undefined
      }
      over={props.sheets}
    >
      <View style={styles.lead}>
        <T size={13.5} color={color.onSurfaceVariant} line={1.5}>
          {leadLine(phones)}
        </T>
      </View>
      {props.failure && !phones ? (
        <LoadFailed title={lw('loadFailed')} failure={props.failure} onRetry={props.onRetry} />
      ) : null}
      {!phones && !props.failure ? <SkeletonRows rows={2} /> : null}
      {phones && !props.canManage ? <Note kind="calm">{lw('readOnly')}</Note> : null}
      {props.canManage && full ? (
        // PL-12 (PLAY-RELEASE-PLAN §2): the Play build never offers an upgrade.
        canBuy() ? (
          <Note
            kind="info"
            below={
              <TextButton
                label={lw('seePlan')}
                onPress={props.onPlans}
                style={{ paddingHorizontal: 0, paddingBottom: 0 }}
              />
            }
          >
            {lw('full')}
          </Note>
        ) : null
      ) : null}
      {phones && flagged(phones) ? (
        <Note kind="info" icon="warn">
          {lw('flags')}
        </Note>
      ) : null}
      {active.map((phone) => (
        <PhoneCard
          key={phone.id}
          phone={phone}
          now={props.now}
          canManage={props.canManage}
          onOpen={() => {
            props.onOpen(phone);
          }}
          onCancel={() => {
            props.onCancel(phone);
          }}
        />
      ))}
      {/* Decision 6 (PLAY-RELEASE-PLAN §2.3): the Play build never offers the Listener's download; PL-12 draws its
          line where the Listener's card stands. */}
      {phones && canBuy() ? (
        <AppCard app={props.app} steps={active.length === 0} onDownload={props.onDownload} />
      ) : null}
      {props.canManage && full && !canBuy() ? <Note kind="info">{lw('fullPlay')}</Note> : null}
      {gone.length > 0 ? (
        <View style={{ marginTop: 14 }}>
          <View style={styles.goneHead}>
            <T size={13} weight={700} color={color.onSurfaceVariant}>
              {lw('gone')}
            </T>
          </View>
          {gone.map((phone) => (
            <View key={phone.id} style={styles.goneRow}>
              <LeadTile icon="smartphone" bg={color.surfaceLow} fg={color.onSurfaceVariant} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight={500} color={color.onSurfaceVariant} line={1.35}>
                  {phone.name}
                </T>
                <T size={13} color={color.onSurfaceVariant} line={1.4}>
                  {goneLine(phone)}
                </T>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </Page>
  );
}

/** A paired phone's card (the sketch's F-31): its name, online with today's receipts, and ক্যানসেল. */
function PhoneCard(props: {
  phone: ListenerPhone;
  now: Date;
  canManage: boolean;
  onOpen: () => void;
  onCancel: () => void;
}): React.JSX.Element {
  return (
    <Card onPress={props.onOpen} style={styles.phoneCard}>
      <LeadTile icon="call" bg="#d3f2ee" fg="#043b36" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15} weight={700} lines={1}>
          {props.phone.name}
        </T>
        <T size={12.5} color={props.phone.online ? '#14521a' : '#7a4a00'} lines={2}>
          {phoneLine(props.phone, props.now)}
        </T>
      </View>
      {props.canManage ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={4}
          onPress={props.onCancel}
          style={styles.tbtn}
        >
          <T size={14} weight={600} color={color.error}>
            {lw('cancelShort')}
          </T>
        </Pressable>
      ) : null}
    </Card>
  );
}

/** The four install steps (the web's AppBody), for a card before the first phone and for the app's sheet. */
function Steps(): React.JSX.Element {
  return (
    <View style={{ marginTop: 12 }}>
      <T size={14} weight={600}>
        {lw('appStepsTitle')}
      </T>
      {(['appS1', 'appS2', 'appS3', 'appS4'] as const).map((key, index) => (
        <View key={key} style={styles.step}>
          <T size={13.5} style={{ width: 18 }}>{`${String(index + 1)}.`}</T>
          <T size={13.5} line={1.5} style={{ flex: 1 }}>
            {lw(key)}
          </T>
        </View>
      ))}
    </View>
  );
}

/** The download button, or why there is none now (the web's DownloadButton). */
function Download(props: {
  app: ListenerApp | null;
  onDownload: (url: string) => void;
}): React.JSX.Element | null {
  if (props.app === null) return null;
  const release = props.app.release;
  if (!release)
    return (
      <T size={12.5} color={color.onSurfaceVariant} style={{ marginTop: 8 }}>
        {lw('appNoInfo')}
      </T>
    );
  return (
    <View style={{ marginTop: 8, flexDirection: 'row' }}>
      <Btn
        small
        tone="outline"
        icon="download"
        label={lw('appDownload')}
        onPress={() => {
          props.onDownload(release.url);
        }}
      />
    </View>
  );
}

/** The Listener app's card (the sketch's tonal card; the web's AppCard with the steps before the first phone). */
function AppCard(props: {
  app: ListenerApp | null;
  steps: boolean;
  onDownload: (url: string) => void;
}): React.JSX.Element {
  return (
    <View style={styles.appCard}>
      <T size={14} weight={700}>
        {lw('appTitle')}
      </T>
      <T size={12.5} color={color.onSurfaceVariant} style={{ marginTop: 2 }}>
        {appLine(props.app)}
      </T>
      <Download app={props.app} onDownload={props.onDownload} />
      {props.steps ? <Steps /> : null}
    </View>
  );
}

/** The app's sheet (the web's sh-lp35-app), from the pair sheet's "অ্যাপ এখনও নেই?". */
function AppSheet(props: {
  open: boolean;
  app: ListenerApp | null;
  onClose: () => void;
  onDownload: (url: string) => void;
}): React.JSX.Element {
  return (
    <Sheet open={props.open} onClose={props.onClose} title={lw('appTitle')} scroll>
      <View style={styles.sheetBody}>
        <T size={13.5} color={color.onSurfaceVariant} line={1.5}>
          {appLine(props.app)}
        </T>
        <Download app={props.app} onDownload={props.onDownload} />
        <Steps />
      </View>
    </Sheet>
  );
}

/**
 * Pair a phone (the web's sh-lp35-pair, LSN-01, LSN-09): a single-use code made on opening, open 10 minutes, shown
 * once and never logged; it watches for the phone that uses it. "অ্যাপে খুলুন" pairs this very phone.
 */
function PairSheet(props: {
  api: ListenerApi;
  known: readonly string[];
  onClose: () => void;
  onNoApp: () => void;
}): React.JSX.Element {
  const [code, setCode] = useState<PairingCode | null>(null);
  const [making, setMaking] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [view, setView] = useState<ListenerPhones | null>(null);
  // As they were on opening: the list read again goes on to hold the new phone.
  const [before] = useState(props.known);
  const started = useRef(false);
  const { api } = props;

  const makeCode = useCallback((): void => {
    setMaking(true);
    setFailure(null);
    api
      .pairingCode()
      .then((made) => {
        setCode(made);
        setNow(Date.now());
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setMaking(false);
      });
  }, [api]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    makeCode();
  }, [makeCode]);

  useEffect(() => {
    const tick = setInterval(() => {
      setNow(Date.now());
    }, 1_000);
    const look = setInterval(() => {
      api
        .phones()
        .then(setView)
        .catch(() => undefined);
    }, WAITING_POLL_MS);
    return () => {
      clearInterval(tick);
      clearInterval(look);
    };
  }, [api]);

  const arrived = arrivedPhone(view, before);
  return (
    <PairSheetBody
      code={code}
      now={now}
      making={making}
      failure={failure}
      arrivedName={arrived?.name ?? null}
      onClose={props.onClose}
      onNewCode={makeCode}
      onInApp={(made) => {
        void Linking.openURL(pairLink(made)).catch(() => undefined);
      }}
      onNoApp={props.onNoApp}
    />
  );
}

/** The pair sheet as drawn: the code and its time left, the steps and the wait; or the phone that arrived. */
export function PairSheetBody(props: {
  code: PairingCode | null;
  now: number;
  making: boolean;
  failure: Failure | null;
  arrivedName: string | null;
  onClose: () => void;
  onNewCode: () => void;
  onInApp: (code: string) => void;
  onNoApp: () => void;
}): React.JSX.Element {
  if (props.arrivedName !== null) {
    return (
      <Sheet open onClose={props.onClose} title={lw('pairedTitle')}>
        <View style={[styles.sheetBody, { alignItems: 'center' }]}>
          <View style={styles.okTile}>
            <Icon name="check" color="#14521a" />
          </View>
          <T size={16} line={1.5} style={{ textAlign: 'center', marginTop: 10 }}>
            {lw('pairedText', { name: props.arrivedName })}
          </T>
        </View>
        <View style={styles.sheetFoot}>
          <Btn label={lw('done')} onPress={props.onClose} style={{ flex: 1 }} />
        </View>
      </Sheet>
    );
  }
  const remaining = props.code ? new Date(props.code.expiresAt).getTime() - props.now : 0;
  const expired = props.code !== null && remaining <= 0;
  return (
    <Sheet open onClose={props.onClose} title={lw('pair')}>
      <View style={styles.sheetBody}>
        {props.failure ? (
          <View style={{ marginHorizontal: -16 }}>
            <ErrorNote failure={props.failure} saving={false} />
          </View>
        ) : null}
        {props.code ? (
          <View style={{ alignItems: 'center' }}>
            <T
              size={24}
              weight={600}
              style={[
                { letterSpacing: 3.4 },
                expired ? { textDecorationLine: 'line-through', opacity: 0.35 } : null,
              ]}
            >
              {spacedCode(props.code.code)}
            </T>
            {expired ? null : (
              <T size={14} color={color.onSurfaceVariant} style={{ marginTop: 4 }}>
                {lw('openFor', { left: codeLeft(remaining) })}
              </T>
            )}
          </View>
        ) : props.making ? (
          <SkeletonRows rows={1} />
        ) : null}
        {expired ? (
          <View style={{ marginHorizontal: -16, marginTop: 12 }}>
            <Note kind="info">{lw('expired')}</Note>
          </View>
        ) : null}
        {props.code && !expired ? (
          <>
            {(['pairS1', 'pairS2'] as const).map((key, index) => (
              <View key={key} style={styles.step}>
                <T size={15} style={{ width: 20 }}>{`${String(index + 1)}.`}</T>
                <T size={15} line={1.5} style={{ flex: 1 }}>
                  {lw(key)}
                </T>
              </View>
            ))}
            <View style={{ flexDirection: 'row', marginTop: 12 }}>
              <Btn
                tone="outline"
                label={lw('inApp')}
                onPress={() => {
                  if (props.code) props.onInApp(props.code.code);
                }}
                style={{ flex: 1 }}
              />
            </View>
            <View style={styles.waiting}>
              <Icon name="clock" size={20} color={color.onSurfaceVariant} />
              <T size={14} color={color.onSurfaceVariant}>
                {lw('waiting')}
              </T>
            </View>
            {canBuy() ? (
              <TextButton
                icon="download"
                label={lw('noApp')}
                onPress={props.onNoApp}
                style={{ paddingHorizontal: 0 }}
              />
            ) : null}
          </>
        ) : null}
      </View>
      {expired ? (
        <View style={styles.sheetFoot}>
          <Btn
            label={lw('newCode')}
            busy={props.making}
            onPress={props.onNewCode}
            style={{ flex: 1 }}
          />
        </View>
      ) : null}
    </Sheet>
  );
}

/**
 * One phone (the web's sh-lp35-phone, LSN-20): what it is and how it's doing. Whoever may manage phones renames it, or
 * cancels it, which asks first.
 */
function PhoneSheet(props: {
  phone: ListenerPhone;
  canManage: boolean;
  now: Date;
  onClose: () => void;
  onRename: (name: string) => Promise<void>;
  onCancel: () => void;
}): React.JSX.Element {
  const [name, setName] = useState(props.phone.name);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const trimmed = name.trim();
  const { phone } = props;
  const kv = (label: string, value: string): React.JSX.Element => (
    <View key={label} style={styles.kv}>
      <T size={14} color={color.onSurfaceVariant}>
        {label}
      </T>
      <T size={14} weight={500}>
        {value}
      </T>
    </View>
  );
  return (
    <Sheet open onClose={props.onClose} title={lw('phoneTitle')} scroll>
      {props.canManage ? (
        <Field
          label={lw('phoneName')}
          value={name}
          onChange={setName}
          max={PHONE_NAME_MAX}
          labelBg={color.surfaceLowest}
        />
      ) : null}
      <View style={styles.sheetBody}>
        {props.canManage ? null : kv(lw('phoneName'), phone.name)}
        {phone.model ? kv(lw('model'), phone.model) : null}
        {phone.appVersion ? kv(lw('version'), phone.appVersion) : null}
        {kv(lw('pairedOn'), dayMonth(phone.pairedAt))}
        {kv(lw('lastSeen'), lastSeenWords(phone, props.now))}
        {kv(lw('receiptsToday'), String(phone.uploadsToday))}
      </View>
      <ErrorNote failure={failure} />
      {props.canManage ? (
        <View style={styles.sheetFoot}>
          <Btn
            tone="text"
            label={lw('cancel')}
            textColor={color.error}
            onPress={props.onCancel}
            style={{ flex: 1 }}
          />
          <Btn
            label={lw('save')}
            busy={saving}
            disabled={trimmed.length === 0}
            onPress={() => {
              if (trimmed === phone.name) {
                props.onClose();
                return;
              }
              setSaving(true);
              setFailure(null);
              props
                .onRename(trimmed)
                .catch((error: unknown) => {
                  setFailure(failureOf(error));
                })
                .finally(() => {
                  setSaving(false);
                });
            }}
            style={{ flex: 1 }}
          />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lead: { paddingHorizontal: 20, paddingBottom: 8 },
  phoneCard: {
    marginBottom: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tbtn: { paddingVertical: 8, paddingHorizontal: 10 },
  appCard: {
    marginHorizontal: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLow,
  },
  step: { flexDirection: 'row', gap: 4, marginTop: 6 },
  goneHead: { paddingHorizontal: 20, paddingBottom: 4 },
  goneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 9,
    paddingHorizontal: 16,
    minHeight: 56,
    opacity: 0.8,
  },
  sheetBody: { paddingHorizontal: 20, paddingBottom: 8 },
  sheetFoot: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 8 },
  okTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#dcf2dc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: color.outlineVariant,
  },
});
