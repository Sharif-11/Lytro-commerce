import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { FootBar } from '../../catalogue/ui';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../../hub/hub-context';
import { allows, taka } from '../../hub/rules';
import { Dialog, DialogText } from '../../hub/ui/dialog';
import { LoadFailed } from '../../hub/ui/failure';
import { AppBar, Btn, Icon, SkeletonRows, StatusChip, T } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import { dropDraft, readDraft } from '../draft';
import type { StockCheck, StockCheckSummary } from '../model';
import {
  amount,
  changeText,
  checkLine,
  checkLineName,
  checkTitle,
  draftLine,
  scopeTitle,
  whenText,
  type CountDraft,
} from '../rules';
import { sw } from '../words';

type Nav = NavigationProp<RootParams>;

/**
 * G-39, the counts (the web's stock/checks): the running one (kept on the phone until saved) first, then the past ones
 * newest first -- each its note or number, when, who counted, how many lines and how many changed. A past one opens
 * with its lines; the running one carries on. নতুন গোনা শুরু starts one, dropping the running one first (asked).
 */
export function StockCountsScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const manage = allows(hub.viewer, 'inventory:manage');
  const [checks, setChecks] = useState<StockCheckSummary[]>([]);
  const [pages, setPages] = useState({ page: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<Failure | null>(null);
  const [draft, setDraft] = useState<CountDraft | null>(null);
  const [dropping, setDropping] = useState(false);

  const load = useCallback(
    (at: number) => {
      setLoading(true);
      hub.stock
        .checks(at)
        .then((read) => {
          setChecks((before) => (at === 1 ? read.checks : [...before, ...read.checks]));
          setPages({ page: read.page, pages: read.pages });
          setFailed(null);
        })
        .catch((error: unknown) => {
          setFailed(failureOf(error));
        })
        .finally(() => {
          setLoading(false);
        });
    },
    [hub.stock],
  );

  useFocusEffect(
    useCallback(() => {
      load(1);
      void readDraft(hub.slug).then(setDraft);
    }, [load, hub.slug]),
  );

  const count = (): void => {
    navigation.navigate('StockCount', { at: Date.now() });
  };

  return (
    <CountsBody
      checks={checks}
      draft={draft}
      now={new Date()}
      loading={loading}
      failed={failed}
      more={pages.page < pages.pages}
      manage={manage}
      onBack={() => {
        navigation.goBack();
      }}
      onRetry={() => {
        load(1);
      }}
      onMore={() => {
        if (!loading) load(pages.page + 1);
      }}
      onOpen={(check) => {
        navigation.navigate('StockCheck', { id: check.id });
      }}
      onCount={count}
      onNew={() => {
        if (draft) setDropping(true);
        else count();
      }}
      dialog={
        <Dialog
          open={dropping}
          onClose={() => {
            setDropping(false);
          }}
          title={sw('discardTitle')}
          buttons={
            <>
              <Btn
                tone="danger"
                label={sw('discard')}
                onPress={() => {
                  setDropping(false);
                  void dropDraft(hub.slug).then(() => {
                    setDraft(null);
                    count();
                  });
                }}
                style={{ alignSelf: 'stretch' }}
              />
              <Btn
                tone="text"
                label={sw('keep')}
                onPress={() => {
                  setDropping(false);
                }}
                style={{ alignSelf: 'stretch' }}
              />
            </>
          }
        >
          <DialogText>{sw('discardBody')}</DialogText>
        </Dialog>
      }
    />
  );
}

/** G-39 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function CountsBody(props: {
  checks: readonly StockCheckSummary[];
  draft: CountDraft | null;
  now: Date;
  loading: boolean;
  failed: Failure | null;
  more: boolean;
  manage: boolean;
  onBack: () => void;
  onRetry: () => void;
  onMore: () => void;
  onOpen: (check: StockCheckSummary) => void;
  /** The running count, carried on. */
  onCount: () => void;
  /** নতুন গোনা শুরু. */
  onNew: () => void;
  dialog?: React.ReactNode;
}): React.JSX.Element {
  const draft = props.draft;
  return (
    <View style={styles.screen}>
      <AppBar title={sw('countsTitle')} onBack={props.onBack} />
      <FlatList
        data={props.checks}
        keyExtractor={(check) => check.id}
        contentContainerStyle={{ paddingBottom: 110 }}
        ListHeaderComponent={
          <View>
            {props.failed ? (
              <LoadFailed
                title={sw('countFailed')}
                failure={props.failed}
                onRetry={props.onRetry}
              />
            ) : null}
            {draft ? (
              <CountRowView
                title={scopeTitle(draft.scope)}
                sub={draftLine(draft, props.now)}
                chip={<StatusChip tone="p" label={sw('running')} />}
                onPress={props.onCount}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          props.loading ? (
            <SkeletonRows rows={3} />
          ) : props.failed || draft ? undefined : (
            <T size={14.5} color={color.onSurfaceVariant} style={styles.empty}>
              {sw('checksNone')}
            </T>
          )
        }
        ListFooterComponent={
          props.more && props.checks.length > 0 ? (
            <View style={{ padding: 16 }}>
              <Btn
                tone="outline"
                label={sw('showMore')}
                busy={props.loading}
                onPress={props.onMore}
              />
            </View>
          ) : undefined
        }
        renderItem={({ item }) => (
          <CountRowView
            title={checkTitle(item)}
            sub={checkLine(item, props.now)}
            chip={<StatusChip tone="d" label={sw('ended')} />}
            onPress={() => {
              props.onOpen(item);
            }}
          />
        )}
      />
      {props.manage ? (
        <FootBar>
          <Btn label={sw('newCount')} onPress={props.onNew} style={{ flex: 1 }} />
        </FootBar>
      ) : null}
      {props.dialog}
    </View>
  );
}

/** G-39's row (the sketch's `r()`): the box lead, the title, its line, and the chip. */
function CountRowView(props: {
  title: string;
  sub: string;
  chip: React.ReactNode;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.row}
    >
      <View style={styles.lead}>
        <Icon name="box" size={20} color="#043b36" />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={14.5} weight={500} line={1.35} lines={1}>
          {props.title}
        </T>
        <T size={13} color={color.onSurfaceVariant} line={1.4} lines={2}>
          {props.sub}
        </T>
      </View>
      {props.chip}
    </Pressable>
  );
}

/**
 * One past count (the web's stock/checks/$checkId): when, who and its note; the changed lines first, each what the
 * records said, what was counted and the difference; the lines that matched folded under "+N আরও লাইন, সব মিলেছে"; and
 * for someone who may see costs, what was lost and found.
 */
export function StockCheckScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'StockCheck'>>();
  const read = useLoad(() => hub.stock.check(route.params.id), [route.params.id]);
  const [all, setAll] = useState(false);
  const check: StockCheck | null = read.data;
  const changed = check ? check.lines.filter((line) => amount(line.difference) !== 0) : [];
  const matched = check ? check.lines.filter((line) => amount(line.difference) === 0) : [];
  const now = new Date();
  return (
    <View style={styles.screen}>
      <AppBar
        title={check ? sw('countNo', { n: check.number }) : sw('countsTitle')}
        sub={
          check
            ? [
                whenText(check.createdAt, now),
                check.actor?.name ? sw('checkBy', { name: check.actor.name }) : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : undefined
        }
        onBack={() => {
          navigation.goBack();
        }}
      />
      {read.error && !check ? (
        <LoadFailed
          title={sw('countFailed')}
          failure={failureOf(read.error)}
          onRetry={read.reload}
        />
      ) : !check ? (
        <SkeletonRows rows={4} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          {check.note ? (
            <T size={14} style={styles.note}>
              {check.note}
            </T>
          ) : null}
          <T size={13} color={color.onSurfaceVariant} style={styles.totals}>
            {[
              sw('linesN', { n: check.totals.lines }),
              sw('changedN', { n: check.totals.changed }),
              check.totals.valueLost && Number(check.totals.valueLost) > 0
                ? sw('lostAmount', { amount: taka(check.totals.valueLost) })
                : null,
              check.totals.valueGained && Number(check.totals.valueGained) > 0
                ? sw('gainedAmount', { amount: taka(check.totals.valueGained) })
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </T>
          {[...changed, ...(all ? matched : [])].map((line, index) => {
            const change = amount(line.difference);
            return (
              <View
                key={`${line.variantId}/${line.batch?.id ?? ''}/${String(index)}`}
                style={styles.lineRow}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15} weight={500} line={1.35}>
                    {checkLineName(check, line)}
                  </T>
                  <T size={13} color={color.onSurfaceVariant}>
                    {`${sw('inSystem', { n: amount(line.expected) })} · ${sw('countedN', { n: amount(line.counted) })}`}
                  </T>
                </View>
                {change === 0 ? (
                  <Icon name="check" size={20} color="#14521a" />
                ) : (
                  <T size={14} weight={700} color={change < 0 ? color.error : '#14521a'}>
                    {changeText(change)}
                  </T>
                )}
              </View>
            );
          })}
          {!all && matched.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setAll(true);
              }}
              style={styles.more}
            >
              <T size={14} weight={600} color={color.primary}>
                {sw('moreMatched', { n: matched.length })}
              </T>
            </Pressable>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  lead: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#d3f2ee',
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { textAlign: 'center', paddingTop: 44, paddingHorizontal: 32 },
  note: { paddingHorizontal: 20, paddingBottom: 4 },
  totals: { paddingHorizontal: 20, paddingBottom: 8 },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
    paddingHorizontal: 20,
    minHeight: 56,
  },
  more: { paddingVertical: 12, paddingHorizontal: 20 },
});
