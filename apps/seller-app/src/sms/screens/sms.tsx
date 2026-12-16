import { canBuy } from '../../config';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { credits, dayMonth } from '../../billing/rules';
import { SITE_URL } from '../../config';
import { failureOf, useHub, type RootParams } from '../../hub/hub-context';
import { clock, dayWord, isoDay } from '../../hub/rules';
import { DatesSheet } from '../../hub/ui/dates-sheet';
import { LoadFailed } from '../../hub/ui/failure';
import { Btn, Chip, Note, SkeletonRows, T } from '../../hub/ui/kit';
import { PhoneSheet } from '../../pay-methods/phone-sheet';
import { Heading, Page, SetRow, Tag } from '../../settings/kit';
import { color } from '../../ui/theme';
import type {
  SmsEventSetting,
  SmsLogRow,
  SmsReport,
  SmsSettings,
  SmsSettingsChange,
} from '../model';
import {
  bannersOf,
  capLine,
  groupsOf,
  logLine,
  may,
  nextBefore,
  phoneShown,
  rangeFits,
  reportDays,
  reportTotals,
  smsHost,
} from '../rules';
import { LOG_PAGE, SmsApi } from '../sms-api';
import { CapSheet, NameSheet, TemplateSheet } from '../sheets';
import { EventRow, SmsTabs, type SmsTab } from '../ui';
import { sw } from '../words';

type Nav = NavigationProp<RootParams>;

type Open =
  { kind: 'template'; setting: SmsEventSetting } | { kind: 'name' | 'cap' | 'phone' } | null;

/**
 * Settings › SMS (F-12…F-14, O-25; the web's settings/sms, SMS-02…SMS-19): the lead, the tabs, then the SMS to customers
 * and to you with their switches, the SMS name and the monthly limit, the always-on SMS and how a part is counted; the
 * log; and the report. sms:read sees it; only sms:manage changes it. An owner with no phone is asked for one (O-25).
 */
export function SmsScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'Sms'>>();
  const api = useMemo(() => new SmsApi(hub.client), [hub.client]);
  const [tab, setTab] = useState<SmsTab>(route.params?.tab ?? 'settings');
  const readOnly = !may(hub.viewer, 'sms:manage');
  const host = smsHost(hub.slug, SITE_URL);

  // The settings tab.
  const [settings, setSettings] = useState<SmsSettings | null>(null);
  const [settingsError, setSettingsError] = useState<unknown>(null);
  const [balance, setBalance] = useState<{ amount: string } | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const readSettings = useCallback(() => {
    setSettingsError(null);
    api
      .settings()
      .then(setSettings)
      .catch((error: unknown) => {
        setSettingsError(error);
      });
    if (may(hub.viewer, 'balance:read'))
      hub.billing
        .balance()
        .then(setBalance)
        .catch(() => undefined);
  }, [api, hub.billing, hub.viewer]);
  useEffect(() => {
    if (tab === 'settings') readSettings();
  }, [tab, readSettings]);
  const save = (change: SmsSettingsChange): Promise<void> =>
    api.save(change).then((saved) => {
      setSettings(saved);
      hub.toast(sw('saved'));
    });

  // The log tab: pages of 30, newest first.
  const [log, setLog] = useState<SmsLogRow[] | null>(null);
  const [logError, setLogError] = useState<unknown>(null);
  const [more, setMore] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const readLog = useCallback(
    (before: number | null) => {
      if (before === null) setLogError(null);
      else setLoadingMore(true);
      api
        .log(before)
        .then((page) => {
          setLog((was) => (before === null ? page.sms : [...(was ?? []), ...page.sms]));
          setMore(nextBefore(page.sms, LOG_PAGE));
        })
        .catch((error: unknown) => {
          if (before === null) setLogError(error);
          else hub.toast(failureOf(error).text);
        })
        .finally(() => {
          setLoadingMore(false);
        });
    },
    [api, hub],
  );
  useEffect(() => {
    if (tab === 'log' && log === null) readLog(null);
  }, [tab, log, readLog]);

  // The report tab: the last 30 days, or the days picked.
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [report, setReport] = useState<SmsReport | null>(null);
  const [reportError, setReportError] = useState<unknown>(null);
  const [picking, setPicking] = useState(false);
  const readReport = useCallback(() => {
    setReport(null);
    setReportError(null);
    api
      .report(range)
      .then(setReport)
      .catch((error: unknown) => {
        setReportError(error);
      });
  }, [api, range]);
  useEffect(() => {
    if (tab === 'report') readReport();
  }, [tab, readReport]);

  const body =
    tab === 'settings' ? (
      settings ? (
        <SettingsTab
          settings={settings}
          balance={balance}
          isOwner={hub.viewer.isOwner}
          readOnly={readOnly}
          canSeeRates={may(hub.viewer, 'balance:read')}
          onSwitch={(setting, on) => {
            void save({ events: { [setting.event]: on } }).catch((error: unknown) => {
              hub.toast(failureOf(error).text);
            });
          }}
          onOpen={(setting) => {
            setOpen({ kind: 'template', setting });
          }}
          onName={() => {
            setOpen({ kind: 'name' });
          }}
          onCap={() => {
            setOpen({ kind: 'cap' });
          }}
          onPhone={() => {
            setOpen({ kind: 'phone' });
          }}
          onTopUp={() => {
            // PL-11 (PLAY-RELEASE-PLAN §2): the Play build's action is Lytro's chat, not a top-up.
            if (!canBuy()) {
              navigation.navigate('Chat');
              return;
            }
            navigation.navigate('Tabs', {
              screen: 'money',
              params: { topUp: true, at: Date.now() },
            });
          }}
          onRates={() => {
            navigation.navigate('Tabs', { screen: 'money', params: { at: Date.now() } });
          }}
        />
      ) : settingsError ? (
        <LoadFailed
          title={sw('loadFailed')}
          failure={failureOf(settingsError)}
          onRetry={readSettings}
        />
      ) : (
        <SkeletonRows rows={5} />
      )
    ) : tab === 'log' ? (
      <LogTab
        rows={log}
        error={logError}
        more={more !== null}
        loadingMore={loadingMore}
        now={new Date()}
        onMore={() => {
          readLog(more);
        }}
        onRetry={() => {
          readLog(null);
        }}
        onOrder={(id) => {
          navigation.navigate('Order', { id });
        }}
      />
    ) : (
      <ReportTab
        report={report}
        error={reportError}
        picked={range !== null}
        onPeriod={() => {
          setRange(null);
        }}
        onPick={() => {
          setPicking(true);
        }}
        onRetry={readReport}
      />
    );

  const sheets = settings ? (
    <>
      <NameSheet
        open={open?.kind === 'name'}
        settings={settings}
        host={host}
        onClose={() => {
          setOpen(null);
        }}
        onSave={save}
      />
      <CapSheet
        open={open?.kind === 'cap'}
        settings={settings}
        cycleEnd={dayMonth(settings.cycleEnd)}
        onClose={() => {
          setOpen(null);
        }}
        onSave={save}
      />
      {open?.kind === 'template' ? (
        <TemplateSheet
          open
          setting={
            settings.events.find((each) => each.event === open.setting.event) ?? open.setting
          }
          settings={settings}
          host={host}
          readOnly={readOnly}
          onClose={() => {
            setOpen(null);
          }}
          onSave={save}
          onReset={() =>
            api.resetTemplate(open.setting.event).then((saved) => {
              setSettings(saved);
              hub.toast(sw('tplResetDone'));
            })
          }
        />
      ) : null}
      <PhoneSheet
        open={open?.kind === 'phone'}
        title={sw('phoneTitle')}
        lead={sw('phoneLead')}
        onClose={() => {
          setOpen(null);
        }}
        onAdded={() => {
          setOpen(null);
          readSettings();
          hub.reloadHome();
          void hub.reloadMe();
          hub.toast(sw('phoneAdded'));
        }}
      />
    </>
  ) : null;

  return (
    <SmsBody
      tab={tab}
      onTab={setTab}
      over={
        <>
          {sheets}
          <DatesSheet
            open={picking}
            from={range?.from ?? null}
            to={range?.to ?? null}
            now={new Date()}
            onClose={() => {
              setPicking(false);
            }}
            onApply={(picked) => {
              setPicking(false);
              if (picked.from && rangeFits(picked.from, picked.to ?? picked.from))
                setRange({ from: picked.from, to: picked.to ?? picked.from });
              else if (picked.from) hub.toast(sw('repMax'));
              else setRange(null);
            }}
          />
        </>
      }
    >
      {body}
    </SmsBody>
  );
}

/** F-12's page: the bar, the three tabs, the lead on Settings, and the tab's own body; sheets drawn over it. */
export function SmsBody(props: {
  tab: SmsTab;
  onTab: (tab: SmsTab) => void;
  children: React.ReactNode;
  over?: React.ReactNode;
}): React.JSX.Element {
  return (
    <Page title={sw('title')} over={props.over}>
      <SmsTabs tab={props.tab} onTab={props.onTab} />
      {props.tab === 'settings' ? (
        <T size={13} color={color.onSurfaceVariant} line={1.5} style={styles.lead}>
          {sw('lead')}
        </T>
      ) : null}
      {props.children}
    </Page>
  );
}

/** F-12 (and O-25 without a phone): the banners, the name and the limit, then each group of SMS. */
export function SettingsTab(props: {
  settings: SmsSettings;
  balance: { amount: string } | null;
  isOwner: boolean;
  readOnly: boolean;
  canSeeRates: boolean;
  onSwitch: (setting: SmsEventSetting, on: boolean) => void;
  onOpen: (setting: SmsEventSetting) => void;
  onName: () => void;
  onCap: () => void;
  onPhone: () => void;
  onTopUp: () => void;
  onRates: () => void;
}): React.JSX.Element {
  const { settings, readOnly } = props;
  const banners = bannersOf(settings, props.balance, readOnly);
  const groups = groupsOf(settings, props.isOwner, readOnly);
  const action = (label: string, onPress: () => void): React.JSX.Element => (
    <Btn label={label} tone="text" small onPress={onPress} style={styles.noteAction} />
  );
  const shortNote = banners.short ? (
    <Note
      kind="info"
      icon="warn"
      style={styles.note}
      {...(readOnly
        ? {}
        : {
            below: canBuy() ? (
              action(sw('topUp'), props.onTopUp)
            ) : (
              <Btn
                label="লিট্রো সাপোর্টে যোগাযোগ করুন"
                tone="text"
                small
                icon="chat"
                onPress={props.onTopUp}
                style={[styles.noteAction, styles.noteChat]}
              />
            ),
          })}
    >
      {banners.short}
    </Note>
  ) : null;
  const row = (setting: SmsEventSetting, asksPhone: boolean): React.JSX.Element => (
    <EventRow
      key={setting.event}
      setting={setting}
      readOnly={readOnly}
      onOpen={() => {
        props.onOpen(setting);
      }}
      onSwitch={(on) => {
        if (asksPhone) props.onPhone();
        else props.onSwitch(setting, on);
      }}
    />
  );
  return (
    <View>
      {readOnly ? (
        <Note kind="grey" style={styles.note}>
          {sw('smsRo')}
        </Note>
      ) : null}
      {banners.cap ? (
        <Note
          kind={banners.cap.tone === 'capped' ? 'err' : 'info'}
          icon="warn"
          style={styles.note}
          {...(readOnly ? {} : { below: action(sw('raiseCap'), props.onCap) })}
        >
          {banners.cap.text}
        </Note>
      ) : null}
      {banners.short && canBuy() ? shortNote : null}
      {banners.allOff ? (
        <Note kind="blue" style={styles.note}>
          {sw('smsOffNote')}
        </Note>
      ) : null}
      <SetRow
        icon="edit"
        title={sw('smsName')}
        sub={sw('smsNameD', { n: settings.smsName })}
        {...(readOnly ? { bare: true } : { onPress: props.onName })}
      />
      <SetRow
        icon="flash"
        title={sw('monthlyCap')}
        sub={capLine(settings)}
        {...(readOnly ? { bare: true } : { onPress: props.onCap })}
      />
      {/* PL-11 (PLAY-RELEASE-PLAN §2): the Play build's line sits over কাস্টমারকে, with Lytro's chat in the top-up's place. */}
      {banners.short && !canBuy() ? <View style={styles.playShort}>{shortNote}</View> : null}
      <Heading title={sw('toCustomer')} />
      <Hint>{sw('toCustomerD')}</Hint>
      {groups.shopper.map((setting) => row(setting, false))}
      <Heading title={sw('toYou')} />
      {groups.askPhone ? (
        // O-25: no phone on the account, so the owner's SMS are off until one is added.
        <View style={styles.askPhone}>
          <T size={13.5} color="#4a3200" line={1.5}>
            {groups.ownerHint}
          </T>
          <View style={{ marginTop: 8, flexDirection: 'row' }}>
            <Btn label={sw('addPhone')} icon="call" small onPress={props.onPhone} />
          </View>
        </View>
      ) : (
        <Hint>{groups.ownerHint}</Hint>
      )}
      {groups.owner.map((setting) => row(setting, groups.askPhone))}
      <Heading title={sw('always')} />
      <Hint>{sw('alwaysD')}</Hint>
      {settings.essentials.map((essential) => (
        <View key={essential.kind} style={styles.essential}>
          <View style={styles.essentialHead}>
            <View style={{ flex: 1 }}>
              <T size={15} weight={500} line={1.35}>
                {sw(`es.${essential.kind}`)}
              </T>
              <T size={13} color={color.onSurfaceVariant} line={1.4}>
                {sw(`esD.${essential.kind}`)}
              </T>
            </View>
            <Tag label={sw('locked')} bg={color.surfaceContainer} fg={color.onSurfaceVariant} />
          </View>
          <View style={styles.essentialWords}>
            <T size={13} line={1.5}>
              {essential.words}
            </T>
          </View>
        </View>
      ))}
      <Hint>{sw('esSignin')}</Hint>
      <Heading title={sw('howCounted')} />
      <Hint>{sw('howCountedD', { n: settings.unitSize, r: credits(settings.rate) })}</Hint>
      {props.canSeeRates ? (
        <Pressable accessibilityRole="link" onPress={props.onRates} style={styles.link}>
          <T size={14} weight={600} color={color.primary}>
            {sw('seeRates')}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A group's line under its heading (the web's hint). */
function Hint(props: { children: string }): React.JSX.Element {
  return (
    <T size={13} color={color.onSurfaceVariant} line={1.45} style={styles.hint}>
      {props.children}
    </T>
  );
}

/** The chip's colours by a log row's state. */
const TONES = {
  ok: ['#dcf2dc', '#14521a'],
  bad: ['#ffdad6', '#7a1a12'],
  warn: ['#ffefcc', '#5a3c00'],
} as const;

/** F-13: one SMS in the log: the phone and when, the words, its state and what it cost. */
export function LogRow(props: {
  row: SmsLogRow;
  now: Date;
  onOrder?: () => void;
}): React.JSX.Element {
  const line = logLine(props.row);
  const [bg, fg] = TONES[line.tone];
  const at = props.row.createdAt;
  const when = isoDay(new Date(at)) === isoDay(props.now) ? clock(at) : dayWord(at, props.now);
  const inner = (
    <View style={{ flex: 1, minWidth: 0 }}>
      <View style={styles.logHead}>
        <T size={14.5} weight={500} line={1.35}>
          {phoneShown(props.row.toPhone)}
        </T>
        <T size={12} color={color.onSurfaceVariant}>
          {when}
        </T>
      </View>
      <T size={13} color={color.onSurfaceVariant} line={1.4}>
        {line.text}
      </T>
      <View style={styles.logState}>
        <Tag label={line.state} bg={bg} fg={fg} />
        {line.after ? (
          <T size={12} color={color.onSurfaceVariant} style={{ flexShrink: 1 }}>
            {`· ${line.after}`}
          </T>
        ) : null}
      </View>
    </View>
  );
  return props.onOrder ? (
    <Pressable
      accessibilityRole="button"
      onPress={props.onOrder}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.logRow}
    >
      {inner}
    </Pressable>
  ) : (
    <View style={styles.logRow}>{inner}</View>
  );
}

/** The log tab (F-13; SMS-07, SMS-17): newest first, a page at a time, and what "গেছে" means. */
export function LogTab(props: {
  rows: SmsLogRow[] | null;
  error: unknown;
  more: boolean;
  loadingMore: boolean;
  now: Date;
  onMore: () => void;
  onRetry: () => void;
  onOrder: (id: string) => void;
}): React.JSX.Element {
  if (props.rows === null && props.error)
    return (
      <LoadFailed
        title={sw('logFailed')}
        failure={failureOf(props.error)}
        onRetry={props.onRetry}
      />
    );
  if (props.rows === null) return <SkeletonRows rows={5} />;
  if (props.rows.length === 0)
    return (
      <T size={14} color={color.onSurfaceVariant} line={1.5} style={styles.empty}>
        {sw('logEmpty')}
      </T>
    );
  return (
    <View>
      {props.rows.map((row) => (
        <LogRow
          key={row.id}
          row={row}
          now={props.now}
          {...(row.orderId
            ? {
                onOrder: () => {
                  if (row.orderId) props.onOrder(row.orderId);
                },
              }
            : {})}
        />
      ))}
      {props.more ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <Btn
            label={sw('loadMore')}
            tone="outline"
            busy={props.loadingMore}
            onPress={props.onMore}
          />
        </View>
      ) : null}
      <Hint>{sw('logSentMeans')}</Hint>
    </View>
  );
}

/** The report tab (SMS-14): the last 30 days or the days picked; by kind, all together, and each day's cost as bars. */
export function ReportTab(props: {
  report: SmsReport | null;
  error: unknown;
  picked: boolean;
  onPeriod: () => void;
  onPick: () => void;
  onRetry: () => void;
}): React.JSX.Element {
  const totals = props.report ? reportTotals(props.report.days) : null;
  const days = props.report ? reportDays(props.report) : [];
  const figures = (row: { sent: number; failed: number; blocked: number }): string =>
    `${sw('st.sent')} ${String(row.sent)} · ${sw('st.failed')} ${String(row.failed)} · ${sw('st.blocked')} ${String(row.blocked)}`;
  const kindRow = (
    key: string,
    name: string,
    row: { sent: number; failed: number; blocked: number; units: number; cost: number },
    bold = false,
  ): React.JSX.Element => (
    <View key={key} style={styles.kindRow}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15} weight={bold ? 700 : 500} line={1.35}>
          {name}
        </T>
        <T size={12.5} color={color.onSurfaceVariant}>
          {figures(row)}
        </T>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <T size={14} weight={700}>
          {credits(row.cost)}
        </T>
        <T size={12} color={color.onSurfaceVariant}>
          {`${sw('repParts')} ${String(row.units)}`}
        </T>
      </View>
    </View>
  );
  return (
    <View>
      <View style={styles.chips}>
        <Chip label={sw('repPeriod')} on={!props.picked} onPress={props.onPeriod} />
        <Chip label={sw('repPick')} on={props.picked} onPress={props.onPick} />
      </View>
      <Hint>{`${sw('repLead')} ${sw('repMax')}`}</Hint>
      {props.error ? (
        <LoadFailed
          title={sw('repFailed')}
          failure={failureOf(props.error)}
          onRetry={props.onRetry}
        />
      ) : !props.report || !totals ? (
        <SkeletonRows rows={4} />
      ) : totals.kinds.length === 0 ? (
        <T size={14} color={color.onSurfaceVariant} line={1.5} style={styles.empty}>
          {sw('repEmpty')}
        </T>
      ) : (
        <>
          {totals.kinds.map((row) => kindRow(row.kind, row.name, row))}
          {kindRow('all', sw('repTotal'), totals.all, true)}
          <Heading title={sw('repDays')} />
          <View style={styles.bars}>
            {days.map((day) => (
              <View
                key={day.day}
                style={[
                  styles.bar,
                  { height: `${String(Math.max(3, Math.round(day.share * 100)))}%` },
                ]}
              />
            ))}
          </View>
          <View style={styles.barEnds}>
            <T size={12} color={color.onSurfaceVariant}>
              {dayMonth(props.report.dateFrom)}
            </T>
            <T size={12} color={color.onSurfaceVariant}>
              {dayMonth(props.report.dateTo)}
            </T>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { paddingTop: 10, paddingHorizontal: 20, paddingBottom: 4 },
  note: { marginTop: 8, marginBottom: 4 },
  noteAction: { alignSelf: 'flex-start', marginLeft: -14, marginTop: 2, height: 32 },
  // PL-11: the chat line 6dp under the words, its icon 6dp from them (the sketch's).
  noteChat: { marginTop: 0, gap: 6 },
  // The note keeps its own 8dp above (the sketch's 8px spacer); 12dp under it before কাস্টমারকে, as nt's margin.
  playShort: { paddingBottom: 8 },
  hint: { paddingHorizontal: 16, paddingBottom: 4 },
  askPhone: {
    marginTop: 4,
    marginBottom: 4,
    marginHorizontal: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#fff8e6',
  },
  essential: { paddingVertical: 9, paddingHorizontal: 20 },
  essentialHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  essentialWords: {
    marginTop: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: color.surfaceLow,
  },
  link: { paddingHorizontal: 16, paddingVertical: 8, alignSelf: 'flex-start' },
  logRow: { flexDirection: 'row', paddingVertical: 9, paddingHorizontal: 16, minHeight: 56 },
  logHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  logState: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  empty: { paddingHorizontal: 20, paddingVertical: 24, textAlign: 'center' },
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  kindRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: color.outlineVariant,
  },
  bars: {
    height: 72,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  bar: {
    flex: 1,
    minHeight: 2,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    backgroundColor: '#7fc9bf',
  },
  barEnds: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
  },
});
