import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color } from '../ui/theme';
import type { OfferSummary } from './model';
import { footOf } from './rules';
import { OfferBody } from './screens/offer';
import { OffersBody } from './screens/offers';

const nothing = (): void => undefined;

/**
 * The sketch's four offers (its D-26), as the server can say them: no end date (an offer runs until it is ended), no
 * free delivery and no order counts, so each line is the web's -- how much off, how many products, since or ended.
 */
const OFFERS: OfferSummary[] = [
  {
    id: 'eid',
    name: 'ঈদ অফার 15%',
    slug: 'eid',
    state: 'running',
    cut: { kind: 'percent', amount: 15 },
    products: 14,
    designs: 0,
    startedAt: '2026-12-05T04:00:00.000Z',
    endedAt: null,
    createdAt: '2026-12-04T04:00:00.000Z',
  },
  {
    id: 'saree',
    name: 'শাড়িতে ৳200 ছাড়',
    slug: 'saree',
    state: 'running',
    cut: { kind: 'taka', amount: 200 },
    products: 6,
    designs: 0,
    startedAt: '2026-12-01T04:00:00.000Z',
    endedAt: null,
    createdAt: '2026-11-30T04:00:00.000Z',
  },
  {
    id: 'winter',
    name: 'শীতের সেল',
    slug: 'winter',
    state: 'waiting',
    cut: { kind: 'percent', amount: 20 },
    products: 14,
    designs: 0,
    startedAt: null,
    endedAt: null,
    createdAt: '2026-12-08T04:00:00.000Z',
  },
  {
    id: 'puja',
    name: 'পূজা অফার',
    slug: 'puja',
    state: 'ended',
    cut: { kind: 'percent', amount: 10 },
    products: 8,
    designs: 0,
    startedAt: '2026-10-10T04:00:00.000Z',
    endedAt: '2026-10-25T10:00:00.000Z',
    createdAt: '2026-10-09T04:00:00.000Z',
  },
];

/** Below the tab bar the sketch draws, which the preview leaves out (the tabs are React Navigation's). */
function AboveTabs(props: { children: React.ReactNode }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color.surface, paddingBottom: 76 + insets.bottom }}>
      {props.children}
    </View>
  );
}

/** The offers' screens with the sketch's values: D-26 the list, D-27 a new offer being typed. */
// QUANTITY-DISCOUNT-DESIGN QD-08: the list with times, a free delivery offer and one kept off the অফার page.
const QD_OFFERS: OfferSummary[] = [
  {
    id: 'eid',
    name: 'ঈদ অফার',
    slug: 'eid',
    state: 'running',
    cut: { kind: 'percent', amount: 15 },
    products: 22,
    designs: 0,
    startedAt: '2026-12-14T04:00:00.000Z',
    endedAt: null,
    createdAt: '2026-12-09T04:00:00.000Z',
    endsAt: '2026-12-31T17:59:00.000Z',
    inSaleList: true,
  },
  {
    id: 'free',
    name: 'ফ্রি ডেলিভারি',
    slug: 'free',
    state: 'running',
    cut: { kind: 'free_delivery', amount: 0 },
    products: 0,
    designs: 0,
    startedAt: '2026-12-12T04:00:00.000Z',
    endedAt: null,
    createdAt: '2026-12-12T04:00:00.000Z',
    minOrder: '2000.00',
    wholeShop: true,
    inSaleList: true,
  },
  {
    id: 'live',
    name: 'লাইভ অফার',
    slug: 'live',
    state: 'running',
    cut: { kind: 'percent', amount: 20 },
    products: 14,
    designs: 0,
    startedAt: '2026-12-10T12:00:00.000Z',
    endedAt: null,
    createdAt: '2026-12-10T12:00:00.000Z',
    inSaleList: false,
  },
  {
    id: 'winter',
    name: 'শীতের সেল',
    slug: 'winter',
    state: 'waiting',
    cut: { kind: 'taka', amount: 200 },
    products: 9,
    designs: 0,
    startedAt: null,
    endedAt: null,
    createdAt: '2026-12-14T08:00:00.000Z',
    startsAt: '2026-12-15T04:00:00.000Z',
    inSaleList: true,
  },
  {
    id: 'puja',
    name: 'পূজা অফার',
    slug: 'puja',
    state: 'ended',
    cut: { kind: 'percent', amount: 10 },
    products: 8,
    designs: 0,
    startedAt: '2026-10-20T04:00:00.000Z',
    endedAt: '2026-10-25T17:59:00.000Z',
    createdAt: '2026-10-19T04:00:00.000Z',
    inSaleList: true,
  },
];

const QD_DRAFT = {
  name: 'শীতের সেল',
  kind: 'percent' as const,
  amount: '15',
  picks: Array.from({ length: 22 }, (_, index) => ({
    productId: `p${String(index)}`,
    designId: null,
  })),
  startsAt: '2026-12-15T04:00:00.000Z',
  endsAt: '2026-12-31T17:59:00.000Z',
  inSaleList: true,
};

/** QD-08..QD-11 with the sketch's values. */
export function QdOffersPreview(props: {
  id: 'QD-08' | 'QD-09' | 'QD-10' | 'QD-11';
}): React.JSX.Element {
  if (props.id === 'QD-08')
    return (
      <AboveTabs>
        <OffersBody
          offers={QD_OFFERS}
          loading={false}
          failure={null}
          state="all"
          typed=""
          searching={false}
          onTyped={nothing}
          onSearch={nothing}
          onFilter={nothing}
          onHub={nothing}
          onOpen={nothing}
          onAdd={nothing}
          onRetry={nothing}
        />
      </AboveTabs>
    );
  const draft =
    props.id === 'QD-11'
      ? {
          name: 'ফ্রি ডেলিভারি',
          kind: 'free_delivery' as const,
          amount: '',
          picks: [],
          minOrder: '2000',
          wholeShop: true,
          inSaleList: true,
        }
      : QD_DRAFT;
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <OfferBody
        title="নতুন অফার"
        draft={draft}
        readOnly={false}
        live={false}
        ended={false}
        low={[]}
        held={[]}
        failure={null}
        busy={false}
        foot={footOf(null, 'startsAt' in draft)}
        startBlocked={false}
        onDraft={nothing}
        onPick={nothing}
        onAct={nothing}
        onBack={nothing}
        onMore={null}
        {...(props.id === 'QD-10'
          ? { openWhen: 'end' as const, today: new Date('2026-12-15T05:00:00.000Z') }
          : {})}
      />
    </View>
  );
}

export function OffersPreview(props: { id: 'D-26' | 'D-27' }): React.JSX.Element {
  if (props.id === 'D-26')
    return (
      <AboveTabs>
        <OffersBody
          offers={OFFERS}
          loading={false}
          failure={null}
          state="all"
          typed=""
          searching={false}
          onTyped={nothing}
          onSearch={nothing}
          onFilter={nothing}
          onHub={nothing}
          onOpen={nothing}
          onAdd={nothing}
          onRetry={nothing}
        />
      </AboveTabs>
    );
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <OfferBody
        title="নতুন অফার"
        draft={{
          name: 'শীতের সেল',
          kind: 'percent',
          amount: '20',
          picks: Array.from({ length: 14 }, (_, index) => ({
            productId: `p${String(index)}`,
            designId: null,
          })),
        }}
        readOnly={false}
        live={false}
        ended={false}
        low={[]}
        held={[]}
        failure={null}
        busy={false}
        foot={['startLater', 'start']}
        startBlocked={false}
        onDraft={nothing}
        onPick={nothing}
        onAct={nothing}
        onBack={nothing}
        onMore={null}
        focusLook
      />
    </View>
  );
}
