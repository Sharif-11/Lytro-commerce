import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '../../ui/text';
import { openLink } from '../../lib/custom-tab';
import { MenuPage } from '../../billing/ui';
import { dayMonth } from '../../billing/rules';
import { SearchPill } from '../../customers/ui';
import { failureOf, useHub, type Failure, type RootParams } from '../../hub/hub-context';
import { LoadFailed } from '../../hub/ui/failure';
import { AppBar, Btn, Note, SkeletonRows, T } from '../../hub/ui/kit';
import { Mark } from '../../ui/brand-bar';
import { color, font } from '../../ui/theme';
import { TabChips } from '../../payments/ui';
import type { ActivityEntry, NoticeView } from '../model';
import {
  ACTIVITY_CHIPS,
  activityFilter,
  actorOf,
  boardLine,
  categoryWord,
  countdownOf,
  detailOf,
  isFailure,
  noticeBlocks,
  otherLanguage,
  sentenceOf,
  severityWord,
  whenWords,
  type ActivityChip,
  type NoticeRun,
} from '../rules';
import { nw } from '../words';

type Nav = NavigationProp<RootParams>;

/** The sketch's `.st` tags over a notice: its severity (red) when important or urgent, then its category (blue). */
function NoticeTags(props: { notice: NoticeView; pinned?: boolean }): React.JSX.Element {
  const severity = severityWord(props.notice.severity);
  return (
    <View style={styles.tags}>
      {severity ? (
        <View style={[styles.tag, { backgroundColor: '#ffdad6' }]}>
          <T size={12} weight={600} color="#7a1a12" line={1.2}>
            {severity}
          </T>
        </View>
      ) : null}
      <View style={[styles.tag, { backgroundColor: '#dde8ff' }]}>
        <T size={12} weight={600} color="#0b3a7a" line={1.2}>
          {categoryWord(props.notice.category)}
        </T>
      </View>
      {props.pinned && props.notice.pinned ? (
        <T size={12} color={color.onSurfaceVariant}>
          {nw('pinned')}
        </T>
      ) : null}
    </View>
  );
}

/**
 * E-14: Lytro's notices (the web's NoticeBoardView; NTC-03, NTC-07, NTC-15): the unread count beside the lead, pinned
 * first then newest, kept 24 months; search by words. Each opens its notice (E-15).
 */
export function NoticesScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const [rows, setRows] = useState<NoticeView[]>([]);
  const [unread, setUnread] = useState(0);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [searching, setSearching] = useState(false);
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const wait = setTimeout(() => {
      setQ(typed.trim());
    }, 300);
    return () => {
      clearTimeout(wait);
    };
  }, [typed]);
  const load = useCallback(
    (offset: number) => {
      setLoading(true);
      hub.board
        .board({ category: null, q }, offset)
        .then((page) => {
          setRows((before) => (offset === 0 ? page.items : [...before, ...page.items]));
          setUnread(page.unread);
          setNext(page.next);
          setFailure(null);
        })
        .catch((error: unknown) => {
          setFailure(failureOf(error));
        })
        .finally(() => {
          setLoading(false);
        });
    },
    [hub.board, q],
  );
  useFocusEffect(
    useCallback(() => {
      load(0);
    }, [load]),
  );
  return (
    <NoticesBody
      rows={rows}
      unread={unread}
      loading={loading}
      failure={failure}
      isOwner={hub.viewer.isOwner}
      lapsed={hub.me?.tenant?.state === 'read_only' || hub.me?.tenant?.state === 'locked'}
      searching={searching}
      typed={typed}
      onTyped={setTyped}
      onSearch={() => {
        setSearching((was) => !was);
      }}
      onBack={() => {
        navigation.goBack();
      }}
      onOpen={(notice) => {
        navigation.navigate('Notice', { id: notice.id });
      }}
      onMore={() => {
        if (!loading && next !== null) load(next);
      }}
      onRetry={() => {
        load(0);
      }}
    />
  );
}

export function NoticesBody(props: {
  rows: readonly NoticeView[];
  unread: number;
  loading: boolean;
  failure: Failure | null;
  isOwner: boolean;
  lapsed: boolean;
  searching: boolean;
  typed: string;
  onTyped: (text: string) => void;
  onSearch: () => void;
  onBack: () => void;
  onOpen: (notice: NoticeView) => void;
  onMore: () => void;
  onRetry: () => void;
}): React.JSX.Element {
  const search = useRef<React.ComponentRef<typeof TextInput>>(null);
  const header = (
    <View>
      {props.searching ? (
        <SearchPill
          inputRef={search}
          value={props.typed}
          onChange={props.onTyped}
          placeholder={nw('search')}
          {...(props.typed !== ''
            ? {
                onClear: () => {
                  props.onTyped('');
                },
              }
            : {})}
        />
      ) : null}
      {props.lapsed ? (
        <Note kind="calm" icon="info" style={styles.note}>
          {nw('readOnly')}
        </Note>
      ) : null}
      <T size={13} color={color.onSurfaceVariant} line={1.45} style={styles.lead}>
        {nw('lead')}
        {props.unread > 0 ? (
          <>
            {' · '}
            <Text style={{ fontFamily: font.bold, color: color.onSurface }}>
              {nw('unread', { count: props.unread })}
            </Text>
          </>
        ) : null}
      </T>
    </View>
  );
  return (
    <View style={styles.screen}>
      <AppBar
        title={nw('title')}
        onBack={props.onBack}
        actions={[
          {
            icon: 'search',
            label: nw('search'),
            onPress: () => {
              props.onSearch();
              setTimeout(() => search.current?.focus(), 50);
            },
          },
        ]}
      />
      {props.failure && props.rows.length === 0 ? (
        <LoadFailed title={nw('didntLoad')} failure={props.failure} onRetry={props.onRetry} />
      ) : (
        <FlatList
          data={props.rows}
          keyExtractor={(row) => row.id}
          ListHeaderComponent={header}
          onEndReachedThreshold={0.4}
          onEndReached={props.onMore}
          ListEmptyComponent={
            props.loading ? (
              <SkeletonRows />
            ) : (
              <T size={14} color={color.onSurfaceVariant} style={styles.quiet}>
                {props.typed.trim() ? nw('none', { q: props.typed.trim() }) : nw('empty')}
              </T>
            )
          }
          ListFooterComponent={<View style={{ height: 24 }} />}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                props.onOpen(item);
              }}
              android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
              style={[styles.row, item.read ? null : styles.unread]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <NoticeTags notice={item} />
                <T size={15} weight={500} line={1.35}>
                  {item.title}
                </T>
                <T size={13} color={color.onSurfaceVariant} line={1.4}>
                  {boardLine(item, props.isOwner)}
                </T>
              </View>
              {item.read ? null : <View style={styles.dot} />}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

/** A run of a notice's words: bold, or a link (item 4: a web page in a tab over the app, another app's link there). */
function Run(props: { run: NoticeRun }): React.JSX.Element {
  const { run } = props;
  if (run.link) {
    const target = run.link;
    return (
      <Text
        style={{ color: color.primary, textDecorationLine: 'underline' }}
        onPress={() => {
          openLink(target);
        }}
      >
        {run.text}
      </Text>
    );
  }
  return run.bold ? <Text style={{ fontFamily: font.bold }}>{run.text}</Text> : <>{run.text}</>;
}

/**
 * E-15: one notice (the web's NoticePage; NTC-05, NTC-08, NTC-14, NTC-15): its tags, title and day, the countdown for
 * maintenance, the body, and, when it asks, the owner's "বুঝেছি" once for the shop. Opening it reads it.
 */
export function NoticeScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'Notice'>>();
  const [notice, setNotice] = useState<NoticeView | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const marked = useRef(false);
  const load = useCallback(() => {
    hub.board
      .notice(route.params.id)
      .then((found) => {
        setNotice(found);
        setFailure(null);
        if (!found.read && !marked.current) {
          marked.current = true;
          void hub.board.read(found.id).catch(() => undefined);
        }
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      });
  }, [hub.board, route.params.id]);
  useEffect(load, [load]);
  return (
    <NoticeBody
      notice={notice}
      failure={failure}
      isOwner={hub.viewer.isOwner}
      archived={hub.me?.tenant?.state === 'archived'}
      busy={busy}
      now={new Date()}
      onBack={() => {
        navigation.goBack();
      }}
      onRetry={load}
      onUnderstand={() => {
        if (!notice) return;
        setBusy(true);
        hub.board
          .acknowledge(notice.id)
          .then((done) => {
            setNotice({ ...notice, acknowledgedAt: done.acknowledgedAt });
            hub.toast(nw('ackToast'));
          })
          .catch((error: unknown) => {
            hub.toast(failureOf(error).text);
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    />
  );
}

export function NoticeBody(props: {
  notice: NoticeView | null;
  failure: Failure | null;
  isOwner: boolean;
  archived: boolean;
  busy: boolean;
  now: Date;
  onBack: () => void;
  onRetry: () => void;
  onUnderstand: () => void;
}): React.JSX.Element {
  const notice = props.notice;
  const asks = notice !== null && notice.requiresAck && !notice.acknowledgedAt;
  const canPress = asks && props.isOwner && !props.archived;
  const countdown = notice ? countdownOf(notice, props.now) : null;
  const ack = !notice?.requiresAck
    ? null
    : notice.acknowledgedAt
      ? nw(props.isOwner ? 'ackDone' : 'ackStaffDone', { d: dayMonth(notice.acknowledgedAt) })
      : nw(props.isOwner ? 'ackAsk' : 'ackStaff');
  return (
    <MenuPage
      title={nw('notice')}
      onBack={props.onBack}
      {...(canPress
        ? {
            foot: (
              <Btn
                icon="check"
                label={nw('understand')}
                busy={props.busy}
                onPress={props.onUnderstand}
                style={{ flex: 1 }}
              />
            ),
          }
        : {})}
    >
      {props.failure && !notice ? (
        <LoadFailed title={nw('didntLoad')} failure={props.failure} onRetry={props.onRetry} />
      ) : !notice ? (
        <SkeletonRows rows={3} />
      ) : (
        <>
          <View style={styles.page}>
            <NoticeTags notice={notice} pinned />
            <T size={20} weight={700} line={1.35} style={{ marginTop: 4 }}>
              {notice.title}
            </T>
            <T size={12.5} color={color.onSurfaceVariant} style={{ marginTop: 4 }}>
              {nw('published', { d: dayMonth(notice.publishedAt) })}
              {notice.editedAt ? ` · ${nw('updatedLong', { d: dayMonth(notice.editedAt) })}` : ''}
            </T>
            {otherLanguage(notice) ? (
              <Note kind="calm" icon="info" style={{ marginTop: 10, marginHorizontal: -4 }}>
                {nw(notice.language === 'en' ? 'onlyEn' : 'onlyBn')}
              </Note>
            ) : null}
            {countdown ? (
              <View style={styles.countdown}>
                {countdown.kind === 'now' ? (
                  <T size={14} line={1.5}>
                    {nw('maintNow', {
                      e: whenWords(countdown.ends, props.now).replace(/^\S+ /, ''),
                    })}
                  </T>
                ) : (
                  <>
                    <T size={14} weight={600}>
                      {nw('cdLead')}
                    </T>
                    <View style={styles.cdRow}>
                      {(
                        [
                          [countdown.days, nw('cdDays')],
                          [countdown.hours, nw('cdHours')],
                          [countdown.minutes, nw('cdMins')],
                        ] as const
                      ).map(([value, label]) => (
                        <View key={label} style={styles.cdBox}>
                          <T size={22} weight={700}>
                            {String(value)}
                          </T>
                          <T size={12} color={color.onSurfaceVariant}>
                            {label}
                          </T>
                        </View>
                      ))}
                    </View>
                  </>
                )}
              </View>
            ) : null}
            <View style={{ marginTop: 12, gap: 10 }}>
              {noticeBlocks(notice.body).map((block, index) =>
                block.kind === 'p' ? (
                  <T key={index} size={15} line={1.65}>
                    {block.lines.map((line, at) => (
                      <Text key={at}>
                        {at > 0 ? '\n' : ''}
                        {line.map((run, r) => (
                          <Run key={r} run={run} />
                        ))}
                      </Text>
                    ))}
                  </T>
                ) : (
                  <View key={index} style={{ gap: 4 }}>
                    {block.items.map((item, at) => (
                      <T key={at} size={15} line={1.65}>
                        {'•  '}
                        {item.map((run, r) => (
                          <Run key={r} run={run} />
                        ))}
                      </T>
                    ))}
                  </View>
                ),
              )}
            </View>
          </View>
          {ack ? (
            <Note kind="calm" icon="info" style={styles.ack}>
              {ack}
            </Note>
          ) : null}
        </>
      )}
    </MenuPage>
  );
}

/**
 * E-16: the activity log (the web's ActivityView; AUD-04, AUD-06, AUD-08): the chips, asked of the server; one sentence
 * an entry with who did it and when, a failure marked; আগেরগুলো দেখুন; and how long the plan keeps it.
 */
export function ActivityScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const [chip, setChip] = useState<ActivityChip>('all');
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [retention, setRetention] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<Failure | null>(null);
  const load = useCallback(
    (from: string | null) => {
      setLoading(true);
      hub.board
        .activity(activityFilter(chip), from)
        .then((page) => {
          setEntries((before) => (from === null ? page.entries : [...before, ...page.entries]));
          setCursor(page.nextCursor);
          setRetention(page.retentionDays);
          setFailure(null);
        })
        .catch((error: unknown) => {
          setFailure(failureOf(error));
        })
        .finally(() => {
          setLoading(false);
        });
    },
    [hub.board, chip],
  );
  useEffect(() => {
    load(null);
  }, [load]);
  return (
    <ActivityBody
      chip={chip}
      entries={entries}
      loading={loading}
      failure={failure}
      more={cursor !== null}
      retention={retention}
      planName={hub.me?.tenant?.planName ?? null}
      now={new Date()}
      onChip={(next) => {
        setEntries([]);
        setChip(next);
      }}
      onBack={() => {
        navigation.goBack();
      }}
      onMore={() => {
        if (!loading && cursor !== null) load(cursor);
      }}
      onRetry={() => {
        load(null);
      }}
    />
  );
}

export function ActivityBody(props: {
  chip: ActivityChip;
  entries: readonly ActivityEntry[];
  loading: boolean;
  failure: Failure | null;
  more: boolean;
  retention: number | null;
  planName: string | null;
  now: Date;
  onChip: (chip: ActivityChip) => void;
  onBack: () => void;
  onMore: () => void;
  onRetry: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.screen}>
      <AppBar title={nw('activity')} onBack={props.onBack} />
      <TabChips
        tabs={ACTIVITY_CHIPS.map((each) => ({ key: each.chip, label: nw(each.label) }))}
        on={props.chip}
        onPick={props.onChip}
      />
      {props.failure && props.entries.length === 0 ? (
        <LoadFailed
          title={nw('activityDidntLoad')}
          failure={props.failure}
          onRetry={props.onRetry}
        />
      ) : (
        <FlatList
          data={props.entries}
          keyExtractor={(entry) => entry.id}
          ListEmptyComponent={
            props.loading ? (
              <SkeletonRows />
            ) : (
              <View style={{ alignItems: 'center', gap: 12 }}>
                <T size={14} color={color.onSurfaceVariant} style={styles.quiet}>
                  {props.chip === 'all'
                    ? nw('actEmpty')
                    : props.chip === 'failed'
                      ? nw('actFailedEmpty')
                      : nw('actFilterEmpty')}
                </T>
                {props.chip === 'all' ? null : (
                  <Btn
                    small
                    tone="outline"
                    label={nw('actShowAll')}
                    onPress={() => {
                      props.onChip('all');
                    }}
                  />
                )}
              </View>
            )
          }
          ListFooterComponent={
            <View style={{ paddingBottom: 24 }}>
              {props.more ? (
                <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
                  <Btn
                    tone="outline"
                    label={nw('showEarlier')}
                    busy={props.loading}
                    onPress={props.onMore}
                  />
                </View>
              ) : null}
              {props.retention && props.entries.length > 0 ? (
                <T size={13} color={color.onSurfaceVariant} style={styles.retention}>
                  {nw('retention', { plan: props.planName ?? '', days: props.retention })}
                </T>
              ) : null}
            </View>
          }
          renderItem={({ item }) => {
            const lytro = item.actorName === null && item.actorType !== 'api_key';
            const failed = isFailure(item);
            const detail = detailOf(item);
            return (
              <View style={styles.entry}>
                <View
                  style={[
                    styles.face,
                    { backgroundColor: failed ? '#ffdad6' : lytro ? '#0e6b66' : '#d3f2ee' },
                  ]}
                >
                  {failed ? (
                    <T size={14} weight={700} color="#7a1a12">
                      !
                    </T>
                  ) : lytro ? (
                    <Mark size={18} />
                  ) : (
                    <T size={14} weight={700} color="#043b36">
                      {actorOf(item).slice(0, 1)}
                    </T>
                  )}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={14.5} line={1.4}>
                    {detail ? `${sentenceOf(item)} · ${detail}` : sentenceOf(item)}
                  </T>
                  <T size={13} color={color.onSurfaceVariant} line={1.4}>
                    {whenWords(item.createdAt, props.now)}
                  </T>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  note: { marginHorizontal: 16, marginBottom: 10 },
  lead: { paddingHorizontal: 20, paddingBottom: 8 },
  quiet: { paddingHorizontal: 20, paddingTop: 24, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  unread: { backgroundColor: '#eef8f6' },
  tags: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  tag: { height: 24, paddingHorizontal: 9, borderRadius: 12, justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.primary, marginTop: 8 },
  page: { paddingHorizontal: 20 },
  countdown: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  cdRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  cdBox: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: color.surfaceLowest,
  },
  ack: { marginHorizontal: 16, marginTop: 12 },
  face: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 9,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  retention: { paddingTop: 12, paddingHorizontal: 20 },
});
