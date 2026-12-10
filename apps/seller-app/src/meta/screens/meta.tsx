import { useNavigation, type NavigationProp } from '@react-navigation/native';
import type { MetaConnectPageView, MetaConnectionView } from '@lytronix/validators';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import { copyText } from '../../../modules/lytro-share/src';
import { Dialog, DialogButton } from '../../catalogue/ui';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { allows } from '../../hub/rules';
import { Field } from '../../hub/ui/field';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Btn, Icon, Note, Sheet, SkeletonRows, T } from '../../hub/ui/kit';
import { currentLanguage } from '../../i18n';
import { Card, Lead, Page } from '../../settings/kit';
import { OutlinedField } from '../../ui/outlined-field';
import { HANG, color } from '../../ui/theme';
import type { AdTracking, CatalogFeed } from '../model';
import {
  META_STEPS,
  connectedRows,
  metaStep,
  pixelDigits,
  stepMark,
  trackingInput,
} from '../rules';
import { mw } from '../words';

type Nav = NavigationProp<RootParams>;

/** Meta's own blue (the sketch's `fb()` and the web's connect button). */
const META_BLUE = '#0866FF';

/**
 * F-18…F-21: Facebook ও Meta (the web's settings/meta, §7.27; FACEBOOK-CONNECT-PLAN). While Facebook connect isn't
 * offered (Meta's developer account is locked, so the switch is off) the page is the manual one, as the web shows it
 * today: the Meta Pixel ID, the Conversions API token (sent once, never shown again: set, it reads "টোকেন আছে · লুকানো"
 * with বদলান and সরান) and the catalog feed link with its steps and নতুন লিংক. Offered, the connect card (F-18) with
 * the manual fields folded (F-21), its steps while it sets up (F-19), or the connection with ডিসকানেক্ট (F-20). Meta's
 * own window is the web's: Facebook দিয়ে কানেক্ট করুন opens the dashboard's page inside the app for it.
 */
export function MetaScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const page = useLoad(() => hub.meta.connection(), []);
  const tracking = useLoad(() => hub.meta.tracking(), []);
  const feed = useLoad(() => hub.meta.feed(), []);
  const [pageNow, setPageNow] = useState<MetaConnectPageView | null>(null);
  const [trackingNow, setTrackingNow] = useState<AdTracking | null>(null);
  const [feedNow, setFeedNow] = useState<CatalogFeed | null>(null);
  const [pixel, setPixel] = useState<string | null>(null);
  const [token, setToken] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [busy, setBusy] = useState<'save' | 'remove' | 'feed' | 'retry' | 'leave' | null>(null);
  const [failure, setFailure] = useState<ReturnType<typeof failureOf> | null>(null);
  const [asking, setAsking] = useState<'feed' | 'leave' | null>(null);
  const manage = allows(hub.viewer, 'settings:manage');

  const shownPage = pageNow ?? page.data;
  const shownTracking = trackingNow ?? tracking.data;
  const shownFeed = feedNow ?? feed.data;

  if (!shownTracking || (page.loading && !shownPage && !page.error)) {
    const error = tracking.error;
    return (
      <Page title={mw('adTitle')}>
        {error ? (
          <LoadFailed
            title={mw('loadFailed')}
            failure={failureOf(error)}
            onRetry={tracking.reload}
          />
        ) : (
          <SkeletonRows rows={4} />
        )}
      </Page>
    );
  }

  const run = <T,>(
    kind: NonNullable<typeof busy>,
    work: () => Promise<T>,
    done: (answer: T) => void,
  ): void => {
    setBusy(kind);
    setFailure(null);
    work()
      .then(done)
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(null);
        setAsking(null);
      });
  };

  const typedPixel = pixel ?? shownTracking.metaPixelId ?? '';
  const save = (): void => {
    run(
      'save',
      () => hub.meta.saveTracking(trackingInput(typedPixel, token)),
      (answer) => {
        setTrackingNow(answer);
        setPixel(null);
        // The token is let go of as soon as the server has it.
        setToken('');
        setReplacing(false);
        hub.toast(mw('saved'));
      },
    );
  };

  return (
    <MetaBody
      page={shownPage ?? null}
      tracking={shownTracking}
      feed={shownFeed ?? null}
      pixel={typedPixel}
      token={token}
      replacing={replacing}
      advanced={advanced}
      busy={busy}
      manage={manage}
      failure={failure}
      onPixel={(typed) => {
        setPixel(pixelDigits(typed));
      }}
      onToken={setToken}
      onReplace={(on) => {
        setReplacing(on);
        if (!on) setToken('');
      }}
      onRemoveToken={() => {
        run(
          'remove',
          () =>
            hub.meta.saveTracking({
              metaPixelId: shownTracking.metaPixelId,
              conversionsApiToken: null,
            }),
          (answer) => {
            setTrackingNow(answer);
            hub.toast(mw('adRemoved'));
          },
        );
      }}
      onSave={save}
      onCopyFeed={() => {
        if (shownFeed && copyText(shownFeed.url)) hub.toast(mw('copied'));
      }}
      onRegenerate={() => {
        setAsking('feed');
      }}
      onAdvanced={setAdvanced}
      onConnect={() => {
        // Meta's window comes back to the dashboard's own page (/auth/meta), which finishes the connection.
        navigation.navigate('Web', { path: `/${hub.slug}/settings/meta` });
      }}
      onRetry={() => {
        run('retry', () => hub.meta.retry(), setPageNow);
      }}
      onLeave={() => {
        setAsking('leave');
      }}
      onSeeOnFacebook={(pageId) => {
        void Linking.openURL(`https://www.facebook.com/${pageId}`);
      }}
      over={
        <>
          <Sheet
            open={asking === 'feed'}
            title={mw('fdRegenTitle')}
            onClose={() => {
              setAsking(null);
            }}
          >
            <T size={15} line={1.5} style={styles.sheetText}>
              {mw('fdRegenCons')}
            </T>
            <View style={styles.sheetFoot}>
              <Btn
                tone="danger"
                label={mw('fdRegen')}
                busy={busy === 'feed'}
                onPress={() => {
                  run(
                    'feed',
                    () => hub.meta.regenerateFeed(),
                    (answer) => {
                      setFeedNow(answer);
                      hub.toast(mw('fdRegenerated'));
                    },
                  );
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Sheet>
          <Dialog
            open={asking === 'leave'}
            title={mw('fcLeaveTitle')}
            body={`${mw('fcLeaveKeep')}: ${mw('fcLeaveKeep1')}; ${mw('fcLeaveKeep2')}.\n${mw('fcLeaveStop')}: ${mw('fcLeaveStop1')}.`}
            onClose={() => {
              setAsking(null);
            }}
          >
            <DialogButton
              label={mw('fcLeave')}
              tone="danger"
              busy={busy === 'leave'}
              onPress={() => {
                run(
                  'leave',
                  () => hub.meta.disconnect(),
                  () => {
                    page.reload();
                    setPageNow(null);
                  },
                );
              }}
            />
            <DialogButton
              label={mw('cancel')}
              tone="text"
              onPress={() => {
                setAsking(null);
              }}
            />
          </Dialog>
        </>
      }
    />
  );
}

/** F-18…F-21 as drawn, for what the server answered (the preview build draws each with the sketch's values). */
export function MetaBody(props: {
  page: MetaConnectPageView | null;
  tracking: AdTracking;
  feed: CatalogFeed | null;
  pixel: string;
  token: string;
  replacing: boolean;
  advanced: boolean;
  busy: 'save' | 'remove' | 'feed' | 'retry' | 'leave' | null;
  manage: boolean;
  failure: ReturnType<typeof failureOf> | null;
  onPixel: (typed: string) => void;
  onToken: (typed: string) => void;
  onReplace: (on: boolean) => void;
  onRemoveToken: () => void;
  onSave: () => void;
  onCopyFeed: () => void;
  onRegenerate: () => void;
  onAdvanced: (open: boolean) => void;
  onConnect: () => void;
  onRetry: () => void;
  onLeave: () => void;
  onSeeOnFacebook: (pageId: string) => void;
  over?: React.ReactNode;
}): React.JSX.Element {
  const step = metaStep(props.page);
  if (step.kind === 'manual' || (step.kind === 'connect' && props.advanced)) {
    return (
      <Page
        title={step.kind === 'manual' ? mw('adTitle') : mw('fcAdvanced')}
        over={props.over}
        {...(step.kind === 'connect'
          ? {
              onBack: () => {
                props.onAdvanced(false);
              },
            }
          : {})}
        foot={
          <Btn
            label={mw('save')}
            busy={props.busy === 'save'}
            disabled={!props.manage || props.busy !== null}
            onPress={props.onSave}
            style={{ flex: 1 }}
          />
        }
      >
        <ErrorNote failure={props.failure} />
        <Manual {...props} />
      </Page>
    );
  }
  return (
    <Page title={mw('adTitle')} over={props.over}>
      <ErrorNote failure={props.failure} />
      {step.kind === 'connect' ? (
        <>
          <View style={styles.connectHead}>
            <FacebookMark size={36} color={META_BLUE} />
            <T size={19} weight={700} style={{ flex: 1 }}>
              {mw('fcTitle')}
            </T>
          </View>
          <Lead line={1.5}>{mw('fcLead')}</Lead>
          {(
            [
              ['store', 'fcWPage', 'fcWPageD'],
              ['flash-on', 'fcWPixel', 'fcWPixelD'],
              ['verified-user', 'fcWSrv', 'fcWSrvD'],
              ['inventory-2', 'fcWCat', 'fcWCatD'],
            ] as const
          ).map(([icon, title, sub]) => (
            <View key={title} style={styles.what}>
              <View style={styles.whatLead}>
                <Icon name={icon} size={20} color="#0b2a63" />
              </View>
              <View style={{ flex: 1 }}>
                <T size={15} weight={700}>
                  {mw(title)}
                </T>
                <T size={12.5} color={color.onSurfaceVariant} line={1.45}>
                  {mw(sub)}
                </T>
              </View>
            </View>
          ))}
          <View style={styles.go}>
            <Pressable
              accessibilityRole="button"
              disabled={!props.manage}
              onPress={props.onConnect}
              style={[styles.goButton, props.manage ? null : { opacity: 0.45 }]}
            >
              <FacebookMark size={20} color="#fff" />
              <T size={15} weight={600} color="#fff" clip>
                {mw('fcGo')}
              </T>
            </Pressable>
          </View>
          <T size={12.5} color={color.onSurfaceVariant} line={1.45} style={styles.never}>
            {mw('fcNever')}
          </T>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              props.onAdvanced(true);
            }}
            style={styles.fold}
          >
            <View style={{ flex: 1 }}>
              <T size={15} weight={500} line={1.35}>
                {mw('fcAdvanced')}
              </T>
              <T size={13} color={color.onSurfaceVariant} line={1.4}>
                {mw('fcAdvancedD')}
              </T>
            </View>
            <Icon name="expand-more" size={20} color={color.onSurfaceVariant} />
          </Pressable>
        </>
      ) : step.kind === 'setting-up' ? (
        <SettingUp
          connection={step.connection}
          failed={step.failed}
          busy={props.busy === 'retry'}
          onRetry={props.onRetry}
        />
      ) : (
        <Connected
          connection={step.connection}
          ended={step.ended}
          feed={props.feed}
          manage={props.manage}
          onLeave={props.onLeave}
          onAgain={props.onConnect}
          onCopyFeed={props.onCopyFeed}
          onSeeOnFacebook={props.onSeeOnFacebook}
        />
      )}
    </Page>
  );
}

/** F-21: the Pixel ID, the Conversions API token (masked, never shown back) and the catalog feed link. */
function Manual(props: {
  tracking: AdTracking;
  feed: CatalogFeed | null;
  pixel: string;
  token: string;
  replacing: boolean;
  busy: 'save' | 'remove' | 'feed' | 'retry' | 'leave' | null;
  manage: boolean;
  onPixel: (typed: string) => void;
  onToken: (typed: string) => void;
  onReplace: (on: boolean) => void;
  onRemoveToken: () => void;
  onCopyFeed: () => void;
  onRegenerate: () => void;
}): React.JSX.Element {
  const set = props.tracking.conversionsApiConnected && !props.replacing;
  // The web has no line above the fields, so the first one's label needs room under the bar, else the page cuts
  // it in half (the polish, F-21).
  return (
    <View style={styles.manual}>
      <Field
        label={mw('adPixel')}
        value={props.pixel}
        onChange={props.onPixel}
        keyboard="number-pad"
        placeholder={mw('adPixelPh')}
        help={mw(props.tracking.metaPixelId ? 'adConnected' : 'adNot')}
        labelBg={color.surface}
        max={25}
      />
      {set ? (
        <View style={styles.tokenBox}>
          <View style={styles.tokenLabel} pointerEvents="none">
            <T size={12} color={color.onSurfaceVariant} line={1.3}>
              {mw('adCapi')}
            </T>
          </View>
          <Icon name="lock" size={20} color="#14521a" />
          <T size={15} weight={500} style={{ flex: 1 }} lines={1}>
            {mw('adCapiSet')}
          </T>
          <Btn
            small
            tone="text"
            label={`${mw('adReplace')}${HANG}`}
            disabled={!props.manage}
            onPress={() => {
              props.onReplace(true);
            }}
          />
          <Btn
            small
            tone="text"
            label={`${mw('adRemove')}${HANG}`}
            busy={props.busy === 'remove'}
            disabled={!props.manage}
            onPress={props.onRemoveToken}
          />
        </View>
      ) : (
        <>
          {/* SEC-08: no keyboard learns or fills the token, and it is never shown in full. */}
          <OutlinedField
            label={mw('adCapi')}
            focused={false}
            value={props.token}
            onChangeText={props.onToken}
            placeholder="EAAG…"
            secureTextEntry
            autoComplete="off"
            autoCorrect={false}
            autoCapitalize="none"
            importantForAutofill="no"
          />
          {props.replacing ? (
            <View style={styles.cancelRow}>
              <Btn
                small
                tone="text"
                label={`${mw('cancel')}${HANG}`}
                onPress={() => {
                  props.onReplace(false);
                }}
              />
            </View>
          ) : null}
        </>
      )}
      <Lead size={12.5}>{mw('adCapiHelp')}</Lead>
      {props.feed ? (
        <View style={styles.feed}>
          <T size={12} color={color.onSurfaceVariant}>
            {mw('fdTitle')}
          </T>
          <View style={styles.feedRow}>
            <T size={13.5} style={styles.feedUrl} lines={1}>
              {props.feed.url.replace(/^https?:\/\//, '')}
            </T>
            <Btn small tone="text" label={`${mw('copy')}${HANG}`} onPress={props.onCopyFeed} />
          </View>
          <T size={12} color={color.onSurfaceVariant}>
            {mw('fdSince', { date: dayOf(props.feed.regeneratedAt) })}
          </T>
        </View>
      ) : null}
      {/* The sketch's line sits right on the steps' heading (no 8dp under it: the polish, F-21). */}
      <Lead size={12.5} bottom={0}>
        {mw('fdLead')}
      </Lead>
      <T size={13} weight={700} color={color.onSurfaceVariant} style={styles.stepsHead}>
        {mw('fdSteps')}
      </T>
      {(['fdS1', 'fdS2', 'fdS3', 'fdS4'] as const).map((each, at) => (
        <View key={each} style={styles.feedStep}>
          <View style={styles.feedStepN}>
            <T size={12} weight={700} color="#fff">
              {String(at + 1)}
            </T>
          </View>
          <T size={14} line={1.45} style={{ flex: 1 }}>
            {mw(each)}
          </T>
        </View>
      ))}
      <View style={styles.cancelRow}>
        <Btn
          small
          tone="outline"
          label={`${mw('fdRegen')}${HANG}`}
          disabled={!props.manage}
          onPress={props.onRegenerate}
        />
      </View>
    </View>
  );
}

/** A day as the web's formatDayMonthYear writes it (3 Dec 2026), in the app's language. */
function dayOf(iso: string): string {
  const day = new Date(iso);
  const months =
    currentLanguage() === 'bn'
      ? [
          'জানুয়ারি',
          'ফেব্রুয়ারি',
          'মার্চ',
          'এপ্রিল',
          'মে',
          'জুন',
          'জুলাই',
          'আগস্ট',
          'সেপ্টেম্বর',
          'অক্টোবর',
          'নভেম্বর',
          'ডিসেম্বর',
        ]
      : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dhaka = new Date(day.getTime() + 6 * 60 * 60 * 1000);
  return `${String(dhaka.getUTCDate())} ${months[dhaka.getUTCMonth()] ?? ''} ${String(dhaka.getUTCFullYear())}`;
}

/** F-19 (FC-5): the four steps, each ticked as it finishes; a failed one retried. */
function SettingUp(props: {
  connection: MetaConnectionView;
  failed: boolean;
  busy: boolean;
  onRetry: () => void;
}): React.JSX.Element {
  let first = true;
  return (
    <View>
      <View style={styles.settingHead}>
        <T size={20} weight={700} style={{ textAlign: 'center' }}>
          {mw(props.failed ? 'fcNearly' : 'fcSetting')}
        </T>
        <T size={14} color={color.onSurfaceVariant} style={{ textAlign: 'center', marginTop: 4 }}>
          {mw(props.failed ? 'fcNearlyP' : 'fcSettingP')}
        </T>
      </View>
      {META_STEPS.map((each) => {
        const mark = stepMark(props.connection.steps[each.step]);
        // The first step not done yet is the one running; the rest wait.
        const now = mark === 'now' && first;
        if (mark === 'now') first = false;
        return (
          <View key={each.step} style={styles.stepRow}>
            {mark === 'done' ? (
              <View style={styles.stepDone}>
                <Icon name="check" size={16} color="#fff" />
              </View>
            ) : mark === 'failed' ? (
              <Icon name="warn" size={24} color={color.error} />
            ) : now ? (
              <ActivityIndicator size={22} color={color.primary} />
            ) : (
              <View style={styles.stepWait} />
            )}
            <T
              size={15}
              weight={mark === 'now' && !now ? 400 : 600}
              {...(mark === 'now' && !now ? { color: color.onSurfaceVariant } : {})}
            >
              {mw(each.words)}
            </T>
          </View>
        );
      })}
      {props.failed ? (
        <View style={styles.cancelRow}>
          <Btn tone="outline" label={mw('fcRetry')} busy={props.busy} onPress={props.onRetry} />
        </View>
      ) : null}
    </View>
  );
}

/** F-20 (FC-8, FC-10): the page, what each part does now, the feed Lytro added, and ডিসকানেক্ট. */
function Connected(props: {
  connection: MetaConnectionView;
  ended: boolean;
  feed: CatalogFeed | null;
  manage: boolean;
  onLeave: () => void;
  onAgain: () => void;
  onCopyFeed: () => void;
  onSeeOnFacebook: (pageId: string) => void;
}): React.JSX.Element {
  const connection = props.connection;
  return (
    <View>
      {props.ended ? (
        <Note kind="info" icon="warn" sub={mw('fcEndedP')}>
          {mw('fcEndedH')}
        </Note>
      ) : null}
      <Card style={styles.pageCard}>
        <FacebookMark size={32} color={META_BLUE} />
        <View style={{ flex: 1 }}>
          <T size={16} weight={700} lines={1}>
            {connection.pageName ?? mw('fcPageFallback')}
          </T>
          <T size={12.5} color={color.onSurfaceVariant}>
            {connection.connectedAt
              ? mw('fcConnectedOn', { date: dayOf(connection.connectedAt) })
              : mw('fcPageFallback')}
          </T>
        </View>
        {connection.pageId ? (
          <Btn
            small
            tone="text"
            label={`${mw('fcSeeOnFb')}${HANG}`}
            onPress={() => {
              if (connection.pageId) props.onSeeOnFacebook(connection.pageId);
            }}
          />
        ) : null}
      </Card>
      {connectedRows(connection).map((row) => (
        <View key={row.label} style={styles.partRow}>
          <View style={{ flex: 1 }}>
            <T size={15} weight={500} line={1.35}>
              {mw(row.label)}
            </T>
            <T size={13} color={color.onSurfaceVariant} line={1.4}>
              {row.pixel ? `${row.pixel} · ${mw(row.value)}` : mw(row.value)}
            </T>
          </View>
          {row.state === 'ok' ? (
            <View style={styles.tick}>
              <Icon name="check" size={16} color="#14521a" />
            </View>
          ) : (
            <View style={[styles.tag, row.state === 'warn' ? styles.tagWarn : null]}>
              <T size={12} weight={600} color={row.state === 'warn' ? '#5a3c00' : '#3d3d3d'} clip>
                {mw(row.state === 'warn' ? 'fcMissingTag' : 'fcStoppedTag')}
              </T>
            </View>
          )}
        </View>
      ))}
      {!props.ended && props.feed ? (
        <View style={[styles.feed, { marginTop: 12 }]}>
          <T size={12} color={color.onSurfaceVariant}>
            {`${mw('fcFeedTitle')} · ${mw('fcFeedAdded')}`}
          </T>
          <View style={styles.feedRow}>
            <T size={13.5} style={styles.feedUrl} lines={1}>
              {props.feed.url.replace(/^https?:\/\//, '')}
            </T>
            <Btn small tone="text" label={`${mw('copy')}${HANG}`} onPress={props.onCopyFeed} />
          </View>
          <T size={12.5} color={color.onSurfaceVariant} line={1.45}>
            {mw('fcFeedP')}
          </T>
        </View>
      ) : null}
      <View style={styles.leave}>
        {props.ended ? (
          <Btn
            label={mw('fcAgain')}
            disabled={!props.manage}
            onPress={props.onAgain}
            style={{ flex: 1 }}
          />
        ) : null}
        <Btn
          tone="outline"
          label={mw('fcLeave')}
          textColor={color.error}
          disabled={!props.manage}
          onPress={props.onLeave}
          style={[{ flex: 1 }, styles.leaveButton]}
        />
      </View>
    </View>
  );
}

/**
 * Facebook's round mark as the sketch's `fb(size)` draws it, the circle filling the box: Material's glyph keeps a
 * twelfth of its box empty each side, so it is drawn a fifth larger (24/20) over a box of the size (the polish, F-18).
 */
function FacebookMark(props: { size: number; color: string }): React.JSX.Element {
  // Scaled, not grown: the drawing may pass the box without the row's own layout moving, and nothing clips it.
  return (
    <View
      style={{ width: props.size, height: props.size, transform: [{ scale: 1.2 }] }}
      pointerEvents="none"
    >
      <Icon name="facebook" size={props.size} color={props.color} />
    </View>
  );
}

const styles = StyleSheet.create({
  connectHead: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  what: { flexDirection: 'row', gap: 12, paddingVertical: 8, paddingHorizontal: 20 },
  whatLead: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#e8f1ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  go: { paddingVertical: 6, paddingHorizontal: 16 },
  goButton: {
    height: 48,
    borderRadius: 24,
    backgroundColor: META_BLUE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  // The sketch's line just fits its two lines in Chrome; Android measures Hind Siliguri a few dp wider, so the words
  // may run into the right padding rather than wrap a word onto a third line (the polish, F-18).
  never: { paddingTop: 4, paddingLeft: 20, paddingRight: 14, paddingBottom: 8 },
  fold: {
    marginHorizontal: 16,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
  },
  tokenBox: {
    marginHorizontal: 16,
    marginBottom: 14,
    minHeight: 56,
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 8,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tokenLabel: {
    position: 'absolute',
    top: -9,
    left: 10,
    paddingHorizontal: 4,
    backgroundColor: color.surface,
  },
  manual: { paddingTop: 10 },
  cancelRow: { flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 8 },
  feed: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  feedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  feedUrl: { flex: 1, fontFamily: 'sans-serif' },
  stepsHead: { paddingTop: 10, paddingHorizontal: 20, paddingBottom: 6 },
  feedStep: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingVertical: 4 },
  feedStepN: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: color.onSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingHead: { paddingTop: 24, paddingHorizontal: 24, paddingBottom: 10 },
  stepRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 20,
  },
  stepDone: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepWait: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: color.outlineVariant,
  },
  pageCard: {
    marginBottom: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  partRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 9,
    paddingHorizontal: 20,
    minHeight: 56,
  },
  tick: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#dcf2dc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tag: {
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: '#ececec',
    justifyContent: 'center',
  },
  tagWarn: { backgroundColor: '#ffefcc' },
  leave: { flexDirection: 'row', gap: 10, paddingVertical: 10, paddingHorizontal: 16 },
  leaveButton: { borderColor: color.error },
  sheetText: { paddingHorizontal: 20 },
  sheetFoot: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 16 },
});
