import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color } from '../ui/theme';
import type { ProductDetail, ProductStock, ProductSummary } from './model';
import { NO_FILTER, NEW_PRODUCT } from './rules';
import { CameraBody } from './screens/camera';
import { ProductBody } from './screens/product';
import { FormBody, formStyles, type FormView } from './screens/product-form';
import { ProductsBody } from './screens/products';
import { cw } from './words';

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
      thumbs={() => (
        <View
          style={[
            formStyles.tileBox,
            { width: 52, height: 52, borderRadius: 10, borderWidth: 2, borderColor: '#fff' },
          ]}
        />
      )}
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

const FORM_ROWS = {
  category: 'শাড়ি',
  zones: cw('zonesAllShop'),
  chart: cw('chartUses'),
  description: cw('descriptionSub'),
  stock: cw('stockSub'),
};

const SIZE_CHIPS = { free: true, chips: ['S', 'M', 'L'].map((value) => ({ value, on: false })) };

/** D-07 with the sketch's values: three named designs, সুতি শাড়ি at ৳2,450 being typed. */
export function FormPreview(): React.JSX.Element {
  const view: FormView = {
    title: cw('newProduct'),
    sourceLine: null,
    priceFirst: false,
    tiles: ['নীল', 'মেরুন', 'সবুজ'].map((text, index) => ({
      kind: 'photo',
      id: String(index),
      uri: null,
      text,
      sub: false,
    })),
    addIcon: 'camera',
    hint: cw('designsHint'),
    sizes: SIZE_CHIPS,
    rows: FORM_ROWS,
    problems: {},
    storageFull: null,
    saving: false,
    focus: 'price',
  };
  return <FormFrame view={view} name="সুতি শাড়ি" price="2,450" />;
}

/** SH-15: three photos shared from the gallery, each a design, the price asked first. */
export function SharedPreview(): React.JSX.Element {
  const view: FormView = {
    title: cw('newProduct'),
    sourceLine: cw('sharedPhotos', { n: 3 }),
    priceFirst: true,
    tiles: [1, 2, 3].map((n) => ({
      kind: 'photo',
      id: String(n),
      uri: null,
      text: `${cw('designWord')} ${String(n)}`,
      sub: false,
    })),
    addIcon: 'add',
    hint: cw('sharedHint'),
    sizes: SIZE_CHIPS,
    rows: FORM_ROWS,
    problems: {},
    storageFull: null,
    saving: false,
    focus: 'price',
  };
  return <FormFrame view={view} name="" price="" />;
}

function FormFrame(props: { view: FormView; name: string; price: string }): React.JSX.Element {
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <FormBody
        view={props.view}
        form={{ ...NEW_PRODUCT, name: props.name, price: props.price }}
        onBack={nothing}
        onMore={nothing}
        onTile={nothing}
        onAdd={nothing}
        onName={nothing}
        onPrice={nothing}
        onFreeSize={nothing}
        onSize={nothing}
        onOtherSize={nothing}
        onRow={nothing}
        onSave={nothing}
        onAddons={nothing}
        onPhotos={nothing}
      />
    </View>
  );
}
