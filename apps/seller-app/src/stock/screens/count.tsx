import { StackActions, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { FootBar } from '../../catalogue/ui';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../../hub/hub-context';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { CheckBox, Dialog, DialogText } from '../../hub/ui/dialog';
import { AppBar, Btn, Chip, Icon, MenuRow, Sheet, SkeletonRows, T, Thumb } from '../../hub/ui/kit';
import { color, font } from '../../ui/theme';
import { dropDraft, readDraft, writeDraft } from '../draft';
import type { StockBatch, StockProduct } from '../model';
import {
  changeOf,
  changeText,
  countedBody,
  countLinesOf,
  countReady,
  mustName,
  takesStock,
  type CountDraft,
  type CountLine,
  type CountScope,
} from '../rules';
import { sw } from '../words';

type Nav = NavigationProp<RootParams>;

/** What a count holds: what it covers, the products in it, each batch-kept product's batches. */
interface Counting {
  scope: CountScope;
  products: StockProduct[];
  batches: Record<string, StockBatch[]>;
}

/** A typed count: a whole number, or one with decimals in a measured unit; null when blank. */
function typedCount(text: string): number | null {
  const value = text.trim();
  if (value === '') return null;
  return /^\d+(\.\d+)?$/.test(value) ? Number(value) : Number.NaN;
}

/**
 * D-23, count stock (INV-07, INV-12, INV-14; the web's stock/checks/new): what to count picked first (a few products,
 * one category, or the whole shop), then each line beside what the records say with the difference; a batch-kept
 * product batch by batch; a serial line counted short names the IMEIs not found; a note. The count runs on the phone
 * until it is saved (G-39's চলছে), and saved, each difference goes in the history as "আবার গুনেছি".
 */
export function StockCountScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const [counting, setCounting] = useState<Counting | null>(null);
  const [counted, setCounted] = useState<Record<string, number>>({});
  const [named, setNamed] = useState<Record<string, string[]>>({});
  const [note, setNote] = useState('');
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString());
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState<Failure | null>(null);
  const [picking, setPicking] = useState(false);
  const [menu, setMenu] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [naming, setNaming] = useState<CountLine | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Failure | null>(null);
  const [round, setRound] = useState(0);

  /** The products a scope covers, read fresh, with the batches of those kept in batches. */
  const open = async (scope: CountScope, given?: StockProduct[]): Promise<Counting> => {
    const every =
      given ??
      (await hub.stock.every(scope.kind === 'category' ? scope.id : null)).filter((product) =>
        scope.kind === 'products' ? scope.ids.includes(product.productId) : true,
      );
    const products = every.filter(
      (product) =>
        takesStock(product) && (scope.kind === 'products' || product.stockTracking === 'tracked'),
    );
    const kept = products.filter((product) => product.batchTracked);
    const batches = await Promise.all(
      kept.map((product) => hub.stock.batches(product.productId).then((read) => read.batches)),
    );
    return {
      scope,
      products,
      batches: Object.fromEntries(
        kept.map((product, index) => [product.productId, batches[index] ?? []]),
      ),
    };
  };

  // The running count carries on where it was left; with none, what to count is picked first.
  useEffect(() => {
    let live = true;
    setLoading(true);
    readDraft(hub.slug)
      .then(async (draft) => {
        if (!draft) {
          if (live) setPicking(true);
          return;
        }
        const found = await open(draft.scope);
        if (!live) return;
        setCounting(found);
        setCounted(draft.counted);
        setNamed(draft.named);
        setNote(draft.note);
        setStartedAt(draft.startedAt);
      })
      .catch((error: unknown) => {
        if (live) setLoadFailed(failureOf(error));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [hub.slug, round]);

  const lines = useMemo(
    () =>
      counting
        ? counting.products.flatMap((product) =>
            countLinesOf(product, counting.batches[product.productId]),
          )
        : [],
    [counting],
  );

  // Kept on the phone as it goes, so leaving and coming back carries on (G-39's running count).
  const first = useRef(true);
  useEffect(() => {
    if (!counting) return undefined;
    if (first.current) {
      first.current = false;
      return undefined;
    }
    const wait = setTimeout(() => {
      const draft: CountDraft = {
        scope: counting.scope,
        counted,
        named,
        note,
        startedAt,
        lines: lines.length,
      };
      void writeDraft(hub.slug, draft);
    }, 400);
    return () => {
      clearTimeout(wait);
    };
  }, [counting, counted, named, note, startedAt, lines.length, hub.slug]);

  const pick = (scope: CountScope, given?: StockProduct[]): void => {
    setPicking(false);
    setLoading(true);
    const before = counting;
    const merged: CountScope =
      before?.scope.kind === 'products' && scope.kind === 'products'
        ? { kind: 'products', ids: [...new Set([...before.scope.ids, ...scope.ids])] }
        : scope;
    const keep = before?.scope.kind === 'products' && scope.kind === 'products';
    open(
      merged,
      keep && given
        ? [
            ...before.products,
            ...given.filter(
              (product) => !before.products.some((each) => each.productId === product.productId),
            ),
          ]
        : given,
    )
      .then((found) => {
        setCounting(found);
        if (!keep) {
          setCounted({});
          setNamed({});
          setStartedAt(new Date().toISOString());
        }
        first.current = false;
      })
      .catch((error: unknown) => {
        setLoadFailed(failureOf(error));
      })
      .finally(() => {
        setLoading(false);
      });
  };

  const save = (): void => {
    if (!countReady(lines, counted, named) || busy) return;
    setBusy(true);
    setFailed(null);
    hub.stock
      .record({
        lines: countedBody(lines, counted, named),
        ...(note.trim() !== '' ? { note: note.trim().slice(0, 200) } : {}),
      })
      .then(async (check) => {
        await dropDraft(hub.slug);
        hub.toast(sw('countSaved'));
        navigation.dispatch(StackActions.replace('StockCheck', { id: check.id }));
      })
      .catch((error: unknown) => {
        setFailed(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <View style={styles.screen}>
      <CountBody
        lines={lines}
        counted={counted}
        named={named}
        note={note}
        loading={loading}
        loadFailed={loadFailed}
        picked={counting !== null}
        failed={failed}
        busy={busy}
        onBack={() => {
          navigation.goBack();
        }}
        onMenu={() => {
          setMenu(true);
        }}
        onPick={() => {
          setPicking(true);
        }}
        onRetry={() => {
          setLoadFailed(null);
          setRound((n) => n + 1);
        }}
        onCount={(key, value) => {
          setCounted((before) =>
            value === null
              ? Object.fromEntries(Object.entries(before).filter(([each]) => each !== key))
              : { ...before, [key]: value },
          );
        }}
        onName={setNaming}
        onNote={setNote}
        onSave={save}
      />
      <CountPickSheet
        open={picking}
        onClose={() => {
          setPicking(false);
          if (!counting) navigation.goBack();
        }}
        onPick={pick}
      />
      <Sheet
        open={menu}
        onClose={() => {
          setMenu(false);
        }}
      >
        <MenuRow
          icon="add"
          label={sw('pickToCount')}
          onPress={() => {
            setMenu(false);
            setPicking(true);
          }}
        />
        <MenuRow
          icon="delete"
          label={sw('discardCount')}
          red
          onPress={() => {
            setMenu(false);
            setDropping(true);
          }}
        />
      </Sheet>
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
                  navigation.goBack();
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
      <MissingSheet
        line={naming}
        counted={naming ? (counted[naming.key] ?? null) : null}
        named={naming ? (named[naming.key] ?? []) : []}
        onClose={() => {
          setNaming(null);
        }}
        onDone={(serials) => {
          if (naming) setNamed((before) => ({ ...before, [naming.key]: serials }));
          setNaming(null);
        }}
      />
    </View>
  );
}

/** D-23 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function CountBody(props: {
  lines: readonly CountLine[];
  counted: Readonly<Record<string, number>>;
  named: Readonly<Record<string, readonly string[]>>;
  note: string;
  loading: boolean;
  loadFailed: Failure | null;
  picked: boolean;
  failed: Failure | null;
  busy: boolean;
  onBack: () => void;
  onMenu: () => void;
  onPick: () => void;
  onRetry: () => void;
  onCount: (key: string, value: number | null) => void;
  onName: (line: CountLine) => void;
  onNote: (text: string) => void;
  onSave: () => void;
}): React.JSX.Element {
  const ready = countReady(props.lines, props.counted, props.named);
  return (
    <View style={styles.screen}>
      <AppBar
        title={sw('countTitle')}
        onBack={props.onBack}
        actions={
          props.picked ? [{ icon: 'more', label: sw('discardCount'), onPress: props.onMenu }] : []
        }
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 110 }}
      >
        <T size={13} color={color.onSurfaceVariant} style={styles.lead}>
          {sw('countLead')}
        </T>
        {props.loadFailed ? (
          <LoadFailed title={sw('loadFailed')} failure={props.loadFailed} onRetry={props.onRetry} />
        ) : props.loading ? (
          <SkeletonRows rows={3} />
        ) : !props.picked ? (
          <View style={{ paddingHorizontal: 16 }}>
            <Btn tone="outline" icon="search" label={sw('pickToCount')} onPress={props.onPick} />
          </View>
        ) : (
          props.lines.map((line, index) => {
            const group = line.group !== null && props.lines[index - 1]?.group !== line.group;
            return (
              <View key={line.key}>
                {group ? (
                  <T size={14} weight={700} style={styles.group}>
                    {line.group ?? ''}
                  </T>
                ) : null}
                <CountRow
                  line={line}
                  counted={props.counted[line.key] ?? null}
                  named={props.named[line.key] ?? []}
                  onCount={(value) => {
                    props.onCount(line.key, value);
                  }}
                  onName={() => {
                    props.onName(line);
                  }}
                />
              </View>
            );
          })
        )}
        {props.picked ? (
          <>
            <Field
              label={sw('note')}
              value={props.note}
              onChange={props.onNote}
              placeholder={sw('countNote')}
              labelBg={color.surface}
              max={200}
              style={{ marginTop: 8 }}
            />
            <T size={12.5} color={color.onSurfaceVariant} style={styles.hint}>
              {sw('countHint')}
            </T>
          </>
        ) : null}
        <ErrorNote failure={props.failed} />
      </ScrollView>
      <FootBar>
        <Btn
          label={sw('saveCount')}
          busy={props.busy}
          disabled={!ready}
          onPress={props.onSave}
          style={{ flex: 1 }}
        />
      </FootBar>
    </View>
  );
}

/** One counted line (the sketch's `r()`): its name, what the records say, the count and the difference. */
function CountRow(props: {
  line: CountLine;
  counted: number | null;
  named: readonly string[];
  onCount: (value: number | null) => void;
  onName: () => void;
}): React.JSX.Element {
  const { line } = props;
  const [typed, setTyped] = useState(props.counted === null ? '' : String(props.counted));
  useEffect(() => {
    if (typedCount(typed) !== props.counted)
      setTyped(props.counted === null ? '' : String(props.counted));
  }, [props.counted]);
  const change = changeOf(line, props.counted);
  const need = mustName(line, props.counted);
  const step = (by: number): void => {
    const next = Math.max(0, (props.counted ?? line.expected) + by);
    props.onCount(next);
  };
  return (
    <View>
      <View style={styles.countRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={15} weight={500} line={1.35}>
            {line.name}
          </T>
          <T size={13} color={color.onSurfaceVariant} line={1.4}>
            {sw('expected', { n: line.expected })}
          </T>
        </View>
        <View style={styles.stepper}>
          <Pressable
            accessibilityLabel="−"
            hitSlop={8}
            onPress={() => {
              step(-1);
            }}
            style={styles.stepperSide}
          >
            <Icon name="minus" size={20} color={color.onSurfaceVariant} />
          </Pressable>
          <TextInput
            value={typed}
            onChangeText={(text) => {
              setTyped(text);
              const value = typedCount(text);
              if (value === null) props.onCount(null);
              else if (!Number.isNaN(value)) props.onCount(value);
            }}
            placeholder="—"
            placeholderTextColor={color.onSurfaceVariant}
            keyboardType="decimal-pad"
            selectTextOnFocus
            style={styles.stepperInput}
          />
          <Pressable
            accessibilityLabel="+"
            hitSlop={8}
            onPress={() => {
              step(1);
            }}
            style={styles.stepperSide}
          >
            <Icon name="add" size={20} color={color.primary} />
          </Pressable>
        </View>
        <View style={styles.change}>
          {change === null ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={sw('matched')}
              hitSlop={8}
              onPress={() => {
                props.onCount(line.expected);
              }}
            >
              <Icon name="check" size={20} color={color.outlineVariant} />
            </Pressable>
          ) : change === 0 ? (
            // The sketch's tick sits on the line's baseline, a little over the row's middle.
            <View style={{ transform: [{ translateY: -3 }] }}>
              <Icon name="check" size={20} color="#14521a" />
            </View>
          ) : (
            <T size={14} weight={700} color={change < 0 ? color.error : '#14521a'}>
              {changeText(change)}
            </T>
          )}
        </View>
      </View>
      {need > 0 ? (
        <View style={styles.missing}>
          {props.named.length > 0 ? (
            <T size={13} color={color.onSurfaceVariant}>
              {sw('missingNamed', { serials: props.named.join(', ') })}
            </T>
          ) : null}
          <Pressable accessibilityRole="button" hitSlop={6} onPress={props.onName}>
            <T
              size={13}
              weight={600}
              color={color.error}
              style={{ textDecorationLine: 'underline' }}
            >
              {sw('nameMissing')}
            </T>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/**
 * What to count (the web's CheckPickSheet, the sketch's "কয়েকটি প্রোডাক্ট, বা সব"): products ticked from a search, one
 * category whole, or the whole shop. Batch-kept products are counted batch by batch.
 */
function CountPickSheet(props: {
  open: boolean;
  onClose: () => void;
  onPick: (scope: CountScope, products?: StockProduct[]) => void;
}): React.JSX.Element {
  const hub = useHub();
  const [mode, setMode] = useState<'products' | 'category' | 'all'>('products');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [ticked, setTicked] = useState<StockProduct[]>([]);
  const [category, setCategory] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (!props.open) return;
    setTicked([]);
    setCategory(null);
    setTyped('');
  }, [props.open]);
  useEffect(() => {
    const wait = setTimeout(() => {
      setSearch(typed);
    }, 300);
    return () => {
      clearTimeout(wait);
    };
  }, [typed]);
  const found = useLoad(
    () =>
      props.open && mode === 'products'
        ? hub.stock
            .page({ search, stock: null, page: 1 })
            .then((page) => page.products.filter(takesStock))
        : Promise.resolve([]),
    [props.open, mode, search],
  );
  const categories = useLoad(
    () => (props.open && mode === 'category' ? hub.catalogue.categories() : Promise.resolve([])),
    [props.open, mode],
  );
  const go = (): void => {
    if (mode === 'all') props.onPick({ kind: 'all' });
    else if (mode === 'category' && category)
      props.onPick({ kind: 'category', id: category.id, name: category.name });
    else if (mode === 'products' && ticked.length > 0)
      props.onPick({ kind: 'products', ids: ticked.map((product) => product.productId) }, ticked);
  };
  const ready = mode === 'all' || (mode === 'category' ? category !== null : ticked.length > 0);
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={sw('pickCountTitle')}
      sub={sw('pickHint')}
    >
      <View style={styles.modes}>
        {(
          [
            ['products', 'pickProducts'],
            ['category', 'pickCategory'],
            ['all', 'pickAll'],
          ] as const
        ).map(([key, word]) => (
          <Chip
            key={key}
            label={sw(word)}
            height={36}
            on={mode === key}
            onPress={() => {
              setMode(key);
            }}
          />
        ))}
      </View>
      {mode === 'products' ? (
        <View style={styles.searchBox}>
          <Icon name="search" size={20} color={color.onSurfaceVariant} />
          <TextInput
            value={typed}
            onChangeText={setTyped}
            placeholder={sw('searchPh')}
            placeholderTextColor={color.onSurfaceVariant}
            style={styles.searchInput}
          />
        </View>
      ) : null}
      <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 380 }}>
        {mode === 'products' ? (
          (found.data ?? []).map((product) => {
            const on = ticked.some((each) => each.productId === product.productId);
            return (
              <Pressable
                key={product.productId}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  setTicked((before) =>
                    on
                      ? before.filter((each) => each.productId !== product.productId)
                      : [...before, product],
                  );
                }}
                style={styles.pickRow}
              >
                <CheckBox on={on} />
                <Thumb uri={product.image?.urls.thumbnail} size={40} radius={10} />
                <T size={15} weight={500} lines={1} style={{ flex: 1 }}>
                  {product.name}
                </T>
              </Pressable>
            );
          })
        ) : mode === 'category' ? (
          (categories.data ?? []).map((each) => {
            const on = category?.id === each.id;
            return (
              <Pressable
                key={each.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  setCategory({ id: each.id, name: each.name });
                }}
                style={[styles.pickRow, { paddingLeft: 20 + each.depth * 16 }]}
              >
                <View style={[styles.radio, on ? styles.radioOn : null]} />
                <T size={15} weight={500} lines={1} style={{ flex: 1 }}>
                  {each.name}
                </T>
                <T size={13} color={color.onSurfaceVariant}>
                  {sw('someProducts', { n: each.productCount })}
                </T>
              </Pressable>
            );
          })
        ) : (
          <View style={styles.pickRow}>
            <Icon name="inventory-2" color={color.primary} />
            <View style={{ flex: 1 }}>
              <T size={15} weight={500}>
                {sw('pickAll')}
              </T>
              <T size={13} color={color.onSurfaceVariant}>
                {sw('pickAllSub')}
              </T>
            </View>
          </View>
        )}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
        <Btn
          label={
            mode === 'products'
              ? sw('pickCountBtn', { n: ticked.length })
              : mode === 'category'
                ? (category?.name ?? sw('pickCategory'))
                : sw('pickAll')
          }
          disabled={!ready}
          onPress={go}
          style={{ alignSelf: 'stretch' }}
        />
      </View>
    </Sheet>
  );
}

/** INV-14: a serial line counted short names the IMEIs not found, from its units in stock. */
function MissingSheet(props: {
  line: CountLine | null;
  counted: number | null;
  named: readonly string[];
  onClose: () => void;
  onDone: (serials: string[]) => void;
}): React.JSX.Element {
  const hub = useHub();
  const line = props.line;
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    if (line) setPicked([...props.named]);
  }, [line?.key]);
  const serials = useLoad(
    () =>
      line
        ? hub.stock.serials(line.productId, line.variantId).then((read) => read.serials)
        : Promise.resolve([]),
    [line?.key],
  );
  const need = line ? mustName(line, props.counted) : 0;
  return (
    <Sheet
      open={line !== null}
      onClose={props.onClose}
      title={sw('missingTitle')}
      sub={line ? `${line.name} · ${sw('leavingPick', { n: need })}` : undefined}
      scroll
    >
      {(serials.data ?? []).map((unit) => {
        const on = picked.includes(unit.serial);
        return (
          <Pressable
            key={unit.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            onPress={() => {
              setPicked((before) =>
                on ? before.filter((each) => each !== unit.serial) : [...before, unit.serial],
              );
            }}
            style={styles.pickRow}
          >
            <CheckBox on={on} />
            <T size={14} style={{ flex: 1, fontFamily: 'sans-serif' }}>
              {unit.serial}
            </T>
          </Pressable>
        );
      })}
      <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
        <Btn
          label={sw('done')}
          disabled={picked.length < need}
          onPress={() => {
            props.onDone(picked);
          }}
          style={{ alignSelf: 'stretch' }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  lead: { paddingHorizontal: 20, paddingBottom: 8 },
  group: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 2 },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
    paddingHorizontal: 20,
    minHeight: 56,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: color.outlineVariant,
    borderRadius: 20,
    height: 36,
    backgroundColor: '#fff',
  },
  stepperSide: { paddingHorizontal: 8, height: 36, justifyContent: 'center' },
  stepperInput: {
    minWidth: 18,
    textAlign: 'center',
    fontFamily: font.semibold,
    fontSize: 14,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  change: { width: 34, alignItems: 'flex-end' },
  missing: { paddingHorizontal: 20, paddingBottom: 8, gap: 2 },
  hint: { paddingHorizontal: 20 },
  modes: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  searchBox: {
    marginHorizontal: 16,
    marginBottom: 8,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.surfaceContainer,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 15,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 20,
    minHeight: 52,
  },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: color.outline },
  radioOn: { borderWidth: 6, borderColor: color.primary, backgroundColor: '#fff' },
});
