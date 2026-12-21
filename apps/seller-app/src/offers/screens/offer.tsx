import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { copyText } from '../../../modules/lytro-share/src';
import { shopHost } from '../../catalogue/rules';
import { Dialog, DialogButton, FootBar } from '../../catalogue/ui';
import { SITE_URL } from '../../config';
import { failureOf, useHub, useLoad, type Failure, type RootParams } from '../../hub/hub-context';
import { allows, taka } from '../../hub/rules';
import { CheckBox } from '../../hub/ui/dialog';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import {
  AppBar,
  Btn,
  Choice,
  Icon,
  MenuRow,
  Note,
  Sheet,
  SkeletonRows,
  T,
  Thumb,
} from '../../hub/ui/kit';
import { color, font } from '../../ui/theme';
import type { Offer, OfferCutKind, OfferItem, OfferPick, OfferPickProduct } from '../model';
import {
  blockersOf,
  createBody,
  cutOf,
  cutProblem,
  designsPicked,
  draftReady,
  footOf,
  isWhole,
  menuOf,
  OFFER_NAME_MAX_LENGTH,
  offerLink,
  picksOf,
  productCount,
  productsText,
  shownAmount,
  toggleProduct,
  typedAmount,
  updateBody,
  type FootAction,
  type OfferDraft,
  endProblem,
} from '../rules';
import { ShopSwitchRow, WhenRow, WhenSheet } from './offer-when';
import { ow } from '../words';

type Nav = NavigationProp<RootParams>;

/** How long the cut and the picks rest before their prices are asked for again (POST /offers/preview). */
const PREVIEW_REST_MS = 400;
/** How long typing in the picker's search rests before it asks the server. */
const TYPING_REST_MS = 300;

/**
 * D-27: a new offer, or one to change (the web's OfferForm and offer page, OFFERS-PLAN OF-1, OF-2, OF-14…OF-18): its
 * name, % or ৳ off and how much, and its products. A new one starts now or later; one not started saves or starts; a
 * running one saves live; an ended one runs again as a copy. ⋮ copies its link, ends it, or deletes it.
 */
export function OfferScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'Offer'>>();
  const id = route.params?.id ?? null;
  const read = useLoad(() => (id ? hub.offers.offer(id) : Promise.resolve(null)), [id]);
  if (id !== null && (!read.data || read.data.id !== id)) {
    const failure = read.error ? failureOf(read.error) : null;
    return (
      <View style={styles.screen}>
        <AppBar
          title=""
          onBack={() => {
            navigation.goBack();
          }}
        />
        {failure?.code === 'not_found' ? (
          <Note kind="err" icon="warn">
            {ow('notFound')}
          </Note>
        ) : failure ? (
          <LoadFailed title={ow('offerLoadFailed')} failure={failure} onRetry={read.reload} />
        ) : (
          <SkeletonRows rows={3} />
        )}
      </View>
    );
  }
  return (
    <OfferEditor key={read.data?.id ?? `new-${String(route.params?.at ?? 0)}`} offer={read.data} />
  );
}

/** The draft an offer starts from: its own name, cut and products, or a new one's 20% off. */
function draftOf(offer: Offer | null): OfferDraft {
  return {
    name: offer?.name ?? '',
    kind: offer?.cut.kind ?? 'percent',
    amount: offer && offer.cut.kind !== 'free_delivery' ? String(offer.cut.amount) : '20',
    picks: offer ? picksOf(offer.items) : [],
    // QD-09..QD-11: its times, the অফার page switch, free delivery's least order and reach.
    startsAt: offer?.startsAt ?? null,
    endsAt: offer?.endsAt ?? null,
    inSaleList: offer?.inSaleList ?? true,
    minOrder: offer?.minOrder ? String(Number(offer.minOrder)) : '',
    ...(offer?.wholeShop !== undefined ? { wholeShop: offer.wholeShop } : {}),
  };
}

function OfferEditor(props: { offer: Offer | null }): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const { offer } = props;
  const manage = allows(hub.viewer, 'products:manage');
  const [draft, setDraft] = useState<OfferDraft>(() => draftOf(offer));
  const [items, setItems] = useState<OfferItem[]>(offer?.items ?? []);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [picking, setPicking] = useState(false);
  const [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState<'end' | 'delete' | null>(null);
  const state = offer?.state ?? null;
  const readOnly = !manage || state === 'ended';
  const cut = cutOf(draft);

  // OF-2, OF-18: the prices the cut makes, asked again once the cut or the picks rest; nothing is saved.
  useEffect(() => {
    if (readOnly || draft.picks.length === 0 || cutProblem(cut) !== null) {
      setItems([]);
      return undefined;
    }
    let live = true;
    const wait = setTimeout(() => {
      hub.offers
        .preview({ cut, items: draft.picks, offerId: offer?.id ?? null })
        .then((answer) => {
          if (live) setItems(answer);
        })
        .catch(() => undefined);
    }, PREVIEW_REST_MS);
    return () => {
      live = false;
      clearTimeout(wait);
    };
  }, [draft.kind, draft.amount, draft.picks, readOnly]);

  const blockers = blockersOf(items);
  const host = shopHost(hub.slug, hub.me?.tenant?.ownDomain ?? null, SITE_URL);
  const done = (toast: Parameters<typeof ow>[0]): void => {
    hub.toast(ow(toast));
    navigation.goBack();
  };
  const run = (work: () => Promise<unknown>): void => {
    setBusy(true);
    setFailure(null);
    work()
      .catch((error: unknown) => {
        setFailure(failureOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const act = (action: FootAction): void => {
    switch (action) {
      case 'startLater':
      case 'start':
        if (offer === null) {
          run(() =>
            hub.offers.create(createBody(draft, action === 'start')).then(() => {
              done(action === 'start' ? 'started_toast' : 'saved_toast');
            }),
          );
        } else {
          run(() =>
            hub.offers
              .update(offer.id, updateBody(draft, offer.state === 'running'))
              .then(() => hub.offers.step(offer.id, 'start'))
              .then(() => {
                done('started_toast');
              }),
          );
        }
        return;
      case 'saveOffer':
        run(() =>
          (offer === null
            ? hub.offers.create(createBody(draft, false))
            : hub.offers.update(offer.id, updateBody(draft))
          ).then(() => {
            done('saved_toast');
          }),
        );
        return;
      case 'save':
        if (offer)
          run(() =>
            hub.offers.update(offer.id, updateBody(draft, offer.state === 'running')).then(() => {
              done('saved_toast');
            }),
          );
        return;
      case 'runAgain':
        if (offer)
          run(() =>
            hub.offers.step(offer.id, 'copy').then((copy) => {
              hub.toast(ow('copied_toast'));
              navigation.navigate('Offer', { id: copy.id });
            }),
          );
        return;
    }
  };
  const answer = (work: () => Promise<unknown>, toast: 'ended_toast' | 'deleted_toast'): void => {
    setBusy(true);
    work()
      .then(() => {
        setAsking(null);
        done(toast);
      })
      .catch((error: unknown) => {
        hub.toast(failureOf(error).text);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const choices = state ? menuOf(state, manage) : null;

  return (
    <View style={styles.screen}>
      <OfferBody
        title={offer?.name ?? ow('newOffer')}
        draft={draft}
        readOnly={readOnly}
        live={state === 'running' && manage}
        {...(state === 'running' && offer?.leftOut ? { leftOut: offer.leftOut } : {})}
        ended={state === 'ended'}
        low={blockers.low}
        held={blockers.held}
        failure={failure}
        busy={busy}
        foot={manage ? footOf(state, Boolean(draft.startsAt)) : []}
        startBlocked={blockers.low.length > 0 || blockers.held.length > 0}
        onDraft={setDraft}
        onPick={() => {
          setPicking(true);
        }}
        onAct={act}
        onBack={() => {
          navigation.goBack();
        }}
        onMore={
          choices && (choices.link || choices.end || choices.remove)
            ? () => {
                setMenu(true);
              }
            : null
        }
      />
      <PickSheet
        open={picking}
        offerId={offer?.id ?? null}
        picked={draft.picks}
        onClose={() => {
          setPicking(false);
        }}
        onDone={(picks) => {
          setDraft((now) => ({ ...now, picks }));
          setPicking(false);
        }}
      />
      {offer && choices ? (
        <Sheet
          open={menu}
          onClose={() => {
            setMenu(false);
          }}
        >
          {choices.link ? (
            <MenuRow
              icon="link"
              label={ow('copyLink')}
              sub={ow('linkHelp')}
              onPress={() => {
                setMenu(false);
                if (copyText(offerLink(host, offer.slug))) hub.toast(ow('linkCopied'));
              }}
            />
          ) : null}
          {choices.end ? (
            <MenuRow
              icon="event-busy"
              label={ow('end')}
              red
              onPress={() => {
                setMenu(false);
                setAsking('end');
              }}
            />
          ) : null}
          {choices.remove ? (
            <MenuRow
              icon="delete"
              label={ow('delete')}
              red
              onPress={() => {
                setMenu(false);
                setAsking('delete');
              }}
            />
          ) : null}
        </Sheet>
      ) : null}
      {offer ? (
        <>
          <Dialog
            open={asking === 'end'}
            title={ow('endTitle', { name: offer.name })}
            body={ow('endBody', { n: offer.products })}
            onClose={() => {
              setAsking(null);
            }}
          >
            <DialogButton
              label={ow('end')}
              tone="danger"
              busy={busy}
              onPress={() => {
                answer(() => hub.offers.step(offer.id, 'end'), 'ended_toast');
              }}
            />
            <DialogButton
              label={ow('keepRunning')}
              tone="text"
              onPress={() => {
                setAsking(null);
              }}
            />
          </Dialog>
          <Dialog
            open={asking === 'delete'}
            title={ow('deleteTitle', { name: offer.name })}
            body={ow('deleteBody')}
            onClose={() => {
              setAsking(null);
            }}
          >
            <DialogButton
              label={ow('delete')}
              tone="danger"
              busy={busy}
              onPress={() => {
                answer(() => hub.offers.remove(offer.id), 'deleted_toast');
              }}
            />
            <DialogButton
              label={ow('cancel')}
              tone="text"
              onPress={() => {
                setAsking(null);
              }}
            />
          </Dialog>
        </>
      ) : null}
    </View>
  );
}

const CUTS: readonly { kind: OfferCutKind; key: 'percentChip' | 'takaChip' | 'qdFree' }[] = [
  { kind: 'percent', key: 'percentChip' },
  { kind: 'taka', key: 'takaChip' },
  // QUANTITY-DISCOUNT-DESIGN QD-11: free delivery, which changes no price.
  { kind: 'free_delivery', key: 'qdFree' },
];

/** D-27 as drawn, from what the screen holds (the preview build draws it with the sketch's values). */
export function OfferBody(props: {
  title: string;
  draft: OfferDraft;
  readOnly: boolean;
  live: boolean;
  /** OD-5: what its start by itself left out, by name. */
  leftOut?: string[];
  ended: boolean;
  low: readonly string[];
  held: readonly string[];
  failure: Failure | null;
  busy: boolean;
  foot: readonly FootAction[];
  startBlocked: boolean;
  onDraft: (draft: OfferDraft) => void;
  onPick: () => void;
  onAct: (action: FootAction) => void;
  onBack: () => void;
  onMore: (() => void) | null;
  /** The preview build draws the amount as being typed, as the sketch does. */
  focusLook?: boolean;
  /** The preview build opens a time's sheet (QD-10) on the sketch's own day. */
  openWhen?: 'start' | 'end';
  today?: Date;
}): React.JSX.Element {
  const { draft } = props;
  const percent = draft.kind === 'percent';
  const free = draft.kind === 'free_delivery';
  const every = free && draft.wholeShop === true;
  // QD-10: which time's sheet is open.
  const [when, setWhen] = useState<'start' | 'end' | null>(props.openWhen ?? null);
  const badEnd = endProblem(draft, new Date());
  const problem = cutProblem(cutOf(draft));
  const ready = draftReady(draft);
  const set = (change: Partial<OfferDraft>): void => {
    props.onDraft({ ...draft, ...change });
  };
  const count = productCount(draft.picks);
  const button = (action: FootAction): React.JSX.Element => {
    const single = props.foot.length === 1;
    const main =
      action === 'start' ||
      action === 'saveOffer' ||
      action === 'runAgain' ||
      (action === 'save' && single);
    return (
      <Btn
        key={action}
        label={ow(action)}
        tone={main ? 'amber' : 'outline'}
        busy={props.busy && main}
        disabled={
          props.busy ||
          (action !== 'runAgain' && !ready) ||
          ((action === 'start' || action === 'saveOffer') && props.startBlocked)
        }
        onPress={() => {
          props.onAct(action);
        }}
        style={{ flex: 1 }}
      />
    );
  };
  return (
    <>
      <AppBar
        title={props.title}
        onBack={props.onBack}
        actions={
          props.onMore
            ? [{ icon: 'more', label: 'more', onPress: props.onMore }]
            : [{ icon: 'close', label: 'close', onPress: props.onBack }]
        }
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ marginTop: -10 }}
        contentContainerStyle={{ paddingTop: 10, paddingBottom: props.foot.length > 0 ? 112 : 24 }}
      >
        <Field
          label={ow('name')}
          value={draft.name}
          onChange={(name) => {
            set({ name });
          }}
          readOnly={props.readOnly}
          max={OFFER_NAME_MAX_LENGTH}
          labelBg={color.surface}
        />
        <View style={[styles.segs, props.readOnly ? styles.dim : null]}>
          {CUTS.map((each) => {
            const on = each.kind === draft.kind;
            return (
              <Pressable
                key={each.kind}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, disabled: props.readOnly }}
                disabled={props.readOnly}
                onPress={() => {
                  if (!on) {
                    set({
                      kind: each.kind,
                      amount: each.kind === 'percent' ? '20' : '',
                      // OD-9: a new free delivery offer starts on every product.
                      ...(each.kind === 'free_delivery' && draft.wholeShop === undefined
                        ? { wholeShop: true }
                        : {}),
                    });
                  }
                }}
                style={[styles.seg, on ? styles.segOn : null]}
              >
                <T
                  size={13.5}
                  weight={600}
                  color={on ? color.onSecondaryContainer : color.onSurface}
                  clip
                >
                  {ow(each.key)}
                </T>
              </Pressable>
            );
          })}
        </View>
        {free ? (
          <>
            <Field
              label={ow('qdMinOrder')}
              value={draft.minOrder ?? ''}
              onChange={(text) => {
                set({ minOrder: text.replace(/[^\d০-৯]/g, '') });
              }}
              keyboard="number-pad"
              readOnly={props.readOnly}
              prefix="৳"
              labelBg={color.surface}
            />
            <T
              size={12.5}
              color="#3a4644"
              line={1.5}
              style={{ paddingHorizontal: 20, paddingBottom: 10 }}
            >
              {ow('qdMinNote')}
            </T>
            <T size={14} weight={700} style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
              {ow('qdWhich')}
            </T>
            <Choice
              on={every}
              title={ow('qdAll')}
              sub={ow('qdAllSub')}
              onPress={() => {
                set({ wholeShop: true });
              }}
            />
            <Choice
              on={!every}
              title={ow('qdSome')}
              sub={ow('qdSomeSub')}
              onPress={() => {
                set({ wholeShop: false });
              }}
            />
          </>
        ) : null}
        {free ? null : (
          <Field
            label={percent ? ow('percentField') : ow('takaField')}
            value={shownAmount(draft.amount, draft.kind)}
            onChange={(text) => {
              set({ amount: typedAmount(draft.amount, text, draft.kind) });
            }}
            keyboard="number-pad"
            readOnly={props.readOnly}
            {...(percent ? {} : { prefix: '৳' })}
            labelBg={color.surface}
            focusLook={props.focusLook}
            {...(problem === 'range' && percent ? { error: ow('percentRange') } : {})}
          />
        )}
        {every ? null : (
          <Pressable
            accessibilityRole="button"
            disabled={props.readOnly}
            onPress={props.onPick}
            android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
            style={styles.row}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={15.5} weight={500} line={1.35}>
                {ow('whichProducts')}
              </T>
              <T size={13} color={color.onSurfaceVariant} line={1.4}>
                {count > 0 ? productsText(count) : ow('pick')}
              </T>
            </View>
            {props.readOnly ? null : <Icon name="chev" size={20} color={color.onSurfaceVariant} />}
          </Pressable>
        )}
        {/* QD-09, QD-11: when it runs, the note, and the shop's অফার page switch. */}
        <WhenRow
          title={ow('qdStart')}
          value={draft.startsAt}
          none={ow('qdNow')}
          readOnly={props.readOnly || props.live}
          onPress={() => {
            setWhen('start');
          }}
        />
        <WhenRow
          title={ow('qdEnd')}
          value={draft.endsAt}
          none={ow('qdNoEnd')}
          readOnly={props.readOnly}
          onPress={() => {
            setWhen('end');
          }}
        />
        {badEnd ? (
          <T size={13} weight={500} color={color.error} style={{ paddingHorizontal: 20 }}>
            {ow('qdBadEnd')}
          </T>
        ) : null}
        <T
          size={12.5}
          color="#3a4644"
          line={1.5}
          style={{ paddingHorizontal: 20, paddingTop: 2, paddingBottom: 8 }}
        >
          {ow('qdWhenNote')}
        </T>
        <ShopSwitchRow
          on={draft.inSaleList !== false}
          readOnly={props.readOnly}
          onChange={(inSaleList) => {
            set({ inSaleList });
          }}
        />
        {props.low.length > 0 ? (
          <Note kind="err" icon="warn" style={{ marginTop: 8 }}>
            {ow('tooBigBanner', { names: props.low.join(', ') })}
          </Note>
        ) : null}
        {props.held.length > 0 ? (
          <Note kind="err" icon="warn" style={{ marginTop: 8 }}>
            {ow('heldBanner', { names: props.held.join(', ') })}
          </Note>
        ) : null}
        {(props.leftOut ?? []).length > 0 ? (
          <Note kind="info" icon="warn" style={{ marginTop: 8 }}>
            {ow('qdLeftOut', { names: (props.leftOut ?? []).join(', ') })}
          </Note>
        ) : null}
        {props.live ? (
          <Note kind="calm" style={{ marginTop: 8 }}>
            {ow('liveNote')}
          </Note>
        ) : null}
        {props.ended ? (
          <Note kind="grey" style={{ marginTop: 8 }}>
            {ow('endedNote')}
          </Note>
        ) : null}
        <View style={{ marginHorizontal: 16 }}>
          <ErrorNote failure={props.failure} />
        </View>
      </ScrollView>
      {props.foot.length > 0 ? <FootBar>{props.foot.map(button)}</FootBar> : null}
      <WhenSheet
        open={when !== null}
        title={when === 'start' ? ow('qdStartWhen') : ow('qdEndWhen')}
        value={(when === 'start' ? draft.startsAt : draft.endsAt) ?? null}
        defaultTime={when === 'start' ? '00:00' : '23:59'}
        clearLabel={when === 'start' ? ow('qdClearStart') : ow('qdClearEnd')}
        {...(props.today ? { today: props.today } : {})}
        onClose={() => {
          setWhen(null);
        }}
        onDone={(iso) => {
          set(when === 'start' ? { startsAt: iso } : { endsAt: iso });
          setWhen(null);
        }}
      />
    </>
  );
}

/**
 * OF-25 (the web's PickSheet): the shop's products to put in the offer, found by name, a page at a time. A product is
 * ticked whole; one already in the offer by some of its designs (picked on the web) shows how many and is taken out
 * whole when unticked. One another offer holds says which and can't be ticked.
 */
function PickSheet(props: {
  open: boolean;
  offerId: string | null;
  picked: readonly OfferPick[];
  onClose: () => void;
  onDone: (picks: OfferPick[]) => void;
}): React.JSX.Element {
  const hub = useHub();
  const [picks, setPicks] = useState<OfferPick[]>([]);
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState<OfferPickProduct[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const round = useRef(0);

  useEffect(() => {
    if (!props.open) return;
    setPicks([...props.picked]);
    setTyped('');
    setSearch('');
  }, [props.open]);

  useEffect(() => {
    const wait = setTimeout(() => {
      setSearch(typed);
    }, TYPING_REST_MS);
    return () => {
      clearTimeout(wait);
    };
  }, [typed]);

  const load = (offset: number): void => {
    const mine = (round.current += 1);
    setLoading(true);
    hub.offers
      .pickable({ search, offerId: props.offerId, offset })
      .then((page) => {
        if (mine !== round.current) return;
        setProducts((before) => (offset === 0 ? page.products : [...before, ...page.products]));
        setMore(page.more);
        setFailure(null);
      })
      .catch((error: unknown) => {
        if (mine === round.current) setFailure(failureOf(error));
      })
      .finally(() => {
        if (mine === round.current) setLoading(false);
      });
  };

  useEffect(() => {
    if (!props.open) return;
    setProducts([]);
    load(0);
  }, [props.open, search]);

  const count = productCount(picks);
  return (
    <Sheet open={props.open} onClose={props.onClose} title={ow('pick')}>
      <View style={styles.pickSearch}>
        <Icon name="search" size={20} color={color.onSurfaceVariant} />
        <TextInput
          value={typed}
          onChangeText={setTyped}
          placeholder={ow('pickSearch')}
          placeholderTextColor={color.onSurfaceVariant}
          returnKeyType="search"
          style={styles.searchInput}
        />
      </View>
      {failure ? (
        <View style={{ marginHorizontal: 16 }}>
          <ErrorNote failure={failure} saving={false} />
        </View>
      ) : null}
      <FlatList
        data={products}
        keyExtractor={(product) => product.productId}
        style={{ maxHeight: 400 }}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={color.primary} style={{ paddingVertical: 24 }} />
          ) : failure ? undefined : (
            <T size={14} color={color.onSurfaceVariant} style={styles.pickNone}>
              {ow('pickNone')}
            </T>
          )
        }
        ListFooterComponent={
          more ? (
            <Btn
              tone="text"
              small
              label={ow('more')}
              busy={loading}
              onPress={() => {
                load(products.length);
              }}
              style={{ alignSelf: 'center' }}
            />
          ) : undefined
        }
        renderItem={({ item }) => {
          const holder =
            item.heldBy ?? item.designs.find((design) => design.heldBy !== null)?.heldBy ?? null;
          const whole = isWhole(picks, item.productId);
          const some = designsPicked(picks, item.productId);
          const line = holder
            ? ow('heldBy', { name: holder.name })
            : some > 0 && !whole
              ? ow('designsPicked', { n: some })
              : item.price
                ? item.price.low === item.price.high
                  ? taka(item.price.low)
                  : `${taka(item.price.low)}–${taka(item.price.high).replace('৳', '')}`
                : '';
          return (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: whole || some > 0, disabled: holder !== null }}
              disabled={holder !== null}
              onPress={() => {
                setPicks((now) => toggleProduct(now, item.productId));
              }}
              style={[styles.pickRow, holder ? styles.dim : null]}
            >
              <CheckBox on={whole || some > 0} />
              <Thumb uri={item.image?.urls.thumbnail} size={44} radius={10} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight={500} lines={1}>
                  {item.name}
                </T>
                {line !== '' ? (
                  <T size={12.5} color={holder ? color.error : color.onSurfaceVariant} lines={1}>
                    {line}
                  </T>
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />
      <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
        <Btn
          label={count === 0 ? ow('done') : ow('addN', { n: count })}
          onPress={() => {
            props.onDone(picks);
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  segs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 20,
    overflow: 'hidden',
  },
  seg: { flex: 1, alignItems: 'center', paddingVertical: 9 },
  segOn: { backgroundColor: color.secondaryContainer },
  dim: { opacity: 0.45 },
  row: {
    minHeight: 56,
    paddingVertical: 6,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  pickSearch: {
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
  },
  pickNone: { textAlign: 'center', paddingVertical: 24, paddingHorizontal: 32 },
});
