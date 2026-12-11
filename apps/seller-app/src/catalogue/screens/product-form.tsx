import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  PRODUCT_IMAGES_MAX,
  SIZE_CHART_MAX_COLUMNS,
  SIZE_CHART_MAX_ROWS,
} from '@lytronix/validators/common';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { Field } from '../../hub/ui/field';
import { currentLanguage } from '../../i18n';
import { allows } from '../../hub/rules';
import {
  AppBar,
  Btn,
  Chip,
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
import { refusalOf } from '../catalogue-api';
import type {
  Attribute,
  CategorySummary,
  DeliverySettings,
  ProductDefaults,
  ProductDetail,
  ProductStock,
  UsedOption,
} from '../model';
import {
  BLANK_CHART,
  categoryChart,
  changedParts,
  countProblem,
  createBody,
  designLabels,
  formOf,
  mayHaveDesigns,
  NEW_PRODUCT,
  photoRoom,
  photosOf,
  problemsOf,
  settingsFrom,
  sharedForProduct,
  sizePrices,
  withChoice,
  withDesignSplit,
  withName,
  withoutPhoto,
  withPhotos,
  withSizePrice,
  withSizes,
  zoneNames,
  coversCountry,
  type ChartForm,
  type PhotoChoice,
  type ProductForm,
  type SharedItem,
} from '../rules';
import { Dialog, DialogButton, FootBar, OpenRow, sizeText, Switch } from '../ui';
import { stockProductOf } from '../../stock/rules';
import { AddStockSheet } from '../../stock/screens/sheets';
import { withUnit } from '../../stock/words';
import { cw } from '../words';

type Nav = NavigationProp<RootParams>;

/** Letter sizes on the card (the sketch's ফ্রি সাইজ, S, M, L, + অন্য) and in the sheet (D-10). */
const CARD_SIZES = ['S', 'M', 'L'];
const SHEET_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];

/** An upload under way, or one refused, as its tile shows it. */
interface Uploading {
  key: string;
  uri: string;
  mime: string;
  video: boolean;
  stage: 'waiting' | 'sending' | 'preparing' | 'refused';
  reason: string | null;
}

type SheetName =
  'photo' | 'names' | 'sizes' | 'category' | 'zones' | 'description' | 'stock' | 'more' | null;

/**
 * D-06…D-14, D-37, D-38, SH-15…SH-17: a new product from the camera's shots or shared photos (each a design), or a saved
 * one edited, in the web's short form (§7.50a): photos, name, price, sizes, then category, delivery zones, size chart,
 * description and stock as rows. One Save: a new product in one request; an edit part by part.
 */
export function ProductFormScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'ProductForm'>>();
  const params = route.params;
  const editing = params.id ?? null;
  const manage = allows(hub.viewer, 'products:manage');
  if (!manage) {
    // SH-17: staff without the permission: a clear refusal; what was shared is not kept.
    return (
      <NoPermission
        onOk={() => {
          navigation.goBack();
        }}
      />
    );
  }
  return (
    <FormLoader key={`${editing ?? 'new'}-${String(params.at ?? 0)}`} navigation={navigation} />
  );
}

function FormLoader(props: { navigation: Nav }): React.JSX.Element {
  const hub = useHub();
  const route = useRoute<RouteProp<RootParams, 'ProductForm'>>();
  const id = route.params.id ?? null;
  const product = useLoad(() => (id ? hub.catalogue.product(id) : Promise.resolve(null)), [id]);
  const stock = useLoad(
    () =>
      id && allows(hub.viewer, 'inventory:read') ? hub.catalogue.stock(id) : Promise.resolve(null),
    [id],
  );
  const categoryId = product.data?.primaryCategoryId ?? route.params.categoryId ?? null;
  const defaults = useLoad(() => hub.catalogue.defaults(categoryId), [categoryId]);
  const attributes = useLoad(() => hub.catalogue.attributes(), []);
  const categories = useLoad(() => hub.catalogue.categories(), []);
  const delivery = useLoad(() => hub.catalogue.delivery(), []);
  const ready = (id === null || product.data !== null) && defaults.data !== null;
  if (!ready) {
    return (
      <View style={styles.screen}>
        <AppBar
          title={id ? cw('editProduct') : cw('newProduct')}
          onBack={() => {
            props.navigation.goBack();
          }}
        />
        {product.error || defaults.error ? (
          <Note kind="err" icon="warn">
            {failureOf(product.error ?? defaults.error).text}
          </Note>
        ) : (
          <SkeletonRows rows={3} />
        )}
      </View>
    );
  }
  const holdsStock =
    stock.data !== null &&
    (Number(stock.data.shared?.onHand ?? 0) > 0 ||
      stock.data.variants.some((row) => !row.retired && Number(row.onHand ?? 0) > 0));
  return (
    <FormScreen
      navigation={props.navigation}
      product={product.data}
      holdsStock={holdsStock}
      stock={stock.data}
      onStock={stock.reload}
      canSell={
        stock.data
          ? stock.data.shared
            ? Number(stock.data.shared.available)
            : stock.data.variants.reduce((sum, row) => sum + Number(row.available), 0)
          : null
      }
      defaults={defaults.data as ProductDefaults}
      attributes={attributes.data ?? []}
      categories={categories.data ?? []}
      delivery={delivery.data}
      onCategories={categories.reload}
    />
  );
}

function FormScreen(props: {
  navigation: Nav;
  product: ProductDetail | null;
  holdsStock: boolean;
  /** C2: a saved product's stock, for the stock row's own add stock (D-20…D-22). */
  stock: ProductStock | null;
  onStock: () => void;
  canSell: number | null;
  defaults: ProductDefaults;
  attributes: readonly Attribute[];
  categories: readonly CategorySummary[];
  delivery: DeliverySettings | null;
  onCategories: () => void;
}): React.JSX.Element {
  const hub = useHub();
  const route = useRoute<RouteProp<RootParams, 'ProductForm'>>();
  const { product, defaults, navigation } = props;
  const word = cw('designWord');
  const designAttributeId = defaults.designAttributeId;
  const [saved] = useState<ProductForm>(() =>
    product ? formOf(product) : { ...NEW_PRODUCT, settings: settingsFrom(defaults) },
  );
  const [form, setForm] = useState<ProductForm>(saved);
  const [adding, setAdding] = useState(false);
  const [thumbs, setThumbs] = useState<Map<string, string>>(
    () =>
      new Map([
        ...(product?.images.map((image) => [image.id, image.urls.thumbnail] as const) ?? []),
        ...(product?.video ? [[product.video.id, product.video.urls.poster] as const] : []),
      ]),
  );
  const [uploads, setUploads] = useState<Uploading[]>([]);
  const [storageFull, setStorageFull] = useState<{ used: number; limit: number | null } | null>(
    null,
  );
  const [sheet, setSheet] = useState<SheetName>(null);
  const [photoAt, setPhotoAt] = useState<string | null>(null);
  const [chartOpen, setChartOpen] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const left = useRef(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const shared = route.params.from === 'share';
  const [source] = useState(() => sharedForProduct(route.params.photos ?? []));
  const sizeAttribute = props.attributes.find(
    (each) => each.name === 'Size' && each.scope === 'platform' && !each.retired,
  );
  const sizeSplit = form.splits.find((split) => split.attributeId === sizeAttribute?.id) ?? null;
  // §7.4b: sizes on the card for a clothing or shoes-and-bags shop, and for any product that has them.
  const sizesShown =
    sizeAttribute !== undefined &&
    (defaults.presetKey === 'clothing' ||
      defaults.presetKey === 'shoes_bags' ||
      sizeSplit !== null);
  const labels = designLabels(form.designs, form.nextDesignNumber, word);
  const mayDesign = (current: ProductForm): boolean =>
    mayHaveDesigns({
      combo: false,
      hasOrders: product?.hasOrders ?? false,
      designs: current.designs.length,
      splits: current.splits,
      designAttributeId,
    }) && !(current.designs.length === 0 && props.holdsStock);

  const change = (next: (current: ProductForm) => ProductForm): void => {
    setForm((current) => withDesignSplit(next(current), designAttributeId, word));
  };

  // D-37 (#471, ONBOARDING-FLOW-DESIGN §7.10): opening the add form takes the sample products away for good, once,
  // silently, as the web's does; never in a Lytro setup session.
  useEffect(() => {
    const tenant = hub.me?.tenant;
    if (product === null && tenant?.sampleProducts === true && hub.me?.setup == null)
      void hub.catalogue.removeSamples().catch(() => undefined);
  }, []);

  /** MED-03: each photo or video uploaded in turn (so they join in the order picked), then joined to the form. */
  function upload(items: readonly SharedItem[]): void {
    const made = items.map((item, index) => ({
      key: `u-${String(Date.now())}-${String(index)}`,
      uri: item.uri,
      mime: item.mime,
      video: item.mime.startsWith('video/'),
      stage: 'waiting' as const,
      reason: null,
    }));
    setUploads((before) => [...before, ...made]);
    for (const each of made) {
      queue.current = queue.current.then(async () => {
        const stage = (patch: Partial<Uploading>): void => {
          setUploads((before) =>
            before.map((up) => (up.key === each.key ? { ...up, ...patch } : up)),
          );
        };
        try {
          const media = await hub.catalogue.upload(
            each.uri,
            each.video ? 'product_video' : 'product_image',
            (now) => {
              stage({ stage: now });
            },
            each.mime,
          );
          const thumb = media.urls?.thumbnail;
          if (thumb) setThumbs((before) => new Map(before).set(media.id, thumb));
          setUploads((before) => before.filter((up) => up.key !== each.key));
          if (media.kind === 'video') {
            setForm((current) => ({ ...current, videoId: media.id }));
          } else {
            change((current) => withPhotos(current, [media.id], mayDesign(current)));
          }
        } catch (error) {
          const reason = refusalOf(error);
          if (reason === 'storage_full') {
            setUploads((before) => before.filter((up) => up.key !== each.key));
            void hub.catalogue.storage().then(
              (usage) => {
                setStorageFull({ used: usage.usedBytes, limit: usage.limitBytes });
              },
              () => {
                setStorageFull({ used: 0, limit: null });
              },
            );
          } else stage({ stage: 'refused', reason });
        }
      });
    }
  }

  // SH-15, SH-16, D-06: what the camera or a share brought, uploaded once; over the limit, a snackbar says so.
  useEffect(() => {
    const items = [...source.photos, ...(source.video ? [source.video] : [])];
    if (items.length > 0) upload(items);
    if (source.capped)
      hub.toast(
        cw(source.video ? 'sharedCapped' : 'sharedCappedNoVideo', { max: PRODUCT_IMAGES_MAX }),
        { label: cw('ok'), onPress: () => undefined },
      );
  }, []);

  const busyUploading = uploads.some((up) => up.stage !== 'refused');
  const dirty =
    busyUploading ||
    (product === null
      ? form.imageIds.length > 0 || form.name.trim() !== '' || form.price.trim() !== ''
      : changedParts(saved, form, labels, product.sharedStock).length > 0);

  // Leaving with something typed asks first (Part 13's `sh-leave`).
  useEffect(() => {
    const off = navigation.addListener('beforeRemove', (event) => {
      if (left.current || !dirty) return;
      event.preventDefault();
      setLeaving(true);
    });
    return off;
  }, [navigation, dirty]);

  const own = problemsOf(form);
  const stockBad = countProblem(form.stock.box, form.settings.stockUnit);
  const problems = {
    name: tried && own.name ? cw('errName') : undefined,
    price:
      tried && own.price ? cw(own.price === 'required' ? 'errPrice' : 'errNotAPrice') : undefined,
    variants: own.variants ? cw('errVariants') : undefined,
    stock:
      tried && own.stock
        ? cw('errStockGaps')
        : stockBad === 'negative'
          ? cw('errStockNegative')
          : stockBad === 'whole'
            ? cw('errStockWhole')
            : undefined,
  };

  function save(): void {
    setTried(true);
    if (Object.keys(own).length > 0 || stockBad !== null) return;
    if (busyUploading) {
      hub.toast(cw('uploadWait'));
      return;
    }
    setSaving(true);
    if (product === null) {
      hub.catalogue
        .create(createBody(form, labels))
        .then((made) => {
          left.current = true;
          hub.reloadHome();
          navigation.navigate('Tabs', {
            screen: 'shop',
            params: {
              saved: {
                id: made.id,
                name: made.name,
                price: made.basePrice,
                thumb: made.images[0]?.urls.thumbnail ?? null,
              },
              at: Date.now(),
            },
          });
        })
        .catch((error: unknown) => {
          hub.toast(failureOf(error).text);
        })
        .finally(() => {
          setSaving(false);
        });
      return;
    }
    const parts = changedParts(saved, form, labels, product.sharedStock);
    if (parts.length === 0) {
      left.current = true;
      navigation.goBack();
      return;
    }
    hub.catalogue
      .save(product.id, parts)
      .then((outcome) => {
        if (outcome.refused.length > 0) {
          hub.toast(cw('partsRefused', { why: failureOf(outcome.refused[0]?.error).text }));
          return;
        }
        left.current = true;
        hub.toast(cw('savedToast'));
        navigation.goBack();
      })
      .catch((error: unknown) => {
        hub.toast(failureOf(error).text);
      })
      .finally(() => {
        setSaving(false);
      });
  }

  // The camera again, or the gallery, from the dashed tile (asked on that tap).
  const addMore = (how: 'camera' | 'gallery'): void => {
    setSheet(null);
    const room = photoRoom(form);
    const picked =
      how === 'camera'
        ? ImagePicker.requestCameraPermissionsAsync().then((answer) =>
            answer.granted ? ImagePicker.launchCameraAsync({ quality: 0.85 }) : null,
          )
        : ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images', 'videos'],
            allowsMultipleSelection: true,
            selectionLimit: Math.max(1, room),
            quality: 0.9,
          });
    void picked.then((answer) => {
      if (!answer || answer.canceled) return;
      const items = sharedForProduct(
        answer.assets.map((asset) => ({
          uri: asset.uri,
          mime: asset.mimeType ?? (asset.type === 'video' ? 'video/mp4' : 'image/jpeg'),
        })),
      );
      upload([
        ...items.photos.slice(0, room),
        ...(items.video && !form.videoId ? [items.video] : []),
      ]);
    });
  };

  const category = props.categories.find((each) => each.id === form.primaryCategoryId);
  const chartFrom = categoryChart(form.primaryCategoryId, props.categories);
  const zones = zoneNames(form.deliveryZoneIds, props.delivery, currentLanguage());
  const stockSub =
    product !== null
      ? product.stockTracking === 'tracked' && props.canSell !== null
        ? cw('canSell', { n: withUnit(props.canSell, product.stockUnit) })
        : cw('untracked')
      : form.settings.batchTracked || form.settings.serialTracked
        ? cw('stockBatches')
        : form.stock.split && form.variants.length > 1
          ? form.variants.some((row) => row.openingStock.trim() !== '')
            ? cw('stockCounted', {
                n: form.variants.reduce((sum, row) => sum + (Number(row.openingStock) || 0), 0),
              })
            : cw('stockSub')
          : form.stock.box.trim() !== ''
            ? cw('stockCounted', { n: form.stock.box.trim() })
            : cw('stockSub');

  const view: FormView = {
    title: product ? cw('editProduct') : cw('newProduct'),
    sourceLine: shared
      ? source.videoCount > 0
        ? cw('sharedPhotosVideo', { n: source.photoCount, v: source.videoCount })
        : cw('sharedPhotos', { n: source.photoCount })
      : null,
    priceFirst: shared,
    tiles: [
      ...form.imageIds.map((photoId): Tile => {
        const key = form.photoDesigns[photoId] ?? null;
        const label = key === null ? '' : (labels.get(key) ?? '');
        const caption =
          key === null
            ? { text: cw('plainPhoto'), sub: true }
            : photosOf(form, key)[0] !== photoId
              ? { text: cw('photoOf', { design: label }), sub: true }
              : { text: label, sub: false };
        return { kind: 'photo', id: photoId, uri: thumbs.get(photoId) ?? null, ...caption };
      }),
      ...(form.videoId
        ? [
            {
              kind: 'video' as const,
              id: form.videoId,
              uri: thumbs.get(form.videoId) ?? null,
              text: cw('video'),
              sub: true,
            },
          ]
        : []),
      ...uploads.map((up): Tile => ({
        kind: 'upload',
        id: up.key,
        uri: up.uri,
        text:
          up.stage === 'refused'
            ? uploadWord(up.reason)
            : up.stage === 'preparing'
              ? cw('upPreparing')
              : '',
        sub: true,
        refused: up.stage === 'refused',
      })),
    ],
    addIcon: shared ? 'add' : 'camera',
    hint: shared ? cw('sharedHint') : cw('designsHint'),
    sizes: sizesShown
      ? {
          free: sizeSplit === null,
          chips: [
            ...CARD_SIZES,
            ...(sizeSplit?.options
              .map((option) => option.value)
              .filter((v) => !CARD_SIZES.includes(v)) ?? []),
          ].map((value) => ({
            value,
            on:
              sizeSplit?.options.some(
                (option) => option.value.toLowerCase() === value.toLowerCase(),
              ) ?? false,
          })),
        }
      : null,
    rows: {
      category: category
        ? form.categoryIds.length > 1
          ? cw('categoryMore', { name: category.name, more: form.categoryIds.length - 1 })
          : category.name
        : cw('uncategorized'),
      zones:
        form.deliveryZoneIds.length === 0
          ? cw(coversCountry(props.delivery) ? 'zonesCountry' : 'zonesAllShop')
          : cw('zonesSome', { zones: zones.join(', ') || String(form.deliveryZoneIds.length) }),
      chart: form.chart.own ? cw('chartOwn') : chartFrom ? cw('chartUses') : cw('chartNone'),
      description: form.description.trim() === '' ? cw('descriptionSub') : form.description.trim(),
      stock: stockSub,
    },
    problems,
    storageFull:
      storageFull === null
        ? null
        : {
            line: cw(allows(hub.viewer, 'payments:manage') ? 'storageLine' : 'storageOwner', {
              used: sizeText(storageFull.used),
              limit: sizeText(storageFull.limit ?? storageFull.used),
            }),
            addons: allows(hub.viewer, 'payments:manage'),
          },
    saving,
  };

  const sizeChoose = (value: string): void => {
    if (!sizeAttribute) return;
    const current = sizeSplit?.options ?? [];
    const on = current.find((option) => option.value.toLowerCase() === value.toLowerCase());
    if (on) {
      change((before) =>
        withSizes(
          before,
          sizeAttribute,
          current.filter((option) => option.id !== on.id),
        ),
      );
      return;
    }
    void resolveSizes(hub.catalogue, sizeAttribute, [value]).then(
      (made) => {
        change((before) =>
          withSizes(before, sizeAttribute, [
            ...(before.splits.find((split) => split.attributeId === sizeAttribute.id)?.options ??
              []),
            ...made,
          ]),
        );
      },
      (error: unknown) => {
        hub.toast(failureOf(error).text);
      },
    );
  };

  return (
    <View style={styles.screen}>
      <FormBody
        view={view}
        form={form}
        onBack={() => {
          navigation.goBack();
        }}
        onMore={() => {
          setSheet('more');
        }}
        onTile={(tile) => {
          if (tile.kind === 'photo') {
            setPhotoAt(tile.id);
            setSheet('photo');
          } else if (tile.kind === 'video') {
            setForm((current) => ({ ...current, videoId: null }));
          } else if (tile.refused) {
            setUploads((before) => before.filter((up) => up.key !== tile.id));
          }
        }}
        onAdd={() => {
          setSheet('more');
        }}
        onName={(name) => {
          setForm((current) => ({ ...current, name }));
        }}
        onPrice={(price) => {
          setForm((current) => ({ ...current, price }));
        }}
        onFreeSize={() => {
          if (sizeAttribute) change((before) => withSizes(before, sizeAttribute, []));
        }}
        onSize={sizeChoose}
        onOtherSize={() => {
          setSheet('sizes');
        }}
        onRow={(row) => {
          if (row === 'chart') setChartOpen(true);
          // C2: a saved product's stock is added in the stock page's own sheet (D-20…D-22).
          else if (row === 'stock' && product !== null) setAdding(true);
          else setSheet(row);
        }}
        onSave={save}
        onAddons={() => {
          navigation.navigate('Web', { path: `/${hub.slug}/addons` });
        }}
        onPhotos={() => {
          navigation.navigate('Web', { path: `/${hub.slug}/usage` });
        }}
      />
      <PhotoSheet
        open={sheet === 'photo'}
        photoId={photoAt}
        uri={photoAt ? (thumbs.get(photoAt) ?? null) : null}
        form={form}
        labels={labels}
        mayDesign={mayDesign(form) || form.designs.length > 0}
        onClose={() => {
          setSheet(null);
        }}
        onChoose={(choice) => {
          if (photoAt) change((before) => withChoice(before, photoAt, choice));
          setSheet(null);
        }}
        onRemove={() => {
          if (photoAt) change((before) => withoutPhoto(before, photoAt));
          setSheet(null);
        }}
      />
      <NamesSheet
        open={sheet === 'names'}
        form={form}
        labels={labels}
        thumbs={thumbs}
        onClose={() => {
          setSheet(null);
        }}
        onDone={(names) => {
          change((before) =>
            Object.entries(names).reduce(
              (state, [key, name]) => withName(state, key, name),
              before,
            ),
          );
          setSheet(null);
        }}
      />
      {sizeAttribute ? (
        <SizesSheet
          open={sheet === 'sizes'}
          form={form}
          attribute={sizeAttribute}
          designs={Math.max(1, form.designs.length)}
          onClose={() => {
            setSheet(null);
          }}
          onDone={(options, prices) => {
            change((before) => {
              let next = withSizes(before, sizeAttribute, options);
              for (const option of options)
                next = {
                  ...next,
                  variants: withSizePrice(next.variants, option.id, prices?.[option.id] ?? ''),
                };
              return next;
            });
            setSheet(null);
          }}
          resolve={(values) => resolveSizes(hub.catalogue, sizeAttribute, values)}
        />
      ) : null}
      <CategorySheet
        open={sheet === 'category'}
        form={form}
        categories={props.categories}
        onClose={() => {
          setSheet(null);
        }}
        onAdd={() => {
          setSheet(null);
          navigation.navigate('Web', { path: `/${hub.slug}/categories` });
        }}
        onDone={(id) => {
          setForm((current) => ({
            ...current,
            categoryIds:
              id === null ? [] : [id, ...current.categoryIds.filter((each) => each !== id)],
            primaryCategoryId: id,
          }));
          setSheet(null);
        }}
      />
      <ZonesSheet
        open={sheet === 'zones'}
        chosen={form.deliveryZoneIds}
        delivery={props.delivery}
        onClose={() => {
          setSheet(null);
        }}
        onDone={(ids) => {
          setForm((current) => ({ ...current, deliveryZoneIds: ids }));
          setSheet(null);
        }}
      />
      <TextSheet
        open={sheet === 'description'}
        value={form.description}
        onClose={() => {
          setSheet(null);
        }}
        onDone={(description) => {
          setForm((current) => ({ ...current, description }));
          setSheet(null);
        }}
      />
      <AddStockSheet
        open={adding}
        product={adding && product ? stockProductOf(product, props.stock) : null}
        variantId={null}
        onClose={() => {
          setAdding(false);
        }}
        onDone={() => {
          setAdding(false);
          props.onStock();
        }}
      />
      <StockSheet
        open={sheet === 'stock'}
        form={form}
        labels={labels}
        sizeAttributeId={sizeAttribute?.id ?? null}
        designAttributeId={designAttributeId}
        error={problems.stock}
        onClose={() => {
          setSheet(null);
        }}
        onDone={(stock, rows) => {
          setForm((current) => ({ ...current, stock, variants: rows }));
          setSheet(null);
        }}
      />
      <Sheet
        open={sheet === 'more'}
        onClose={() => {
          setSheet(null);
        }}
      >
        {photoRoom(form) > 0 ? (
          <>
            <MenuRow
              icon="camera"
              label={cw('takePhoto')}
              onPress={() => {
                addMore('camera');
              }}
            />
            <MenuRow
              icon="photo-library"
              label={cw('fromGallery')}
              onPress={() => {
                addMore('gallery');
              }}
            />
          </>
        ) : null}
        {form.designs.length > 0 ? (
          <MenuRow
            icon="edit"
            label={cw('nameDesigns')}
            onPress={() => {
              setSheet('names');
            }}
          />
        ) : null}
        {product === null ? (
          <MenuRow
            icon="layers"
            label={cw('combo')}
            onPress={() => {
              setSheet(null);
              navigation.navigate('Combo', {});
            }}
          />
        ) : null}
      </Sheet>
      <ChartEditor
        open={chartOpen}
        chart={form.chart}
        category={chartFrom}
        onClose={() => {
          setChartOpen(false);
        }}
        onDone={(chart) => {
          setForm((current) => ({ ...current, chart }));
          setChartOpen(false);
        }}
        upload={(uri) => hub.catalogue.upload(uri, 'size_chart_image')}
      />
      <Dialog
        open={leaving}
        title={cw('leaveTitle')}
        body={cw('leaveBody')}
        onClose={() => {
          setLeaving(false);
        }}
      >
        <DialogButton
          label={cw('leaveDo')}
          tone="filled"
          onPress={() => {
            left.current = true;
            setLeaving(false);
            navigation.goBack();
          }}
        />
        <DialogButton
          label={cw('stay')}
          tone="text"
          onPress={() => {
            setLeaving(false);
          }}
        />
      </Dialog>
    </View>
  );
}

/** ATR-16: sizes as the shop's Size options: a value it has comes back as it is, a new one is added. */
async function resolveSizes(
  api: {
    addOptions: (attributeId: string, values: string[]) => Promise<{ id: string; value: string }[]>;
  },
  attribute: Attribute,
  values: readonly string[],
): Promise<UsedOption[]> {
  const known = (value: string) =>
    attribute.options.find((option) => option.value.toLowerCase() === value.toLowerCase());
  const missing = values.filter((value) => !known(value));
  const made = missing.length > 0 ? await api.addOptions(attribute.id, missing) : [];
  return values.flatMap((value) => {
    const found =
      known(value) ?? made.find((option) => option.value.toLowerCase() === value.toLowerCase());
    return found ? [{ id: found.id, value: found.value }] : [];
  });
}

function uploadWord(reason: string | null): string {
  switch (reason) {
    case 'not_supported':
      return cw('upNotSupported');
    case 'too_large':
      return cw('upTooBig');
    case 'unreadable':
      return cw('upUnreadable');
    case 'not_uploaded':
      return cw('upNotSent');
    default:
      return cw('upFailed');
  }
}

/** One tile of the photo strip: a photo with what it is, the video, or an upload under way or refused. */
export interface Tile {
  kind: 'photo' | 'video' | 'upload';
  id: string;
  uri: string | null;
  text: string;
  sub: boolean;
  refused?: boolean;
}

/** What the form shows, worked out by its screen (the preview build gives the sketch's). */
export interface FormView {
  title: string;
  sourceLine: string | null;
  priceFirst: boolean;
  tiles: Tile[];
  addIcon: 'camera' | 'add';
  hint: string;
  sizes: { free: boolean; chips: { value: string; on: boolean }[] } | null;
  rows: Record<'category' | 'zones' | 'chart' | 'description' | 'stock', string>;
  problems: Partial<Record<'name' | 'price' | 'variants' | 'stock', string>>;
  storageFull: { line: string; addons: boolean } | null;
  saving: boolean;
  /** The preview build draws the price field as being typed in, as the sketch does. */
  focus?: 'price' | null;
}

/** D-07, SH-15 as drawn. */
export function FormBody(props: {
  view: FormView;
  form: Pick<ProductForm, 'name' | 'price'>;
  onBack: () => void;
  onMore: () => void;
  onTile: (tile: Tile) => void;
  onAdd: () => void;
  onName: (name: string) => void;
  onPrice: (price: string) => void;
  onFreeSize: () => void;
  onSize: (value: string) => void;
  onOtherSize: () => void;
  onRow: (row: 'category' | 'zones' | 'chart' | 'description' | 'stock') => void;
  onSave: () => void;
  onAddons: () => void;
  onPhotos: () => void;
}): React.JSX.Element {
  const { view } = props;
  const insets = useSafeAreaInsets();
  const nameField = (
    <Field
      key="name"
      label={cw('name')}
      value={props.form.name}
      onChange={props.onName}
      placeholder={cw('namePh')}
      labelBg={color.surface}
      error={view.problems.name}
      max={200}
    />
  );
  const priceField = (
    <Field
      key="price"
      label={cw('price')}
      value={props.form.price}
      onChange={props.onPrice}
      keyboard="decimal-pad"
      prefix="৳"
      labelBg={color.surface}
      error={view.problems.price}
      focusLook={view.focus === 'price'}
      max={12}
    />
  );
  return (
    <View style={{ flex: 1 }}>
      <AppBar
        title={view.title}
        onBack={props.onBack}
        actions={[{ icon: 'more', label: cw('more'), onPress: props.onMore }]}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 100 + insets.bottom }}
      >
        {view.sourceLine ? (
          <View style={styles.source}>
            <Icon name="image" size={20} color="#0a5953" />
            <T size={13} color="#0a5953">
              {view.sourceLine}
            </T>
          </View>
        ) : null}
        <T size={14} weight={600} style={{ paddingHorizontal: 20, paddingBottom: 6 }}>
          {cw('photosVideo')}{' '}
          <T size={12.5} color={color.onSurfaceVariant}>
            {cw('firstIsCover')}
          </T>
        </T>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.tiles}
        >
          {view.tiles.map((tile) => (
            <Pressable
              key={tile.id}
              accessibilityRole="button"
              onPress={() => {
                props.onTile(tile);
              }}
              style={{ width: 76 }}
            >
              <View style={styles.tileBox}>
                {tile.uri ? <Image source={{ uri: tile.uri }} style={styles.tileImage} /> : null}
                {tile.kind === 'video' ? (
                  <View style={styles.play}>
                    <Icon name="play" size={20} color="#fff" />
                  </View>
                ) : null}
                {tile.kind === 'upload' && !tile.refused ? (
                  <View style={styles.uploading}>
                    <ActivityIndicator color="#fff" />
                  </View>
                ) : null}
                {tile.refused ? (
                  <View style={[styles.uploading, { backgroundColor: 'rgba(186,26,26,0.7)' }]}>
                    <Icon name="close" size={20} color="#fff" />
                  </View>
                ) : null}
              </View>
              {tile.text !== '' ? (
                <T
                  size={12}
                  weight={tile.sub ? 500 : 600}
                  color={
                    tile.refused ? color.error : tile.sub ? color.onSurfaceVariant : color.onSurface
                  }
                  lines={1}
                  style={{ marginTop: 3 }}
                >
                  {tile.text}
                </T>
              ) : null}
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cw('addPhoto')}
            onPress={props.onAdd}
            style={styles.addTile}
          >
            <Icon name={view.addIcon} color={color.primary} />
          </Pressable>
        </ScrollView>
        <T size={12.5} color={color.onSurfaceVariant} line={1.45} style={styles.hint}>
          {view.hint}
        </T>
        {view.storageFull ? (
          <View style={styles.full}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="warn" size={20} color="#410002" />
              <T size={15} weight={700} color="#410002">
                {cw('storageFull')}
              </T>
            </View>
            <T size={13.5} color="#410002" style={{ marginTop: 4 }}>
              {view.storageFull.line}
            </T>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              {view.storageFull.addons ? (
                <Btn small label={cw('seeAddons')} onPress={props.onAddons} />
              ) : null}
              <Btn
                small
                tone="outline"
                label={cw('seePhotos')}
                textColor="#410002"
                style={{ borderColor: '#410002' }}
                onPress={props.onPhotos}
              />
            </View>
          </View>
        ) : null}
        {view.priceFirst ? [priceField, nameField] : [nameField, priceField]}
        {view.sizes ? (
          <>
            <T size={14} weight={600} style={{ paddingHorizontal: 20, paddingBottom: 6 }}>
              {cw('sizes')}
            </T>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.sizeChips}
            >
              <Chip
                label={cw('freeSize')}
                on={view.sizes.free}
                height={34}
                onPress={props.onFreeSize}
              />
              {view.sizes.chips.map((chip) => (
                <Chip
                  key={chip.value}
                  label={chip.value}
                  on={chip.on}
                  height={34}
                  onPress={() => {
                    props.onSize(chip.value);
                  }}
                />
              ))}
              <Chip label={cw('otherSize')} height={34} onPress={props.onOtherSize} />
            </ScrollView>
            {view.problems.variants ? (
              <T
                size={12.5}
                color={color.error}
                style={{ paddingHorizontal: 20, paddingBottom: 8 }}
              >
                {view.problems.variants}
              </T>
            ) : null}
          </>
        ) : null}
        {view.priceFirst ? null : (
          <>
            <OpenRow
              title={cw('category')}
              sub={view.rows.category}
              onPress={() => {
                props.onRow('category');
              }}
            />
            <OpenRow
              title={cw('zones')}
              sub={view.rows.zones}
              onPress={() => {
                props.onRow('zones');
              }}
            />
            <OpenRow
              title={cw('chart')}
              sub={view.rows.chart}
              onPress={() => {
                props.onRow('chart');
              }}
            />
            <OpenRow
              title={cw('description')}
              sub={view.rows.description}
              onPress={() => {
                props.onRow('description');
              }}
            />
            <OpenRow
              title={cw('stock')}
              sub={view.problems.stock ?? view.rows.stock}
              subColor={view.problems.stock ? color.error : undefined}
              onPress={() => {
                props.onRow('stock');
              }}
            />
          </>
        )}
      </ScrollView>
      <FootBar>
        <Btn label={cw('save')} busy={view.saving} style={{ flex: 1 }} onPress={props.onSave} />
      </FootBar>
    </View>
  );
}

/** SH-17: a staff member without the permission to manage products; nothing shared is kept. */
export function NoPermission(props: { onOk: () => void }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, styles.refusal, { paddingTop: insets.top }]}>
      <View style={styles.lock}>
        <Icon name="lock" size={28} color={color.onSurfaceVariant} />
      </View>
      <T size={20} weight={700} style={{ textAlign: 'center' }}>
        {cw('noPermission')}
      </T>
      <T size={14} color={color.onSurfaceVariant} line={1.55} style={{ textAlign: 'center' }}>
        {cw('noPermissionBody')}
      </T>
      <Btn label={cw('ok')} style={{ paddingHorizontal: 32, marginTop: 8 }} onPress={props.onOk} />
    </View>
  );
}

/** D-08: what a photo is. */
function PhotoSheet(props: {
  open: boolean;
  photoId: string | null;
  uri: string | null;
  form: ProductForm;
  labels: ReadonlyMap<string, string>;
  mayDesign: boolean;
  onClose: () => void;
  onChoose: (choice: PhotoChoice) => void;
  onRemove: () => void;
}): React.JSX.Element {
  const current = props.photoId ? (props.form.photoDesigns[props.photoId] ?? null) : null;
  const others = props.form.designs.filter((design) => design.key !== current);
  const [choice, setChoice] = useState<PhotoChoice>({ kind: 'own' });
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setChoice(current === null ? { kind: 'not' } : { kind: 'own' });
  }
  return (
    <Sheet open={props.open} onClose={props.onClose}>
      <View style={styles.photoHead}>
        <Thumb uri={props.uri} size={56} radius={12} />
        <T size={18} weight={700}>
          {cw('photoTitle')}
        </T>
      </View>
      {props.mayDesign ? (
        <>
          <Choice
            on={choice.kind === 'own'}
            title={cw('photoOwn')}
            sub={cw('photoOwnSub')}
            onPress={() => {
              setChoice({ kind: 'own' });
            }}
          />
          <Choice
            on={choice.kind === 'same'}
            title={cw('photoSame')}
            sub={cw('photoSameSub')}
            onPress={() => {
              if (others[0]) setChoice({ kind: 'same', key: others[0].key });
            }}
          />
          {choice.kind === 'same' ? (
            <View style={styles.sameChips}>
              {others.map((design) => (
                <Chip
                  key={design.key}
                  label={props.labels.get(design.key) ?? design.name}
                  on={choice.key === design.key}
                  onPress={() => {
                    setChoice({ kind: 'same', key: design.key });
                  }}
                />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
      <Choice
        on={choice.kind === 'not'}
        title={cw('photoNot')}
        sub={cw('photoNotSub')}
        onPress={() => {
          setChoice({ kind: 'not' });
        }}
      />
      <View style={{ paddingTop: 6, paddingHorizontal: 16, gap: 4 }}>
        <Btn
          label={cw('ok')}
          onPress={() => {
            props.onChoose(choice);
          }}
        />
        <Btn
          label={cw('photoRemove')}
          tone="text"
          textColor={color.error}
          onPress={props.onRemove}
        />
      </View>
    </Sheet>
  );
}

/** D-09: the designs' names, which only the seller sees. */
function NamesSheet(props: {
  open: boolean;
  form: ProductForm;
  labels: ReadonlyMap<string, string>;
  thumbs: ReadonlyMap<string, string>;
  onClose: () => void;
  onDone: (names: Record<string, string>) => void;
}): React.JSX.Element {
  const [names, setNames] = useState<Record<string, string>>({});
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open)
      setNames(
        Object.fromEntries(
          props.form.designs.map((design) => [
            design.key,
            props.labels.get(design.key) ?? design.name,
          ]),
        ),
      );
  }
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={cw('designs', { n: props.form.designs.length })}
      sub={cw('designsSub')}
      scroll
    >
      {props.form.designs.map((design) => (
        <View key={design.key} style={styles.nameRow}>
          <Thumb
            uri={props.thumbs.get(photosOf(props.form, design.key)[0] ?? '')}
            size={52}
            radius={12}
          />
          <Field
            label={cw('designName')}
            value={names[design.key] ?? ''}
            onChange={(name) => {
              setNames((before) => ({ ...before, [design.key]: name }));
            }}
            max={80}
            style={{ flex: 1, marginHorizontal: 0, marginBottom: 0 }}
          />
        </View>
      ))}
      <View style={{ paddingTop: 8, paddingHorizontal: 16 }}>
        <Btn
          label={cw('save')}
          onPress={() => {
            props.onDone(names);
          }}
        />
      </View>
    </Sheet>
  );
}

/** D-10: sizes, the variants they make with the designs, and a size's own price. */
function SizesSheet(props: {
  open: boolean;
  form: ProductForm;
  attribute: Attribute;
  designs: number;
  onClose: () => void;
  onDone: (options: UsedOption[], prices: Record<string, string> | null) => void;
  resolve: (values: string[]) => Promise<UsedOption[]>;
}): React.JSX.Element {
  const hub = useHub();
  const split = props.form.splits.find((each) => each.attributeId === props.attribute.id);
  const [chosen, setChosen] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const [ownPrices, setOwnPrices] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) {
      const options = split?.options ?? [];
      setChosen(options.map((option) => option.value));
      const now = sizePrices(props.form.variants, options);
      const byValue = Object.fromEntries(
        options.map((option) => [option.value, now[option.id] ?? '']),
      );
      setPrices(byValue);
      setOwnPrices(Object.values(byValue).some((price) => price.trim() !== ''));
      setTyped('');
    }
  }
  const free = cw('freeSize');
  const toggle = (value: string): void => {
    if (value === free) {
      setChosen([]);
      return;
    }
    setChosen((before) =>
      before.includes(value) ? before.filter((each) => each !== value) : [...before, value],
    );
  };
  const extra = chosen.filter((value) => !SHEET_SIZES.includes(value));
  const count = props.designs * Math.max(1, chosen.length);
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={cw('sizes')}
      sub={cw('sizesSub')}
      scroll
    >
      <View style={styles.sheetChips}>
        {[...SHEET_SIZES, ...extra].map((value) => (
          <Chip
            key={value}
            label={value}
            height={36}
            on={chosen.includes(value)}
            onPress={() => {
              toggle(value);
            }}
          />
        ))}
        <Chip
          label={free}
          height={36}
          on={chosen.length === 0}
          onPress={() => {
            toggle(free);
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 16 }}>
        <Field
          label={cw('otherSizeField')}
          value={typed}
          onChange={setTyped}
          placeholder={cw('otherSizePh')}
          max={80}
          style={{ flex: 1 }}
        />
        <Btn
          small
          tone="outline"
          label={cw('add')}
          disabled={typed.trim() === ''}
          style={{ marginBottom: 14 }}
          onPress={() => {
            const value = typed.trim();
            if (value !== '' && !chosen.includes(value)) setChosen([...chosen, value]);
            setTyped('');
          }}
        />
      </View>
      <T
        size={13}
        color={color.onSurfaceVariant}
        style={{ paddingHorizontal: 20, paddingBottom: 10 }}
      >
        {props.designs > 1
          ? cw('matrix', { d: props.designs, s: Math.max(1, chosen.length), n: count })
          : cw('matrixSizes', { s: Math.max(1, chosen.length), n: count })}
      </T>
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <T size={15} weight={500}>
            {cw('ownPrices')}
          </T>
          <T size={13} color={color.onSurfaceVariant}>
            {cw('ownPricesSub')}
          </T>
        </View>
        <Switch label={cw('ownPrices')} on={ownPrices} onChange={setOwnPrices} />
      </View>
      {ownPrices
        ? chosen.map((value) => (
            <Field
              key={value}
              label={cw('sizePrice', { size: value })}
              value={prices[value] ?? ''}
              onChange={(price) => {
                setPrices((before) => ({ ...before, [value]: price }));
              }}
              keyboard="decimal-pad"
              prefix="৳"
              placeholder={props.form.price}
              max={12}
            />
          ))
        : null}
      <View style={{ paddingTop: 8, paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          busy={busy}
          onPress={() => {
            setBusy(true);
            props
              .resolve(chosen)
              .then((options) => {
                props.onDone(
                  options,
                  Object.fromEntries(
                    options.map((option) => [
                      option.id,
                      ownPrices ? (prices[option.value] ?? '').trim() : '',
                    ]),
                  ),
                );
              })
              .catch((error: unknown) => {
                hub.toast(failureOf(error).text);
              })
              .finally(() => {
                setBusy(false);
              });
          }}
        />
      </View>
    </Sheet>
  );
}

/** D-11: the category (its primary one), with how many products each holds. */
function CategorySheet(props: {
  open: boolean;
  form: ProductForm;
  categories: readonly CategorySummary[];
  onClose: () => void;
  onAdd: () => void;
  onDone: (id: string | null) => void;
}): React.JSX.Element {
  const [chosen, setChosen] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setChosen(props.form.primaryCategoryId);
  }
  const row = (id: string | null, name: string, count: number | null) => (
    <Pressable
      key={id ?? 'none'}
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen === id }}
      onPress={() => {
        setChosen(id);
      }}
      style={styles.radioRow}
    >
      <View style={[styles.radio, chosen === id ? styles.radioOn : null]} />
      <T size={15} style={{ flex: 1 }}>
        {name}
      </T>
      {count !== null ? (
        <T size={12.5} color={color.onSurfaceVariant}>
          {String(count)}
        </T>
      ) : null}
    </Pressable>
  );
  return (
    <Sheet open={props.open} onClose={props.onClose} title={cw('category')} scroll>
      {props.categories.map((category) =>
        row(
          category.id,
          `${'  '.repeat(Math.max(0, category.depth - 1))}${category.name}`,
          category.productCount,
        ),
      )}
      {row(null, cw('uncategorized'), null)}
      <Pressable accessibilityRole="button" onPress={props.onAdd} style={styles.addCategory}>
        <Icon name="add" size={16} color={color.primary} />
        <T size={14} weight={600} color={color.primary}>
          {cw('addCategory')}
        </T>
      </Pressable>
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          onPress={() => {
            props.onDone(chosen);
          }}
        />
      </View>
    </Sheet>
  );
}

/** D-12: where it delivers: every zone by the shop's rules, or only some. */
function ZonesSheet(props: {
  open: boolean;
  chosen: readonly string[];
  delivery: DeliverySettings | null;
  onClose: () => void;
  onDone: (ids: string[]) => void;
}): React.JSX.Element {
  const [ids, setIds] = useState<string[]>([]);
  const [some, setSome] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) {
      setIds([...props.chosen]);
      setSome(props.chosen.length > 0);
    }
  }
  const zones = (props.delivery?.zones ?? []).filter((zone) => !zone.noDelivery);
  return (
    <Sheet open={props.open} onClose={props.onClose} title={cw('zonesTitle')} sub={cw('zonesSub')}>
      <Choice
        on={!some}
        title={cw(coversCountry(props.delivery) ? 'zonesCountry' : 'zonesAllT')}
        sub={cw('zonesAllS')}
        onPress={() => {
          setSome(false);
        }}
      />
      <Choice
        on={some}
        title={cw('zonesSomeT')}
        sub={cw('zonesSomeS')}
        onPress={() => {
          setSome(true);
        }}
      />
      <View style={[styles.zoneChips, some ? null : { opacity: 0.5 }]}>
        {zones.map((zone) => (
          <Chip
            key={zone.id}
            label={zone.label[currentLanguage()]}
            on={some && ids.includes(zone.id)}
            disabled={!some}
            onPress={() => {
              setIds((before) =>
                before.includes(zone.id)
                  ? before.filter((each) => each !== zone.id)
                  : [...before, zone.id],
              );
            }}
          />
        ))}
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          disabled={some && ids.length === 0}
          onPress={() => {
            props.onDone(some ? ids : []);
          }}
        />
      </View>
    </Sheet>
  );
}

/** বর্ণনা: written as the shopper will read it. */
function TextSheet(props: {
  open: boolean;
  value: string;
  onClose: () => void;
  onDone: (value: string) => void;
}): React.JSX.Element {
  const [text, setText] = useState('');
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setText(props.value);
  }
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={cw('description')}
      sub={cw('descriptionSub')}
    >
      <Field
        label={cw('description')}
        value={text}
        onChange={setText}
        multiline
        // The owner's fixes (item 11): six lines to write in at the least, growing with the words.
        minLines={6}
        placeholder={cw('descriptionPh')}
        max={5000}
      />
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          onPress={() => {
            props.onDone(text);
          }}
        />
      </View>
    </Sheet>
  );
}

/** §7.50: a new product's stock, optional: one box for every design and size, or a box each. */
function StockSheet(props: {
  open: boolean;
  form: ProductForm;
  labels: ReadonlyMap<string, string>;
  sizeAttributeId: string | null;
  designAttributeId: string;
  error: string | undefined;
  onClose: () => void;
  onDone: (stock: ProductForm['stock'], rows: ProductForm['variants']) => void;
}): React.JSX.Element {
  const [box, setBox] = useState('');
  const [split, setSplit] = useState(false);
  const [rows, setRows] = useState<ProductForm['variants']>([]);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) {
      setBox(props.form.stock.box);
      setSplit(props.form.stock.split);
      setRows(props.form.variants);
    }
  }
  const names = new Map(
    props.form.splits.flatMap((each) =>
      each.options.map(
        (option) => [option.id, props.labels.get(option.id) ?? option.value] as const,
      ),
    ),
  );
  const batches = props.form.settings.batchTracked || props.form.settings.serialTracked;
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={cw('stock')}
      sub={cw('stockSub')}
      scroll
    >
      {batches ? (
        <Note kind="calm">{cw('stockBatches')}</Note>
      ) : split && rows.length > 1 ? (
        rows.map((row, index) => (
          <Field
            key={row.optionIds.join('&')}
            label={row.optionIds.map((id) => names.get(id) ?? '').join(' · ')}
            value={row.openingStock}
            keyboard="number-pad"
            onChange={(openingStock) => {
              setRows((before) =>
                before.map((each, at) => (at === index ? { ...each, openingStock } : each)),
              );
            }}
            max={12}
          />
        ))
      ) : (
        <Field
          label={cw('stock')}
          value={box}
          onChange={setBox}
          keyboard="number-pad"
          placeholder={cw('stockPh')}
          max={12}
        />
      )}
      {props.error ? (
        <T size={12.5} color={color.error} style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
          {props.error}
        </T>
      ) : null}
      {!batches && rows.length > 1 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setSplit(!split);
          }}
          style={{ paddingHorizontal: 20, paddingBottom: 12 }}
        >
          <T size={14} weight={600} color={color.primary}>
            {split ? cw('stockOne') : cw('stockSplit')}
          </T>
        </Pressable>
      ) : null}
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          onPress={() => {
            props.onDone({ box, split: split && rows.length > 1 }, rows);
          }}
        />
      </View>
    </Sheet>
  );
}

/** D-13: the size chart: the category's, its own (a table or a picture), or none. */
function ChartEditor(props: {
  open: boolean;
  chart: ChartForm;
  category: CategorySummary | null;
  onClose: () => void;
  onDone: (chart: ChartForm) => void;
  upload: (
    uri: string,
  ) => Promise<{ id: string; urls: { main: string; thumbnail: string } | null }>;
}): React.JSX.Element {
  const hub = useHub();
  const [draft, setDraft] = useState<ChartForm>(props.chart);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (props.open)
      setDraft(
        props.chart.own || !props.category?.sizeChart
          ? props.chart
          : { ...props.chart, rows: props.category.sizeChart },
      );
  }, [props.open]);
  const segment: 'category' | 'own' | 'none' = draft.own
    ? 'own'
    : props.category
      ? 'category'
      : 'none';
  const rows = draft.rows.length > 0 ? draft.rows : BLANK_CHART;
  const width = Math.max(...rows.map((row) => row.length));
  const setCell = (r: number, c: number, value: string): void => {
    setDraft((before) => ({
      ...before,
      rows: rows.map((row, at) =>
        at === r ? row.map((cell, col) => (col === c ? value : cell)) : row,
      ),
    }));
  };
  return (
    <Modal
      visible={props.open}
      animationType="slide"
      onRequestClose={props.onClose}
      statusBarTranslucent
    >
      <View style={styles.screen}>
        <AppBar title={cw('chart')} onBack={props.onClose} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 120 }}
        >
          <View style={styles.segments}>
            {(
              [
                ['category', cw('chartCategory'), props.category !== null],
                ['own', cw('chartOwnT'), true],
                ['none', cw('chartNone'), props.category === null],
              ] as const
            ).map(([key, label, possible], index) => (
              <Pressable
                key={key}
                accessibilityRole="radio"
                accessibilityState={{ checked: segment === key, disabled: !possible }}
                disabled={!possible}
                onPress={() => {
                  setDraft((before) => ({ ...before, own: key === 'own' }));
                }}
                style={[
                  styles.segment,
                  index > 0 ? styles.segmentEdge : null,
                  segment === key ? styles.segmentOn : null,
                  possible ? null : { opacity: 0.45 },
                ]}
              >
                <T
                  size={13.5}
                  weight={600}
                  color={segment === key ? color.onSecondaryContainer : color.onSurface}
                >
                  {label}
                </T>
              </Pressable>
            ))}
          </View>
          {segment === 'own' ? (
            <>
              <View style={styles.modeChips}>
                <Chip
                  label={cw('chartTable')}
                  on={draft.mode === 'table'}
                  onPress={() => {
                    setDraft((before) => ({ ...before, mode: 'table' }));
                  }}
                />
                <Chip
                  label={cw('chartPicture')}
                  on={draft.mode === 'picture'}
                  onPress={() => {
                    setDraft((before) => ({ ...before, mode: 'picture' }));
                  }}
                />
              </View>
              {draft.mode === 'table' ? (
                <>
                  <View style={styles.table}>
                    {rows.map((row, r) => (
                      <View key={String(r)} style={{ flexDirection: 'row' }}>
                        {Array.from({ length: width }, (_, c) => (
                          <TextInput
                            key={String(c)}
                            value={row[c] ?? ''}
                            onChangeText={(value) => {
                              setCell(r, c, value);
                            }}
                            maxLength={40}
                            style={[styles.cell, r === 0 || c === 0 ? styles.cellHead : null]}
                          />
                        ))}
                      </View>
                    ))}
                  </View>
                  <View style={styles.tableButtons}>
                    <Btn
                      small
                      tone="outline"
                      icon="add"
                      label={cw('addRow')}
                      disabled={rows.length >= SIZE_CHART_MAX_ROWS}
                      onPress={() => {
                        setDraft((before) => ({
                          ...before,
                          rows: [...rows, Array.from({ length: width }, () => '')],
                        }));
                      }}
                    />
                    <Btn
                      small
                      tone="outline"
                      icon="add"
                      label={cw('addColumn')}
                      disabled={width >= SIZE_CHART_MAX_COLUMNS}
                      onPress={() => {
                        setDraft((before) => ({
                          ...before,
                          rows: rows.map((row) => [...row, '']),
                        }));
                      }}
                    />
                  </View>
                  <T size={12.5} color={color.onSurfaceVariant} style={{ paddingHorizontal: 20 }}>
                    {cw('chartHint')}
                  </T>
                </>
              ) : (
                <View style={{ paddingHorizontal: 16, gap: 12 }}>
                  {draft.image ? (
                    <Image
                      source={{ uri: draft.image.url }}
                      style={styles.chartImage}
                      resizeMode="contain"
                    />
                  ) : null}
                  <Btn
                    tone="outline"
                    icon="add"
                    label={cw('chartPictureAdd')}
                    busy={busy}
                    onPress={() => {
                      void ImagePicker.launchImageLibraryAsync({
                        mediaTypes: ['images'],
                        quality: 0.9,
                      }).then((answer) => {
                        const asset = answer.canceled ? undefined : answer.assets[0];
                        if (!asset) return;
                        setBusy(true);
                        props
                          .upload(asset.uri)
                          .then((media) => {
                            setDraft((before) => ({
                              ...before,
                              image: { id: media.id, url: media.urls?.main ?? asset.uri },
                            }));
                          })
                          .catch((error: unknown) => {
                            hub.toast(failureOf(error).text);
                          })
                          .finally(() => {
                            setBusy(false);
                          });
                      });
                    }}
                  />
                </View>
              )}
            </>
          ) : segment === 'category' && props.category?.sizeChart ? (
            <View style={[styles.table, { opacity: 0.85 }]}>
              {props.category.sizeChart.map((row, r) => (
                <View key={String(r)} style={{ flexDirection: 'row' }}>
                  {row.map((cell, c) => (
                    <T
                      key={String(c)}
                      size={13}
                      style={[styles.cell, r === 0 || c === 0 ? styles.cellHead : null]}
                    >
                      {cell}
                    </T>
                  ))}
                </View>
              ))}
            </View>
          ) : segment === 'none' ? (
            <T size={13.5} color={color.onSurfaceVariant} style={{ paddingHorizontal: 20 }}>
              {cw('chartNoCategory')}
            </T>
          ) : null}
        </ScrollView>
        <FootBar>
          <Btn
            label={cw('save')}
            style={{ flex: 1 }}
            onPress={() => {
              props.onDone(draft);
            }}
          />
        </FootBar>
      </View>
    </Modal>
  );
}

export const formStyles = StyleSheet.create({
  tileBox: {
    width: 76,
    height: 76,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: color.surfaceContainer,
  },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  source: {
    marginHorizontal: 16,
    marginBottom: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#eef6f4',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tiles: { gap: 8, paddingHorizontal: 16, paddingBottom: 4 },
  tileBox: formStyles.tileBox,
  tileImage: { width: 76, height: 76 },
  play: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  uploading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  addTile: {
    width: 76,
    height: 76,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: color.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { paddingTop: 2, paddingHorizontal: 20, paddingBottom: 12 },
  full: {
    marginHorizontal: 12,
    marginBottom: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: '#ffdad6',
  },
  sizeChips: { gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  refusal: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 12 },
  lock: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: '#eef1f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 4,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  sameChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 44,
    paddingBottom: 8,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  sheetChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 4,
    paddingHorizontal: 20,
    minHeight: 56,
  },
  radioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: color.outline },
  radioOn: { borderWidth: 6, borderColor: color.primary, backgroundColor: '#fff' },
  addCategory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingTop: 6,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  zoneChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 2,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  segments: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 20,
    overflow: 'hidden',
  },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 9 },
  segmentEdge: { borderLeftWidth: 1, borderLeftColor: color.outline },
  segmentOn: { backgroundColor: color.secondaryContainer },
  modeChips: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  table: { marginHorizontal: 16, borderRadius: 12, overflow: 'hidden', backgroundColor: '#fff' },
  cell: {
    flex: 1,
    minHeight: 38,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderWidth: 0.5,
    borderColor: color.outlineVariant,
    fontFamily: font.regular,
    fontSize: 13,
    textAlign: 'center',
    color: color.onSurface,
  },
  cellHead: { backgroundColor: color.surfaceLow, fontFamily: font.bold },
  tableButtons: { flexDirection: 'row', gap: 8, paddingVertical: 10, paddingHorizontal: 16 },
  chartImage: { width: '100%', height: 260, borderRadius: 12, backgroundColor: '#fff' },
});
