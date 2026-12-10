import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { StorefrontCardMode } from '@lytronix/validators/storefront';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dialog, DialogButton } from '../../catalogue/ui';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { allows, taka } from '../../hub/rules';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Btn, Choice, Icon, MenuRow, Sheet, SkeletonRows, T, Thumb } from '../../hub/ui/kit';
import { Lead, Page } from '../../settings/kit';
import { DragList } from '../../ui/drag-list';
import { color, font } from '../../ui/theme';
import type { StorefrontCard, StorefrontCards } from '../model';
import {
  cardKey,
  cardTag,
  changesFrom,
  isCardShown,
  isCompact,
  modesOf,
  moveShown,
  moveToEnd,
  orderInput,
  type Modes,
} from '../rules';
import { sw } from '../words';

type Nav = NavigationProp<RootParams>;

const MODES: readonly {
  mode: StorefrontCardMode;
  words: 'plModeDesigns' | 'plModeCompact' | 'plModeBoth';
}[] = [
  { mode: StorefrontCardMode.Designs, words: 'plModeDesigns' },
  { mode: StorefrontCardMode.Compact, words: 'plModeCompact' },
  { mode: StorefrontCardMode.Both, words: 'plModeBoth' },
];

/**
 * G-37: the order of the shop's cards (the web's settings/storefront/design/products, DC-6…DC-8): category pages and
 * "সব প্রোডাক্ট" show them in this order. A card is pressed and dragged to its place; a tap offers সবার উপরে নিন, সবার
 * নিচে নিন and, for a product with designs, how it shows. ক্রম সেভ করুন sends the order, live at once; leaving with it
 * unsaved asks first. Search finds a card (a search typed holds the cards still).
 */
export function ProductOrderScreen(): React.JSX.Element {
  const hub = useHub();
  const read = useLoad(() => hub.storefront.cards(), []);
  if (!read.data) {
    return (
      <Page title={sw('sProductList')}>
        {read.error ? (
          <LoadFailed
            title={sw('loadFailed')}
            failure={failureOf(read.error)}
            onRetry={read.reload}
          />
        ) : (
          <SkeletonRows rows={5} />
        )}
      </Page>
    );
  }
  return <ProductOrder initial={read.data} />;
}

function ProductOrder(props: { initial: StorefrontCards }): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const [base, setBase] = useState(props.initial);
  const [order, setOrder] = useState<StorefrontCard[]>(props.initial.cards);
  const [modes, setModes] = useState<Modes>(() => modesOf(props.initial.cards));
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState<StorefrontCard | null>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ReturnType<typeof failureOf> | null>(null);
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const left = useRef(false);
  const baseModes = useMemo(() => modesOf(base.cards), [base]);
  const changes = changesFrom(base.cards, baseModes, order, modes);

  // Leaving with the order unsaved asks first (the web's plLeave).
  useEffect(() => {
    const off = navigation.addListener('beforeRemove', (event) => {
      if (left.current || changes === 0) return;
      event.preventDefault();
      setLeaving(() => () => {
        navigation.dispatch(event.data.action);
      });
    });
    return off;
  }, [navigation, changes]);

  const save = (): void => {
    setSaving(true);
    setFailure(null);
    hub.storefront
      .saveCardOrder(orderInput(order, modes))
      .then((saved) => {
        setBase(saved);
        setOrder(saved.cards);
        setModes(modesOf(saved.cards));
        hub.toast(sw('plSaved'));
      })
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setSaving(false);
      });
  };

  const shown = order.filter((card) => isCardShown(card, modes));
  return (
    <ProductOrderBody
      cards={order}
      modes={modes}
      query={query}
      changes={changes}
      saving={saving}
      manage={allows(hub.viewer, 'settings:manage')}
      failure={failure}
      onQuery={setQuery}
      onMove={(from, to) => {
        setOrder((current) => moveShown(current, modes, from, to));
      }}
      onCard={setMenu}
      onSave={save}
      over={
        <>
          <Sheet
            open={menu !== null}
            onClose={() => {
              setMenu(null);
            }}
            title={menu?.name ?? ''}
          >
            {menu ? (
              <CardMenu
                card={menu}
                mode={modes[menu.productId] ?? null}
                onEnd={(end) => {
                  const at = shown.indexOf(menu);
                  setOrder((current) => moveToEnd(current, modes, at, end));
                  setMenu(null);
                }}
                onMode={(mode) => {
                  setModes((current) => ({ ...current, [menu.productId]: mode }));
                  setMenu(null);
                }}
              />
            ) : null}
          </Sheet>
          <Dialog
            open={leaving !== null}
            title={sw('lvTitle')}
            body={sw('plLeave')}
            onClose={() => {
              setLeaving(null);
            }}
          >
            <DialogButton
              label={sw('lvLeave')}
              tone="danger"
              onPress={() => {
                left.current = true;
                const go = leaving;
                setLeaving(null);
                go?.();
              }}
            />
            <DialogButton
              label={sw('lvStay')}
              tone="text"
              onPress={() => {
                setLeaving(null);
              }}
            />
          </Dialog>
        </>
      }
    />
  );
}

/** A card's tap: to the top or the bottom, and how a product with designs shows (DC-8). */
function CardMenu(props: {
  card: StorefrontCard;
  mode: StorefrontCardMode | null;
  onEnd: (end: 'top' | 'bottom') => void;
  onMode: (mode: StorefrontCardMode) => void;
}): React.JSX.Element {
  return (
    <View>
      <MenuRow
        icon={<Icon name="vertical-align-top" size={22} color={color.onSurfaceVariant} />}
        label={sw('plTop')}
        onPress={() => {
          props.onEnd('top');
        }}
      />
      <MenuRow
        icon={<Icon name="vertical-align-bottom" size={22} color={color.onSurfaceVariant} />}
        label={sw('plBottom')}
        onPress={() => {
          props.onEnd('bottom');
        }}
      />
      {props.card.mode !== null && props.mode !== null ? (
        <View style={{ paddingTop: 8 }}>
          <T size={13} weight={700} color={color.onSurfaceVariant} style={styles.menuHead}>
            {sw('plShowAs')}
          </T>
          {MODES.map((each) => (
            <Choice
              key={each.mode}
              title={sw(each.words)}
              on={props.mode === each.mode}
              onPress={() => {
                props.onMode(each.mode);
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** G-37 as drawn (the preview build draws it with the sketch's cards, the second held). */
export function ProductOrderBody(props: {
  cards: readonly StorefrontCard[];
  modes: Modes;
  query: string;
  changes: number;
  saving: boolean;
  manage: boolean;
  failure: ReturnType<typeof failureOf> | null;
  onQuery: (query: string) => void;
  onMove: (from: number, to: number) => void;
  onCard: (card: StorefrontCard) => void;
  onSave: () => void;
  over?: React.ReactNode;
  /** The preview build's held card (the sketch draws the second lifted). */
  liftedAt?: number;
}): React.JSX.Element {
  const [holding, setHolding] = useState(false);
  const insets = useSafeAreaInsets();
  const shown = props.cards.filter((card) => isCardShown(card, props.modes));
  const searching = props.query.trim() !== '';
  const listed = searching
    ? shown.filter((card) => card.name.toLowerCase().includes(props.query.trim().toLowerCase()))
    : shown;
  const designCount = new Map<string, number>();
  for (const card of props.cards) {
    if (card.designId !== null)
      designCount.set(card.productId, (designCount.get(card.productId) ?? 0) + 1);
  }
  const lineOf = (card: StorefrontCard): string => {
    const kind =
      card.designNumber !== null
        ? `${sw('plDesign', { n: card.designNumber })} · `
        : isCompact(card)
          ? `${sw('plAllDesigns', { count: designCount.get(card.productId) ?? 0 })} · `
          : '';
    return `${kind}${card.price === null ? '' : taka(card.price)}`;
  };
  const row = (card: StorefrontCard, lifted: boolean): React.ReactNode => {
    const tag = cardTag(card);
    return (
      <View
        style={[styles.row, isCompact(card) ? styles.compact : null, lifted ? styles.lifted : null]}
      >
        <Icon name="menu" size={20} color={color.outline} />
        <Thumb uri={card.image?.urls.thumbnail} size={48} radius={10} />
        <View style={{ flex: 1 }}>
          <T
            size={14.5}
            weight={600}
            line={1.45}
            lines={1}
            {...(tag ? { color: color.onSurfaceVariant } : {})}
          >
            {card.name}
          </T>
          <T size={12.5} color={color.onSurfaceVariant} line={1.45} style={styles.num}>
            {lineOf(card)}
          </T>
        </View>
        {tag ? (
          <View style={styles.pill}>
            <T size={12} weight={600} color={color.onSurfaceVariant} line={1.2} clip>
              {sw(tag)}
            </T>
          </View>
        ) : null}
      </View>
    );
  };
  return (
    <Page
      title={sw('sProductList')}
      {...(props.changes > 0 ? { sub: sw('plMoved', { count: props.changes }) } : {})}
      over={props.over}
      bare
      foot={
        <Btn
          label={sw('plSave')}
          busy={props.saving}
          disabled={!props.manage || props.changes === 0 || props.saving}
          onPress={props.onSave}
          style={{ flex: 1 }}
        />
      }
    >
      {/* The page stops scrolling while a card is held, so the finger moves the card. */}
      <ScrollView
        scrollEnabled={!holding}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 96 + insets.bottom }}
      >
        {/* Chrome wraps "উপরে" to the third line, a dp short; Android just fits it, so the line is kept as wide. */}
        <Lead size={13} line={1.5} right={22}>
          {sw('plNote')}
        </Lead>
        <View style={styles.search}>
          <View style={styles.searchLabel} pointerEvents="none">
            <T size={12} color={color.onSurfaceVariant} line={1.3}>
              {sw('plFind')}
            </T>
          </View>
          {/* The sketch's search mark sits first in the box. */}
          <Icon name="search" size={20} color={color.onSurfaceVariant} />
          <TextInput
            value={props.query}
            onChangeText={props.onQuery}
            style={styles.searchInput}
            returnKeyType="search"
          />
        </View>
        <T size={12.5} weight={700} color={color.onSurfaceVariant} style={styles.pane}>
          {searching ? sw('plSearching') : sw('plPane')}
        </T>
        <ErrorNote failure={props.failure} />
        {listed.length === 0 ? (
          <T size={14} color={color.onSurfaceVariant} style={styles.empty}>
            {sw(searching ? 'plNoMatch' : 'plNone')}
          </T>
        ) : (
          <DragList
            items={listed}
            keyOf={cardKey}
            disabled={searching || !props.manage}
            onHolding={setHolding}
            onMove={props.onMove}
            render={(card, at, lifted) => (
              <Pressable
                onPress={() => {
                  props.onCard(card);
                }}
              >
                {row(card, lifted || props.liftedAt === at)}
              </Pressable>
            )}
          />
        )}
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: color.surface,
  },
  compact: { backgroundColor: color.surfaceLow },
  // The sketch's held card: 8dp in from each side, the row's own 16dp padding inside it (the polish, G-37).
  lifted: {
    marginVertical: 2,
    marginHorizontal: 8,
    borderRadius: 12,
    transform: [{ scale: 1.02 }],
    elevation: 8,
    shadowColor: '#10201f',
  },
  num: { fontFamily: 'sans-serif' },
  pill: {
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
    justifyContent: 'center',
  },
  // Right under the lead's 8dp, as the sketch's `.tf`: a 4dp margin stood the list 4dp low (the polish, G-37).
  search: {
    marginHorizontal: 16,
    marginBottom: 14,
    minHeight: 56,
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  searchLabel: {
    position: 'absolute',
    top: -9,
    left: 10,
    paddingHorizontal: 4,
    backgroundColor: color.surface,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontFamily: font.regular,
    fontSize: 16,
    color: color.onSurface,
    paddingVertical: 0,
  },
  pane: { paddingTop: 2, paddingHorizontal: 20, paddingBottom: 6 },
  empty: { textAlign: 'center', paddingVertical: 16 },
  menuHead: { paddingHorizontal: 20, paddingBottom: 4 },
});
