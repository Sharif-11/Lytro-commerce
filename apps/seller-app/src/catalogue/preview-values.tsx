import { View } from 'react-native';
import { canBuy } from '../config';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SwatchPick } from '@lytronix/validators/common';
import { unitWord } from '../stock/words';
import { color } from '../ui/theme';
import type { ProductDetail, ProductStock, ProductSummary } from './model';
import { NO_FILTER, NEW_PRODUCT, type ProductForm } from './rules';
import { CameraBody, GreyShot } from './screens/camera';
import { DescriptionSheet, ItemsPage, MorePage, PolicySheet } from './screens/form-more';
import { ColourSheet, OptionSheet, PictureSheet, SizeColourSheet } from './screens/form-options';
import { ProductBody } from './screens/product';
import { FormBody, NamesSheet, PhotoSheet, type FormView } from './screens/product-form';
import { ProductsBody } from './screens/products';
import { cw } from './words';

const NO_SWATCH: SwatchPick = { kind: 'none' };

const nothing = (): void => undefined;

/** The sketch's five rows (its `PR`), photos drawn as grey tiles. */
const ROWS: ProductSummary[] = (
  [
    ['চিকনকারি কুর্তি', '1250', 'in', 'tracked', '12', 3],
    ['সুতি শাড়ি', '2450', 'in', 'not_tracked', null, 2],
    ['পাঞ্জাবি', '1850', 'low', 'tracked', '4', 2],
    ['পোলো শার্ট', '650', 'out', 'tracked', '0', 1],
    ['পাম প্রিন্ট শার্ট', '980', 'in', 'tracked', '9', 1],
  ] as const
).map(([name, price, state, tracking, available, designs], index) => ({
  id: `p${String(index)}`,
  kind: 'standard',
  name,
  basePrice: price,
  minPrice: price,
  maxPrice: price,
  active: true,
  stockState: state,
  primaryCategoryId: null,
  variantCount: designs,
  designCount: designs,
  stockTracking: tracking,
  available,
  image: null,
}));

/** Below the tab bar the sketch draws, which the preview leaves out (the tabs are React Navigation's). */
function AboveTabs(props: { children: React.ReactNode }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color.surface, paddingBottom: 76 + insets.bottom }}>
      {props.children}
    </View>
  );
}

/** D-01 with the sketch's values (24 products, its five rows). */
export function ProductsPreview(): React.JSX.Element {
  return (
    <AboveTabs>
      <ProductsBody
        rows={ROWS}
        page={{
          page: 1,
          pages: 2,
          total: 24,
          counts: { total: 24, active: 24, low: 1, out: 1, archived: 0 },
          productLimit: null,
        }}
        loading={false}
        failed={null}
        filter={NO_FILTER}
        typed=""
        searching={false}
        manage
        onTyped={nothing}
        onSearch={nothing}
        onFilter={nothing}
        onMore={nothing}
        onRefresh={nothing}
        onOpen={nothing}
        onShare={nothing}
        onHub={nothing}
        onAdd={nothing}
      />
    </AboveTabs>
  );
}

const WHITE = 'd-white';
const PINK = 'd-pink';
const SIZES = [
  ['s-m', 'M'],
  ['s-l', 'L'],
  ['s-xl', 'XL'],
] as const;

/** The sketch's চিকনকারি কুর্তি: two designs × M, L, XL, four photos. */
const KURTI: ProductDetail = {
  id: 'kurti',
  kind: 'standard',
  parts: [],
  name: 'চিকনকারি কুর্তি',
  description: null,
  basePrice: '1250.00',
  stockUnit: 'piece',
  stockTracking: 'tracked',
  batchTracked: false,
  serialTracked: false,
  sharedStock: false,
  weightKg: null,
  modifierGroups: [],
  paymentPolicy: null,
  advanceAmount: null,
  sizeChart: null,
  deliveryZoneIds: [],
  active: true,
  archived: false,
  categoryIds: [],
  primaryCategoryId: null,
  stockState: 'in',
  variantAttributes: [
    {
      attributeId: 'design',
      name: 'Design',
      dataType: 'enum_single',
      options: [
        { id: WHITE, value: 'সাদা' },
        { id: PINK, value: 'গোলাপি' },
      ],
    },
    {
      attributeId: 'size',
      name: 'Size',
      dataType: 'enum_single',
      options: SIZES.map(([id, value]) => ({ id, value })),
    },
  ],
  variants: [WHITE, PINK].flatMap((design) =>
    SIZES.map(([size]) => ({
      id: `${design}-${size}`,
      optionIds: [design, size],
      sku: null,
      barcode: null,
      price: null,
      effectivePrice: '1250.00',
      weightKg: null,
      deliveryCharge: null,
      deliveryMode: null,
      packAmount: null,
      active: true,
      stockState: 'in' as const,
    })),
  ),
  images: [],
  designs: [],
  nextDesignNumber: 3,
  hasOrders: true,
  video: null,
};

const HELD: Record<string, [number, 'in' | 'low' | 'out']> = {
  [`${WHITE}-s-m`]: [5, 'in'],
  [`${WHITE}-s-l`]: [1, 'low'],
  [`${WHITE}-s-xl`]: [0, 'out'],
  [`${PINK}-s-m`]: [4, 'in'],
  [`${PINK}-s-l`]: [2, 'in'],
  [`${PINK}-s-xl`]: [0, 'out'],
};

const KURTI_STOCK: ProductStock = {
  productId: 'kurti',
  stockTracking: 'tracked',
  state: 'in',
  shared: null,
  // 12 can sell, 2 wait to ship, 14 on hand (the sketch's line), spread over the six.
  variants: KURTI.variants.map((variant) => {
    const [available, state] = HELD[variant.id] ?? [0, 'out'];
    const waiting = variant.id === `${WHITE}-s-m` ? 2 : 0;
    return {
      variantId: variant.id,
      optionIds: variant.optionIds,
      retired: false,
      onHand: String(available + waiting),
      reserved: String(waiting),
      available: String(available),
      state,
    };
  }),
};

/** D-04 with the sketch's values. */
export function ProductPreview(): React.JSX.Element {
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <ProductBody
        product={KURTI}
        stock={KURTI_STOCK}
        sales={{
          totals: { orders: 16, units: [{ unit: 'piece', quantity: '18' }], revenue: '22500' },
        }}
        manage
        photoCount={4}
        onBack={nothing}
        onShare={nothing}
        onMore={nothing}
        onSales={nothing}
        onAddStock={nothing}
        onEdit={nothing}
      />
    </View>
  );
}

/** D-06 with three shots, the viewfinder and the shots drawn grey. */
export function CameraPreview(): React.JSX.Element {
  return (
    <CameraBody
      viewfinder={<View style={{ flex: 1, backgroundColor: color.surfaceContainer }} />}
      shots={[1, 2, 3].map((n) => ({ uri: String(n), mime: 'image/jpeg' }))}
      torch={false}
      thumbs={() => <GreyShot />}
      onClose={nothing}
      onTorch={nothing}
      onShutter={nothing}
      onGallery={nothing}
      onFlip={nothing}
      onDrop={nothing}
      onNext={nothing}
    />
  );
}

/** The product form v2's sample (the sketch's PF screens): হিজাব সেট – জর্জেট at ৳850. */
const HIJAB = 'হিজাব সেট – জর্জেট';
const HIJAB_TEXT = 'নরম জর্জেট, ২.৫ গজ। নিকাব আলাদা নিতে পারবেন।';
/** PF-08's add-ons, each with its picture (drawn as a grey tile, as the previews draw every photo). */
const ADD_ONS = [
  { name: 'নিকাব', price: '150', imageId: 'addon-1' },
  { name: 'পিন সেট', price: '60', imageId: 'addon-2' },
];
const ADD_ONS_LINE = ADD_ONS.map(
  (addOn) => `${addOn.name} ${cw('plusPrice', { n: addOn.price })}`,
).join(' · ');
const BLACK: SwatchPick = { kind: 'colour', hex: '#1D1D1D' };
const MAROON: SwatchPick = { kind: 'colour', hex: '#7A1F2B' };

/** PF-01: two photos and a video, each photo its own design, nothing grouped or named. */
export const SHORT_VIEW: FormView = {
  title: cw('newProduct'),
  sourceLine: null,
  priceFirst: false,
  grouped: false,
  designCount: 2,
  tiles: [
    { kind: 'photo', id: 'p1', uri: null, text: '', sub: '' },
    { kind: 'photo', id: 'p2', uri: null, text: '', sub: '' },
    { kind: 'video', id: 'v1', uri: null, text: '', sub: '' },
  ],
  addIcon: 'camera',
  priceNote: false,
  description: '',
  options: { title: cw('sizeColour'), rows: [], adds: ['size', 'colour', 'other'], items: null },
  rows: {
    category: cw('uncategorized'),
    policy: `${cw('policyShop')} · ${cw('policyNone')}`,
    rule: { text: cw('qdUnset'), set: false },
    more: cw('moreSub'),
  },
  problems: {},
  storageFull: null,
  saving: false,
  focus: 'price',
};

/** PF-02: three designs (named), sizes and colours, 18 items, two priced differently, the add-ons. */
export const FULL_VIEW: FormView = {
  ...SHORT_VIEW,
  grouped: true,
  designCount: 3,
  tiles: (
    [
      ['গোলাপি', 2],
      ['নীল', 3],
      ['সবুজ', 1],
    ] as const
  ).map(([text, n]) => ({
    kind: 'design',
    id: text,
    uri: null,
    text,
    sub: cw('photoCount', { n }),
  })),
  priceNote: true,
  description: HIJAB_TEXT,
  options: {
    title: cw('sizeColour'),
    rows: [
      {
        attributeId: 'size',
        chips: ['M', 'L', 'XL'].map((value) => ({ value, pick: NO_SWATCH, image: null })),
      },
      {
        attributeId: 'colour',
        chips: [
          { value: 'কালো', pick: BLACK, image: null },
          { value: 'মেরুন', pick: MAROON, image: null },
        ],
      },
    ],
    adds: [],
    items: `${cw('itemsMade', {
      parts: [
        cw('partDesigns', { n: 3 }),
        cw('partSizes', { n: 3 }),
        cw('partColours', { n: 2 }),
      ].join(' × '),
      n: 18,
    })} · ${cw('pricesDiffer', { n: 2 })}`,
  },
  rows: {
    category: 'হিজাব',
    policy: cw('policyDelivery'),
    rule: { text: cw('qdUnset'), set: false },
    more: cw('addOnsLine', { list: ADD_ONS_LINE }),
  },
  focus: null,
};

/** The form's photos as designs, for the sheets over it (PF-03, PF-13). */
function designsForm(names: readonly string[]): ProductForm {
  const imageIds = names.map((_, at) => `p${String(at + 1)}`);
  return {
    ...NEW_PRODUCT,
    name: HIJAB,
    price: '850',
    imageIds,
    photoDesigns: Object.fromEntries(imageIds.map((id, at) => [id, `d${String(at + 1)}`])),
    designs: names.map((name, at) => ({ key: `d${String(at + 1)}`, id: null, number: null, name })),
  };
}

/** PF-01 and PF-02 (and D-07, the form they replace), with the sketch's values. */
export function FormPreview(props: {
  full?: boolean;
  storageFull?: boolean;
  /** OQ-P4: a saved product being changed ("প্রোডাক্ট এডিট"). */
  edit?: boolean;
}): React.JSX.Element {
  const shown = props.full ? FULL_VIEW : SHORT_VIEW;
  const view = props.edit === true ? { ...shown, title: cw('editProduct') } : shown;
  return (
    <FormFrame
      view={
        props.storageFull === true
          ? // PL-14 (D-38 over PF-01): 5 GB of 5 GB, the photo not uploaded.
            {
              ...view,
              storageFull: {
                line: cw(canBuy() ? 'storageLine' : 'storagePlay', { used: '5 GB', limit: '5 GB' }),
                addons: true,
              },
            }
          : view
      }
      name={HIJAB}
      price="850"
    />
  );
}

/** SH-15: three photos shared from the gallery, each a design, the price asked first. */
export function SharedPreview(): React.JSX.Element {
  const view: FormView = {
    ...SHORT_VIEW,
    sourceLine: cw('sharedPhotos', { n: 3 }),
    priceFirst: true,
    designCount: 3,
    tiles: [1, 2, 3].map((n) => ({ kind: 'photo', id: String(n), uri: null, text: '', sub: '' })),
    addIcon: 'add',
  };
  return <FormFrame view={view} name="" price="" />;
}

/** The sheets and pages over the form (PF-03…PF-13), each as the sketch draws it. */
export function FormSheetPreview(props: {
  id:
    | 'PF-03'
    | 'PF-04'
    | 'PF-05'
    | 'PF-06'
    | 'PF-07'
    | 'PF-08'
    | 'PF-09'
    | 'PF-10'
    | 'PF-11'
    | 'PF-12'
    | 'PF-13';
}): React.JSX.Element {
  const short = <FormFrame view={SHORT_VIEW} name={HIJAB} price="850" />;
  const more = (preview?: boolean) => (
    <MorePage
      open
      view={{
        stock: cw('stockUnset'),
        addOns: ADD_ONS_LINE,
        zones: cw('zonesCountry'),
        chart: cw('chartUnset'),
        unit: unitWord('piece'),
        cost: cw('costUnset'),
        sku: cw('skuAuto'),
        weight: cw('weightUnset'),
        active: true,
      }}
      addOns={ADD_ONS}
      thumbs={new Map()}
      photos={[]}
      onNewPicture={() => Promise.resolve(null)}
      stockBox=""
      unit="piece"
      cost=""
      weight=""
      skus={[]}
      stockError={undefined}
      onClose={nothing}
      onStockRow={() => null}
      onStockBox={nothing}
      onAddOns={nothing}
      onZones={nothing}
      onChart={nothing}
      onUnit={nothing}
      onCost={nothing}
      onSkus={nothing}
      onWeight={nothing}
      onActive={nothing}
      {...(preview ? { preview: { addOns: { name: 'আন্ডারক্যাপ', price: '' } } } : {})}
    />
  );
  switch (props.id) {
    case 'PF-03': {
      const form = designsForm(['', '']);
      return (
        <>
          {short}
          <PhotoSheet
            open
            photoId="p2"
            group={[]}
            thumbs={new Map()}
            form={form}
            mayDesign
            initialChoice={{ kind: 'same', key: 'd1' }}
            onClose={nothing}
            onChoose={nothing}
            onRemove={nothing}
          />
        </>
      );
    }
    case 'PF-04':
      return (
        <>
          {short}
          <SizeColourSheet
            open
            draft={{
              sizes: ['M', 'L', 'XL'],
              extraSizes: [],
              colours: [
                { value: 'কালো', pick: BLACK, image: null },
                { value: 'মেরুন', pick: MAROON, image: null },
                { value: 'সাদা', pick: { kind: 'colour', hex: '#FFFFFF' }, image: null },
                { value: 'নীল', pick: { kind: 'colour', hex: '#2F5FB3' }, image: null },
              ],
              chosenColours: ['কালো', 'মেরুন'],
            }}
            sizes={['S', 'M', 'L', 'XL', 'XXL']}
            parts={{ photos: 2, others: [] }}
            video
            colours
            canOther
            busy={false}
            onDraft={nothing}
            onOtherColour={nothing}
            onOtherOption={nothing}
            onClose={nothing}
            onDone={nothing}
          />
        </>
      );
    case 'PF-05':
      return (
        <>
          {short}
          <OptionSheet
            open
            draft={{
              attributeId: null,
              name: 'কাপড়',
              values: ['জর্জেট', 'শিফন', 'কটন'],
              pictures: false,
            }}
            busy={false}
            onDraft={nothing}
            onClose={nothing}
            onDone={nothing}
          />
        </>
      );
    case 'PF-06': {
      const row = (label: string, price: string, stock: string) => ({
        optionIds: [label],
        label,
        price,
        stock,
        differs: price !== '850',
        canSell: null,
      });
      return (
        <ItemsPage
          open
          count={18}
          price="850"
          groups={[
            {
              key: 'd1',
              cover: null,
              name: 'গোলাপি',
              rows: [
                row('M · কালো', '850', '5'),
                row('M · মেরুন', '850', '4'),
                row('L · কালো', '850', '6'),
                row('XL · কালো', '950', '2'),
              ],
            },
            {
              key: 'd2',
              cover: null,
              name: 'নীল',
              rows: [row('M · কালো', '850', ''), row('XL · মেরুন', '950', '')],
            },
          ]}
          saved={false}
          error={undefined}
          onClose={nothing}
          onPrice={nothing}
          onStock={nothing}
          onEvery={nothing}
        />
      );
    }
    case 'PF-07':
      return more();
    case 'PF-08':
      return more(true);
    case 'PF-09':
      return (
        <>
          {short}
          <ColourSheet
            open
            draft={{ name: 'মেরুন', mode: 'colour', hex: '#7A1F2B', picture: null }}
            photos={[]}
            uploading={false}
            onDraft={nothing}
            onShade={nothing}
            onNewPicture={nothing}
            onClose={nothing}
            onAdd={nothing}
          />
        </>
      );
    case 'PF-10':
      return (
        <>
          {short}
          <PictureSheet
            open
            title="কাপড়"
            values={[
              { id: 'o1', value: 'জর্জেট', picture: { id: 'p1', uri: null } },
              { id: 'o2', value: 'শিফন', picture: { id: 'p2', uri: null } },
              { id: 'o3', value: 'কটন', picture: null },
            ]}
            photos={[1, 2, 3, 4].map((n) => ({ id: `p${String(n)}`, uri: null }))}
            uploading={false}
            busy={false}
            onValues={nothing}
            onNewPicture={nothing}
            onClose={nothing}
            onDone={nothing}
          />
        </>
      );
    case 'PF-11':
      return (
        <>
          {short}
          <DescriptionSheet
            open
            value={
              'নরম জর্জেট, ২.৫ গজ লম্বা।\nরং ঠিক ছবির মতো, ধুলে রং যায় না।\nনিকাব আলাদা নিতে পারবেন (অ্যাড-অন)।'
            }
            name={HIJAB}
            cover={null}
            noKeyboard
            onClose={nothing}
            onDone={nothing}
          />
        </>
      );
    case 'PF-12':
      return (
        <>
          {short}
          <PolicySheet
            open
            policy={null}
            advance=""
            shop={{ defaultPaymentPolicy: 'none', defaultAdvanceAmount: null }}
            onClose={nothing}
            onDone={nothing}
          />
        </>
      );
    case 'PF-13':
      return (
        <>
          <FormFrame view={FULL_VIEW} name={HIJAB} price="850" />
          <NamesSheet
            open
            form={designsForm(['গোলাপি', 'নীল', ''])}
            thumbs={new Map()}
            onClose={nothing}
            onDone={nothing}
          />
        </>
      );
  }
}

function FormFrame(props: { view: FormView; name: string; price: string }): React.JSX.Element {
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <FormBody
        view={props.view}
        form={{ ...NEW_PRODUCT, name: props.name, price: props.price }}
        onBack={nothing}
        onMenu={nothing}
        onTile={nothing}
        onAdd={nothing}
        onName={nothing}
        onPrice={nothing}
        onNames={nothing}
        onDescription={nothing}
        onAddOption={nothing}
        onChangeOption={nothing}
        onItems={nothing}
        onRow={nothing}
        onSave={nothing}
        onAddons={nothing}
        onPhotos={nothing}
      />
    </View>
  );
}
