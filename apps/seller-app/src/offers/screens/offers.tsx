import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShopHeader } from '../../catalogue/screens/products';
import { goTo } from '../../hub/go';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../../hub/hub-context';
import { routeOf } from '../../hub/links';
import { allows } from '../../hub/rules';
import { LoadFailed } from '../../hub/ui/failure';
import { Bar, Chip, Icon, IconButton, Sheet, SkeletonRows, StatusChip, T } from '../../hub/ui/kit';
import { color, font } from '../../ui/theme';
import type { OfferSummary } from '../model';
import { filterOffers, offerLine, orderOffers, STATE_TONE, type StateFilter } from '../rules';
import { ow } from '../words';

type Nav = NavigationProp<RootParams>;

const FILTERS: readonly StateFilter[] = ['all', 'running', 'waiting', 'ended'];

/**
 * D-26: the শপ hub's offers (the web's Offers list, OFFERS-PLAN OF-14): each with its state (চলছে, শুরু হয়নি, শেষ),
 * how much off, how many products and the day it started or ended; running first, then not started, then ended.
 * Search finds one by name, the filter shows one state; অফার যোগ for whoever may change products.
 */
export function OffersScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const list = useLoad(() => hub.offers.list(), []);
  const [state, setState] = useState<StateFilter>('all');
  const [typed, setTyped] = useState('');
  const [searching, setSearching] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const manage = allows(hub.viewer, 'products:manage');

  useFocusEffect(
    useCallback(() => {
      list.reload();
    }, []),
  );

  return (
    <OffersBody
      offers={list.data}
      loading={list.loading}
      failure={list.error && !list.data ? failureOf(list.error) : null}
      state={state}
      typed={typed}
      searching={searching}
      onTyped={setTyped}
      onSearch={(on) => {
        setSearching(on);
        if (!on) setTyped('');
      }}
      onFilter={() => {
        setFiltering(true);
      }}
      onHub={(path) => {
        goTo(navigation, routeOf(hub.slug, `/${hub.slug}${path}`));
      }}
      onOpen={(offer) => {
        navigation.navigate('Offer', { id: offer.id });
      }}
      onAdd={
        manage
          ? () => {
              navigation.navigate('Offer', { at: Date.now() });
            }
          : null
      }
      onRetry={list.reload}
      sheets={
        <FilterSheet
          open={filtering}
          state={state}
          onClose={() => {
            setFiltering(false);
          }}
          onPick={(next) => {
            setState(next);
            setFiltering(false);
          }}
        />
      }
    />
  );
}

/** D-26 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function OffersBody(props: {
  offers: readonly OfferSummary[] | null;
  loading: boolean;
  failure: Failure | null;
  state: StateFilter;
  typed: string;
  searching: boolean;
  onTyped: (text: string) => void;
  onSearch: (on: boolean) => void;
  onFilter: () => void;
  onHub: (path: string) => void;
  onOpen: (offer: OfferSummary) => void;
  onAdd: (() => void) | null;
  onRetry: () => void;
  sheets?: React.ReactNode;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const search = useRef<React.ComponentRef<typeof TextInput>>(null);
  const all = props.offers ?? [];
  const shown = orderOffers(filterOffers(all, props.state, props.searching ? props.typed : ''));
  const filtered = props.state !== 'all' || (props.searching && props.typed.trim() !== '');
  const none = props.offers !== null && all.length === 0;

  const header = (
    <View>
      {props.searching ? (
        <View style={{ paddingTop: insets.top, backgroundColor: color.surface }}>
          <Bar />
          <View style={styles.searchBar}>
            <IconButton
              icon="back"
              label="back"
              tint={color.onSurface}
              onPress={() => {
                props.onSearch(false);
              }}
            />
            <View style={styles.searchBox}>
              <TextInput
                ref={search}
                autoFocus
                value={props.typed}
                onChangeText={props.onTyped}
                placeholder={ow('searchPh')}
                placeholderTextColor={color.onSurfaceVariant}
                returnKeyType="search"
                style={styles.searchInput}
              />
            </View>
            <IconButton
              icon="close"
              label="clear"
              onPress={() => {
                props.onTyped('');
                search.current?.focus();
              }}
            />
          </View>
        </View>
      ) : (
        <ShopHeader
          on="offers"
          onSearch={() => {
            props.onSearch(true);
          }}
          onFilter={props.onFilter}
          onHub={props.onHub}
        />
      )}
      {filtered && props.offers !== null ? (
        <T size={13} color={color.onSurfaceVariant} style={styles.countLine}>
          {[
            props.state === 'all' ? null : ow(props.state),
            `${String(shown.length)}/${String(all.length)}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </T>
      ) : null}
      {props.failure ? (
        <LoadFailed title={ow('loadFailed')} failure={props.failure} onRetry={props.onRetry} />
      ) : null}
    </View>
  );

  return (
    <View style={styles.screen}>
      <FlatList
        data={shown}
        keyExtractor={(offer) => offer.id}
        ListHeaderComponent={header}
        refreshing={false}
        onRefresh={props.onRetry}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          props.failure ? undefined : props.offers === null && props.loading ? (
            <SkeletonRows rows={3} />
          ) : none ? (
            <View style={styles.empty}>
              <View style={styles.emptyCircle}>
                <Icon name="local-offer" size={52} color={color.onSecondaryContainer} />
              </View>
              <T
                size={14.5}
                color={color.onSurfaceVariant}
                line={1.5}
                style={{ marginTop: 16, textAlign: 'center' }}
              >
                {ow('empty')}
              </T>
            </View>
          ) : (
            <T size={14.5} color={color.onSurfaceVariant} style={styles.noMatch}>
              {ow('noMatch')}
            </T>
          )
        }
        ListFooterComponent={<View style={{ height: 96 }} />}
        renderItem={({ item }) => (
          <OfferCard
            offer={item}
            onOpen={() => {
              props.onOpen(item);
            }}
          />
        )}
      />
      {props.onAdd && !props.searching ? (
        <Pressable accessibilityRole="button" style={styles.fab} onPress={props.onAdd}>
          <Icon name="add" color={color.onAccent} />
          <T size={15} weight={600} color={color.onAccent} clip>
            {ow('addOffer')}
          </T>
        </Pressable>
      ) : null}
      {props.sheets}
    </View>
  );
}

/** D-26's card (the sketch's `o()`): the name and its state, then the web's line. */
export function OfferCard(props: { offer: OfferSummary; onOpen: () => void }): React.JSX.Element {
  const { offer } = props;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onOpen}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.card}
    >
      <View style={styles.cardTop}>
        <T size={15.5} weight={700} lines={1} style={{ flexShrink: 1 }}>
          {offer.name}
        </T>
        <StatusChip tone={STATE_TONE[offer.state]} label={ow(offer.state)} />
      </View>
      <T size={13} color={color.onSurfaceVariant} style={{ marginTop: 4 }}>
        {offerLine(offer)}
      </T>
    </Pressable>
  );
}

/** D-26's filter: every offer, or one state's. */
function FilterSheet(props: {
  open: boolean;
  state: StateFilter;
  onClose: () => void;
  onPick: (state: StateFilter) => void;
}): React.JSX.Element {
  return (
    <Sheet open={props.open} onClose={props.onClose} title={ow('filterTitle')}>
      <View style={styles.filterChips}>
        {FILTERS.map((each) => (
          <Chip
            key={each}
            label={ow(each)}
            height={36}
            on={props.state === each}
            onPress={() => {
              props.onPick(each);
            }}
          />
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  searchBar: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 4,
    paddingRight: 4,
  },
  searchBox: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: color.surfaceContainer,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  searchInput: {
    fontFamily: font.regular,
    fontSize: 15,
    color: color.onSurface,
    padding: 0,
    includeFontPadding: false,
  },
  countLine: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 8 },
  card: {
    marginHorizontal: 16,
    marginBottom: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: color.surfaceLowest,
    overflow: 'hidden',
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  noMatch: { textAlign: 'center', paddingTop: 44, paddingHorizontal: 32 },
  empty: { alignItems: 'center', paddingTop: 48, paddingHorizontal: 32 },
  emptyCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: color.secondaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    height: 56,
    paddingLeft: 16,
    paddingRight: 20,
    borderRadius: 16,
    backgroundColor: color.accent,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    elevation: 6,
  },
  filterChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
});
