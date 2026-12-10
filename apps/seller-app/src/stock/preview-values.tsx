import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { VariantAttribute } from '../catalogue/model';
import { HubContext, type Hub } from '../hub/hub-context';
import type { HubApi } from '../hub/hub-api';
import { color } from '../ui/theme';
import type { StockCheckSummary, StockProduct, StockVariant } from './model';
import { countLinesOf, leadText, type CountDraft } from './rules';
import { CountBody } from './screens/count';
import { CountsBody } from './screens/counts';
import { AddStockSheet, WriteOffSheet } from './screens/sheets';
import { StockBody } from './screens/stock';

const nothing = (): void => undefined;

/** The sketch's moment: 10:42 in Dhaka on 3 December. */
const NOW = new Date('2026-12-03T04:42:00.000Z');

/** No server in a preview: every read waits forever, so a sheet shows what its preset gives it. */
const API = new Proxy(
  {},
  {
    get: () => () => new Promise<never>(() => undefined),
  },
) as HubApi;

const HUB: Hub = {
  api: API,
  catalogue: API as unknown as Hub['catalogue'],
  stock: API as unknown as Hub['stock'],
  offers: API as unknown as Hub['offers'],
  people: API as unknown as Hub['people'],
  billing: API as unknown as Hub['billing'],
  account: API as unknown as Hub['account'],
  notices: null,
  reloadMe: () => Promise.resolve(null),
  slug: 'megh-fashion',
  me: null,
  viewer: { isOwner: true, permissions: [] },
  home: null,
  reloadHome: nothing,
  toast: nothing,
};

/** Attributes with the sketch's option names: each [attribute, [ids, values]]. */
function splits(...attributes: [string, [string, string][]][]): VariantAttribute[] {
  return attributes.map(([name, options]) => ({
    attributeId: name,
    name,
    dataType: 'enum_single',
    options: options.map(([id, value]) => ({ id, value })),
  }));
}

/** A variant row: its options, on hand (all of it sellable), its state, its cost. */
function variant(
  id: string,
  optionIds: string[],
  onHand: number,
  state: StockVariant['state'] = 'in',
  avgCost: string | null = null,
): StockVariant {
  return {
    variantId: id,
    optionIds,
    retired: false,
    onHand: String(onHand),
    reserved: '0',
    available: String(onHand),
    missingSerials: null,
    incoming: '0',
    state,
    avgCost,
  };
}

function product(
  id: string,
  name: string,
  state: StockProduct['state'],
  variants: StockVariant[],
  attributes: VariantAttribute[],
  extra: Partial<StockProduct> = {},
): StockProduct {
  return {
    productId: id,
    stockUnit: 'piece',
    stockTracking: 'tracked',
    state,
    shared: null,
    variants,
    combo: null,
    name,
    active: true,
    batchTracked: false,
    batchesOnCount: false,
    serialTracked: false,
    serialFormat: 'any',
    splits: attributes,
    image: null,
    ...extra,
  };
}

const SIZES: [string, string][] = [
  ['s', 'S'],
  ['m', 'M'],
  ['l', 'L'],
  ['xl', 'XL'],
];

/** The sketch's D-19 rows: পোলো শার্ট out, পাঞ্জাবি's XL low, the kurti's six and the shirt's four in. */
const PANJABI = product(
  'panjabi',
  'পাঞ্জাবি',
  'low',
  [variant('pj-l', ['ow', 'l'], 3), variant('pj-xl', ['ow', 'xl'], 1, 'low', '1100')],
  splits(['Design', [['ow', 'অফ-হোয়াইট']]], ['Size', SIZES]),
);
const KURTI_SPLITS = splits(
  [
    'Design',
    [
      ['white', 'সাদা'],
      ['pink', 'গোলাপি'],
    ],
  ],
  ['Size', SIZES],
);
const KURTI = product(
  'kurti',
  'চিকনকারি কুর্তি',
  'in',
  [
    variant('k-wm', ['white', 'm'], 5),
    variant('k-wl', ['white', 'l'], 1),
    variant('k-wxl', ['white', 'xl'], 2),
    variant('k-pm', ['pink', 'm'], 2),
    variant('k-pl', ['pink', 'l'], 2),
    variant('k-pxl', ['pink', 'xl'], 2),
  ],
  KURTI_SPLITS,
);
const POLO = product(
  'polo',
  'পোলো শার্ট',
  'out',
  [variant('polo-rl', ['red', 'l'], 0, 'out')],
  splits(['Design', [['red', 'লাল']]], ['Size', SIZES]),
);
const ROWS: StockProduct[] = [
  POLO,
  PANJABI,
  KURTI,
  product(
    'palm',
    'পাম প্রিন্ট শার্ট',
    'in',
    [
      variant('pm-m', ['palm', 'm'], 2),
      variant('pm-l', ['palm', 'l'], 3),
      variant('pm-xl', ['palm', 'xl'], 2),
      variant('pm-s', ['palm', 's'], 2),
    ],
    splits(['Design', [['palm', 'পাম']]], ['Size', SIZES]),
  ),
];

/** D-20's সুতি শাড়ি: not counted yet, two designs in one free size. */
const SAREE = product(
  'saree',
  'সুতি শাড়ি',
  'in',
  [variant('sr-blue', ['blue', 'free'], 0), variant('sr-maroon', ['maroon', 'free'], 0)],
  splits(
    [
      'Design',
      [
        ['blue', 'নীল'],
        ['maroon', 'মেরুন'],
      ],
    ],
    ['Size', [['free', 'ফ্রি সাইজ']]],
  ),
  { stockTracking: 'not_tracked' },
);

/** D-21's অ্যালোভেরা জেল: kept in batches, one variant. */
const GEL = product('gel', 'অ্যালোভেরা জেল', 'in', [variant('gel-v', [], 12)], [], {
  batchTracked: true,
});

/** D-22's Redmi Note 13: by IMEI, 3 held. */
const REDMI = product('redmi', 'Redmi Note 13', 'in', [variant('redmi-v', [], 3)], [], {
  serialTracked: true,
  serialFormat: 'imei',
});

/** Below the tab bar the sketch draws, which the preview leaves out (the tabs are React Navigation's). */
function AboveTabs(props: { children: React.ReactNode }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color.surface, paddingBottom: 76 + insets.bottom }}>
      {props.children}
    </View>
  );
}

/** D-19 with the sketch's values (86 pieces worth ৳61,920; four rows). */
function StockList(props: { sheet?: React.ReactNode }): React.JSX.Element {
  return (
    <AboveTabs>
      <StockBody
        rows={ROWS}
        lead={leadText({ value: '61920', units: [{ unit: 'piece', quantity: '86' }] })}
        loading={false}
        failed={null}
        segment="all"
        typed=""
        searching={false}
        batches
        manage
        short={[]}
        onTyped={nothing}
        onSearch={nothing}
        onFilter={nothing}
        onMore={nothing}
        onRefresh={nothing}
        onOpen={nothing}
        onHub={nothing}
        onCounts={nothing}
        onWeb={nothing}
        onAdd={nothing}
        sheets={props.sheet}
      />
    </AboveTabs>
  );
}

/** D-23's lines as drawn: the kurti's white M and L, the panjabi's XL counted one short, the polo's L. */
const COUNT_PRODUCTS: StockProduct[] = [
  product(
    'kurti',
    'চিকনকারি কুর্তি',
    'in',
    [variant('k-wm', ['white', 'm'], 5), variant('k-wl', ['white', 'l'], 1)],
    KURTI_SPLITS,
  ),
  product('panjabi', 'পাঞ্জাবি', 'low', [variant('pj-xl', ['ow', 'xl'], 1, 'low')], PANJABI.splits),
  POLO,
];

/** G-39's counts: the whole shop's on 5 December (3 changed), the panjabis' on 20 November, শাড়ি's running. */
const CHECKS: StockCheckSummary[] = [
  {
    id: 'c2',
    number: 2,
    note: 'পুরো শপ',
    actor: null,
    createdAt: '2026-12-05T05:00:00.000Z',
    totals: { lines: 48, changed: 3 },
  },
  {
    id: 'c1',
    number: 1,
    note: 'পাঞ্জাবি',
    actor: null,
    createdAt: '2026-11-20T05:00:00.000Z',
    totals: { lines: 9, changed: 0 },
  },
];
const DRAFT: CountDraft = {
  scope: { kind: 'category', id: 'saree', name: 'শাড়ি' },
  counted: Object.fromEntries(Array.from({ length: 7 }, (_, index) => [`v${String(index)}/`, 1])),
  named: {},
  note: '',
  startedAt: '2026-12-03T03:30:00.000Z',
  lines: 12,
};

/** The stock's screens with the sketch's own values, nothing from a server (apps/seller-app/compare). */
export function StockPreview(props: {
  id: 'D-19' | 'D-20' | 'D-21' | 'D-22' | 'D-23' | 'D-25' | 'G-39';
}): React.JSX.Element {
  let screen: React.JSX.Element;
  switch (props.id) {
    case 'D-19':
      screen = <StockList />;
      break;
    case 'D-20':
      screen = (
        <StockList
          sheet={
            <AddStockSheet
              open
              product={SAREE}
              variantId={null}
              onClose={nothing}
              onDone={nothing}
              look={{ draft: { quantities: { 'sr-blue': 10, 'sr-maroon': 6 }, cost: '1,600' } }}
            />
          }
        />
      );
      break;
    case 'D-21':
      screen = (
        <StockList
          sheet={
            <AddStockSheet
              open
              product={GEL}
              variantId="gel-v"
              onClose={nothing}
              onDone={nothing}
              look={{
                draft: {
                  quantities: { 'gel-v': 24 },
                  batchCode: 'AV-2611',
                  expiresOn: '2027-06-30',
                },
                expiryFocused: true,
              }}
            />
          }
        />
      );
      break;
    case 'D-22':
      screen = (
        <StockList
          sheet={
            <AddStockSheet
              open
              product={REDMI}
              variantId="redmi-v"
              onClose={nothing}
              onDone={nothing}
              look={{
                draft: { serials: ['356938035643809', '356938035643817'] },
                typed: '356938035643833',
              }}
            />
          }
        />
      );
      break;
    case 'D-25':
      screen = (
        <StockList
          sheet={
            <WriteOffSheet
              open
              product={PANJABI}
              variantId="pj-xl"
              onClose={nothing}
              onDone={nothing}
              look={{ reason: 'wDamaged', quantity: 1, note: 'বৃষ্টিতে ভিজে গেছে' }}
            />
          }
        />
      );
      break;
    case 'D-23':
      screen = (
        <CountBody
          lines={COUNT_PRODUCTS.flatMap((each) => countLinesOf(each))}
          counted={{ 'k-wm/': 5, 'k-wl/': 1, 'pj-xl/': 0, 'polo-rl/': 0 }}
          named={{}}
          note=""
          loading={false}
          loadFailed={null}
          picked
          failed={null}
          busy={false}
          onBack={nothing}
          onMenu={nothing}
          onPick={nothing}
          onRetry={nothing}
          onCount={nothing}
          onName={nothing}
          onNote={nothing}
          onSave={nothing}
        />
      );
      break;
    case 'G-39':
      screen = (
        <CountsBody
          checks={CHECKS}
          draft={DRAFT}
          now={NOW}
          loading={false}
          failed={null}
          more={false}
          manage
          onBack={nothing}
          onRetry={nothing}
          onMore={nothing}
          onOpen={nothing}
          onCount={nothing}
          onNew={nothing}
        />
      );
      break;
  }
  return <HubContext.Provider value={HUB}>{screen}</HubContext.Provider>;
}
