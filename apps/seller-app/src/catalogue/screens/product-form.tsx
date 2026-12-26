import { canBuy } from '../../config';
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
  offersReadyOptions,
  pricesDiffering,
  PRODUCT_IMAGES_MAX,
  READY_SIZES,
  SIZE_CHART_MAX_COLUMNS,
  SIZE_CHART_MAX_ROWS,
  swatchBody,
  type SwatchPick,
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
import { refusalOf, type CatalogueApi } from '../catalogue-api';
import { limitGoOf, useCloseOnLeave, useLimitAsk } from '../../over-quota/limit-ask';
import { creditsWord, limitSheetOf, ownerOnly, trialLimitOf } from '../../over-quota/rules';
import { ow } from '../../over-quota/words';
import type {
  Attribute,
  AttributeOption,
  CategorySummary,
  DeliverySettings,
  ProductDefaults,
  ProductDetail,
  ProductStock,
  UsedOption,
} from '../model';
import {
  attributeNamed,
  BLANK_CHART,
  categoryChart,
  changedParts,
  colourChoices,
  countProblem,
  coversCountry,
  createBody,
  designLabels,
  formOf,
  itemGroups,
  itemMatrix,
  keyOf,
  manyItems,
  mayAddOption,
  mayHaveDesigns,
  needsPaint,
  NEW_PRODUCT,
  optionsFit,
  photoRoom,
  photosOf,
  pickOf,
  problemsOf,
  settingsFrom,
  sharedForProduct,
  shownName,
  stripGrouped,
  usedOptionsOf,
  withChoice,
  withDesignSplit,
  withEveryItem,
  withItem,
  withOptions,
  withoutPhoto,
  withPhotos,
  withTypedName,
  zoneNames,
  type ChartForm,
  type PhotoChoice,
  type ProductForm,
  type SharedItem,
  type ValueChoice,
} from '../rules';
import { Dialog, DialogButton, FootBar, OpenRow, sizeText } from '../ui';
import { stockProductOf } from '../../stock/rules';
import { AddStockSheet } from '../../stock/screens/sheets';
import { unitWord, withUnit } from '../../stock/words';
import { QuantityRuleSheet, ruleRowText } from './rule-sheet';
import { cw } from '../words';
import {
  DescriptionSheet,
  ItemsPage,
  MorePage,
  PolicySheet,
  policyText,
  type ItemGroupView,
  type MoreView,
  type SkuLine,
} from './form-more';
import {
  BLANK_COLOUR,
  ColourSheet,
  DashChip,
  OptionSheet,
  PictureSheet,
  ShadeSheet,
  SizeColourSheet,
  ValueChip,
  type ColourDraft,
  type OptionDraft,
  type OptionsDraft,
  type PhotoPick,
  type PictureValue,
} from './form-options';

type Nav = NavigationProp<RootParams>;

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
  | 'photo'
  | 'names'
  | 'options'
  | 'colour'
  | 'shade'
  | 'custom'
  | 'pictures'
  | 'category'
  | 'zones'
  | 'description'
  | 'policy'
  | 'rule'
  | 'menu'
  | null;

/** PF-05's empty option. */
const BLANK_OPTION: OptionDraft = { attributeId: null, name: '', values: [], pictures: false };

/**
 * D-06…D-14, D-37, D-38, SH-15…SH-17 and the product form v2 (the owner 2026-12-14, PF-01…PF-13): a new product from
 * the camera's shots or shared photos (each a design), or a saved one edited, short by default: photos, name, price,
 * the description, size and colour (or the seller's own option), the category, the payment policy and আরও সেটিংস. One
 * Save: a new product in one request; an edit part by part.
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
      onAttributes={attributes.reload}
      categories={categories.data ?? []}
      delivery={delivery.data}
      onCategories={categories.reload}
    />
  );
}

/** The platform's attribute of this name (its Size, its Color), as the shop sees it. */
const platformAttribute = (attributes: readonly Attribute[], name: string) =>
  attributes.find((each) => each.name === name && each.scope === 'platform' && !each.retired);

const sameText = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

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
  onAttributes: () => void;
  categories: readonly CategorySummary[];
  delivery: DeliverySettings | null;
  onCategories: () => void;
}): React.JSX.Element {
  const hub = useHub();
  const route = useRoute<RouteProp<RootParams, 'ProductForm'>>();
  const { product, defaults, navigation } = props;
  const word = cw('designWord');
  const addOnsName = cw('addOnsGroup');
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
        // PF-08: the add-ons' pictures, by their images' ids.
        ...(product?.modifierGroups.flatMap((group) =>
          group.options.flatMap((option) =>
            option.image ? [[option.image.id, option.image.urls.thumbnail] as const] : [],
          ),
        ) ?? []),
      ]),
  );
  const [uploads, setUploads] = useState<Uploading[]>([]);
  const [storageFull, setStorageFull] = useState<{ used: number; limit: number | null } | null>(
    null,
  );
  const [sheet, setSheet] = useState<SheetName>(null);
  const [photoAt, setPhotoAt] = useState<string | null>(null);
  const [photoGroup, setPhotoGroup] = useState<string[]>([]);
  const [chartOpen, setChartOpen] = useState(false);
  const [itemsOpen, setItemsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [optionsDraft, setOptionsDraft] = useState<OptionsDraft>({
    sizes: [],
    extraSizes: [],
    colours: [],
    chosenColours: [],
  });
  const [colourDraft, setColourDraft] = useState<ColourDraft>(BLANK_COLOUR);
  const [optionDraft, setOptionDraft] = useState<OptionDraft>(BLANK_OPTION);
  const [pictures, setPictures] = useState<{
    attributeId: string;
    title: string;
    answered: AttributeOption[];
    values: PictureValue[];
  } | null>(null);
  /** Pictures uploaded for a swatch (PF-09, PF-10), offered beside the product's photos. */
  const [swatchPhotos, setSwatchPhotos] = useState<PhotoPick[]>([]);
  const [swatchUploading, setSwatchUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const left = useRef(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const shared = route.params.from === 'share';
  const [source] = useState(() => sharedForProduct(route.params.photos ?? []));
  // OQ-P1…OQ-P9: past the plan's products or storage, the Save asks once with the final credits (one sheet).
  const limits = useLimitAsk(limitGoOf(navigation));
  // OQ-S1: a swatch's or a size chart's picture past the storage asks over its sheet; leaving for the plans or the
  // top-up closes the sheet first.
  useCloseOnLeave(() => {
    setSheet(null);
    setChartOpen(false);
    setPictures(null);
  });
  const sizeAttribute = platformAttribute(props.attributes, 'Size');
  const colourAttribute = platformAttribute(props.attributes, 'Color');
  const ids = {
    design: designAttributeId,
    size: sizeAttribute?.id ?? null,
    colour: colourAttribute?.id ?? null,
  };
  const sizeSplit = form.splits.find((split) => split.attributeId === ids.size) ?? null;
  const colourSplit = form.splits.find((split) => split.attributeId === ids.colour) ?? null;
  // Decision 5: size and colour ready-made for a clothing shop type; any product that has them shows them.
  const ready = offersReadyOptions(defaults.presetKey);
  const labels = designLabels(form.designs, form.nextDesignNumber, word);
  const grouped = stripGrouped(form);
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
          // OQ-S4: a trial's storage is full; its sheet (প্ল্যান নিন) has said so, and the photo isn't kept.
          if (reason === 'trial_full') {
            setUploads((before) => before.filter((up) => up.key !== each.key));
          } else if (reason === 'storage_full') {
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
      : changedParts(saved, form, labels, product.sharedStock, addOnsName).length > 0);

  // Leaving with something typed asks first (Part 13's `sh-leave`).
  useEffect(() => {
    const off = navigation.addListener('beforeRemove', (event) => {
      if (left.current || !dirty) return;
      event.preventDefault();
      setLeaving(true);
    });
    return off;
  }, [navigation, dirty]);

  // Decision 1: a new product needs a photo or a video, a name and a price; everything else is optional.
  const needsMedia = product === null && form.imageIds.length === 0 && form.videoId === null;
  const own = problemsOf(form);
  const boxBad = manyItems(form) ? null : countProblem(form.stock.box, form.settings.stockUnit);
  const problems = {
    photo: tried && needsMedia ? cw('errPhoto') : undefined,
    name: tried && own.name ? cw('errName') : undefined,
    price:
      tried && own.price ? cw(own.price === 'required' ? 'errPrice' : 'errNotAPrice') : undefined,
    variants: own.variants ? cw('errVariants') : undefined,
    items: own.items ? cw('errNotAPrice') : undefined,
    stock: own.stock || boxBad !== null ? cw('errStockCount') : undefined,
    advance: tried && own.advance ? cw('errAdvance') : undefined,
  };

  function save(): void {
    setTried(true);
    if (Object.keys(own).length > 0 || boxBad !== null || needsMedia) return;
    if (busyUploading) {
      hub.toast(cw('uploadWait'));
      return;
    }
    setSaving(true);
    if (product === null) {
      // OQ-P2: what the seller's yes took, for the toast once the product is made.
      let paid = 0;
      limits
        .run(
          (yes) => {
            paid = yes?.credits ?? 0;
            return hub.catalogue.create(createBody(form, labels, addOnsName), yes);
          },
          { owner: 'product' },
        )
        .then((made) => {
          if (made === null) return;
          if (paid > 0) hub.toast(ow('pAdded', { credits: creditsWord(paid) }));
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
    const parts = changedParts(saved, form, labels, product.sharedStock, addOnsName);
    if (parts.length === 0) {
      left.current = true;
      navigation.goBack();
      return;
    }
    // OQ-P9: new photos past the storage ask with the storage line alone; the yes sends the parts again.
    limits
      .run(
        async (yes) => {
          const outcome = await hub.catalogue.save(product.id, parts, yes);
          const limit = outcome.refused.find(
            (each) =>
              limitSheetOf(each.error) !== null ||
              trialLimitOf(each.error) !== null ||
              ownerOnly(each.error),
          );
          if (limit) throw limit.error;
          return outcome;
        },
        { edit: true, owner: 'storage' },
      )
      .then((outcome) => {
        if (outcome === null) return;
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

  /** PF-09, PF-10: a new picture for a swatch, from the gallery, uploaded as the shop's. */
  async function newSwatchPicture(): Promise<PhotoPick | null> {
    const answer = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
    });
    const asset = answer.canceled ? undefined : answer.assets[0];
    if (!asset) return null;
    setSwatchUploading(true);
    try {
      const media = await hub.catalogue.upload(
        asset.uri,
        'swatch_image',
        undefined,
        asset.mimeType ?? 'image/jpeg',
      );
      const pick = { id: media.id, uri: media.urls?.thumbnail ?? asset.uri };
      setSwatchPhotos((before) => [...before, pick]);
      return pick;
    } catch (error) {
      hub.toast(failureOf(error).text);
      return null;
    } finally {
      setSwatchUploading(false);
    }
  }

  /** PF-08: a new picture for an add-on, from the camera or the gallery, uploaded as a product image. */
  async function newAddOnPicture(how: 'camera' | 'gallery'): Promise<PhotoPick | null> {
    const answer =
      how === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync().then((asked) =>
            asked.granted ? ImagePicker.launchCameraAsync({ quality: 0.85 }) : null,
          )
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    const asset = !answer || answer.canceled ? undefined : answer.assets[0];
    if (!asset) return null;
    try {
      const media = await hub.catalogue.upload(
        asset.uri,
        'product_image',
        undefined,
        asset.mimeType ?? 'image/jpeg',
      );
      const thumb = media.urls?.thumbnail ?? asset.uri;
      setThumbs((before) => new Map(before).set(media.id, thumb));
      return { id: media.id, uri: thumb };
    } catch (error) {
      hub.toast(failureOf(error).text);
      return null;
    }
  }

  const photoPicks: PhotoPick[] = [
    ...form.imageIds.map((id) => ({ id, uri: thumbs.get(id) ?? null })),
    ...swatchPhotos,
  ];

  /**
   * PF-04, PF-09 (ATR-16, ATR-18): values asked for by name on an attribute: one the shop sees comes back as it is, a new
   * one is added; a shop's own value takes the swatch chosen.
   */
  async function resolveValues(
    attributeId: string,
    choices: readonly ValueChoice[],
  ): Promise<UsedOption[]> {
    if (choices.length === 0) return [];
    const values = choices.map((choice) => choice.value);
    const answered = await hub.catalogue.addOptions(attributeId, values);
    const painted = await Promise.all(
      answered.map(async (option) => {
        const choice = choices.find((each) => sameText(each.value, option.value));
        if (!choice || !needsPaint(option, choice.pick)) return option;
        return hub.catalogue
          .paintOption(attributeId, option.id, swatchBody(choice.pick))
          .catch(() => option);
      }),
    );
    return usedOptionsOf(values, painted);
  }

  /** PF-04: the sizes and colours chosen, on the product (the 3-option limit kept, decision 6). */
  function applySizeColour(): void {
    const draft = optionsDraft;
    setBusy(true);
    const sizes = sizeAttribute
      ? draft.sizes.length > 0
        ? resolveSizes(hub.catalogue, sizeAttribute, draft.sizes)
        : Promise.resolve([])
      : Promise.resolve(null);
    const colours = colourAttribute
      ? resolveValues(
          colourAttribute.id,
          draft.colours.filter((choice) =>
            draft.chosenColours.some((value) => sameText(value, choice.value)),
          ),
        )
      : Promise.resolve(null);
    void Promise.all([sizes, colours])
      .then(([sizeOptions, colourOptions]) => {
        const changes = [
          ...(sizeAttribute && sizeOptions
            ? [{ attribute: sizeAttribute, options: sizeOptions }]
            : []),
          ...(colourAttribute && colourOptions
            ? [{ attribute: colourAttribute, options: colourOptions }]
            : []),
        ];
        const counts = changes.map((each) => ({
          attributeId: each.attribute.id,
          count: each.options.length,
        }));
        props.onAttributes();
        // Decision 6: past the limit nothing changes (checked again on the form as it then is).
        if (!optionsFit(form.splits, counts)) {
          hub.toast(cw('optionLimit'));
          return;
        }
        change((before) =>
          optionsFit(before.splits, counts)
            ? changes.reduce(
                (next, each) => withOptions(next, each.attribute, each.options),
                before,
              )
            : before,
        );
        setSheet(null);
      })
      .catch((error: unknown) => {
        hub.toast(failureOf(error).text);
      })
      .finally(() => {
        setBusy(false);
      });
  }

  /** PF-05: the seller's own option on the product; its pictures asked next (PF-10) when wanted. */
  function applyOption(): void {
    const draft = optionDraft;
    const name = draft.name.trim();
    setBusy(true);
    const known = draft.attributeId
      ? props.attributes.find((each) => each.id === draft.attributeId)
      : attributeNamed(props.attributes, name, designAttributeId);
    void (known ? Promise.resolve(known) : hub.catalogue.createAttribute(name))
      .then(async (attribute) => {
        const answered =
          draft.values.length > 0 ? await hub.catalogue.addOptions(attribute.id, draft.values) : [];
        const options = usedOptionsOf(draft.values, answered);
        const counts = [{ attributeId: attribute.id, count: options.length }];
        props.onAttributes();
        if (!optionsFit(form.splits, counts)) {
          hub.toast(cw('optionLimit'));
          return;
        }
        change((before) =>
          optionsFit(before.splits, counts) ? withOptions(before, attribute, options) : before,
        );
        if (draft.pictures && options.length > 0) {
          setPictures({
            attributeId: attribute.id,
            title: attribute.name,
            answered,
            values: options.map((option) => ({
              id: option.id,
              value: option.value,
              picture: option.swatchImage
                ? { id: option.swatchImage.id, uri: option.swatchImage.urls.thumbnail }
                : null,
            })),
          });
          setSheet('pictures');
        } else setSheet(null);
      })
      .catch((error: unknown) => {
        hub.toast(failureOf(error).text);
      })
      .finally(() => {
        setBusy(false);
      });
  }

  /** PF-10: each value's picture, painted on the shop's own values (a platform value keeps its colour). */
  function applyPictures(): void {
    const target = pictures;
    if (!target) return;
    setBusy(true);
    const refused: string[] = [];
    void Promise.all(
      target.values.map(async (value) => {
        const option = target.answered.find((each) => each.id === value.id);
        if (!option) return null;
        const pick: SwatchPick = value.picture
          ? { kind: 'picture', mediaId: value.picture.id }
          : { kind: 'none' };
        const had = option.swatchImage ?? null;
        const clears = pick.kind === 'none' && had !== null;
        if (!clears && !needsPaint(option, pick)) {
          if (pick.kind === 'picture' && option.scope !== 'shop') refused.push(value.value);
          return null;
        }
        const painted = await hub.catalogue.paintOption(
          target.attributeId,
          value.id,
          swatchBody(pick),
        );
        return painted;
      }),
    )
      .then((painted) => {
        const byId = new Map(
          painted.flatMap((option) => (option ? [[option.id, option] as const] : [])),
        );
        change((before) => ({
          ...before,
          splits: before.splits.map((split) =>
            split.attributeId === target.attributeId
              ? {
                  ...split,
                  options: split.options.map((option) => {
                    const now = byId.get(option.id);
                    return now
                      ? {
                          ...option,
                          swatchColor: now.swatchColor ?? null,
                          swatchImage: now.swatchImage ?? null,
                        }
                      : option;
                  }),
                }
              : split,
          ),
        }));
        if (refused[0] !== undefined) hub.toast(cw('pictureRefused', { value: refused[0] }));
        setSheet(null);
        setPictures(null);
      })
      .catch((error: unknown) => {
        hub.toast(failureOf(error).text);
      })
      .finally(() => {
        setBusy(false);
      });
  }

  /** PF-04 opened from the form: its chips as the product has them now. */
  const openSizeColour = (): void => {
    setOptionsDraft({
      sizes: sizeSplit?.options.map((option) => option.value) ?? [],
      extraSizes:
        sizeSplit?.options
          .map((option) => option.value)
          .filter((value) => !READY_SIZES.some((each) => sameText(each, value))) ?? [],
      colours: colourChoices(currentLanguage(), colourAttribute, colourSplit?.options ?? []),
      chosenColours: colourSplit?.options.map((option) => option.value) ?? [],
    });
    setSheet('options');
  };

  /** PF-05 opened from the form: a new option, or one the product has. */
  const openOption = (attributeId: string | null): void => {
    const split = form.splits.find((each) => each.attributeId === attributeId);
    setOptionDraft(
      split
        ? {
            attributeId: split.attributeId,
            name: split.name,
            values: split.options.map((option) => option.value),
            pictures: split.options.some((option) => option.swatchImage),
          }
        : BLANK_OPTION,
    );
    setSheet('custom');
  };

  const category = props.categories.find((each) => each.id === form.primaryCategoryId);
  const chartFrom = categoryChart(form.primaryCategoryId, props.categories);
  const zones = zoneNames(form.deliveryZoneIds, props.delivery, currentLanguage());
  const unit = form.settings.stockUnit;
  const typedCounts = form.variants.filter((row) => row.openingStock.trim() !== '');
  const stockLine =
    product !== null
      ? product.stockTracking === 'tracked' && props.canSell !== null
        ? cw('canSell', { n: withUnit(props.canSell, product.stockUnit) })
        : cw('untracked')
      : form.settings.batchTracked || form.settings.serialTracked
        ? cw('stockBatches')
        : manyItems(form)
          ? typedCounts.length > 0
            ? `${cw('stockPerItem')} · ${cw('stockCounted', {
                n: withUnit(
                  form.variants.reduce((sum, row) => sum + (Number(row.openingStock) || 0), 0),
                  unit,
                ),
              })}`
            : cw('stockUnset')
          : form.stock.box.trim() !== ''
            ? withUnit(form.stock.box.trim(), unit)
            : cw('stockUnset');
  const addOnsList = form.addOns
    .filter((addOn) => addOn.name.trim() !== '')
    .map((addOn) => `${addOn.name} ${cw('plusPrice', { n: String(Number(addOn.price) || 0) })}`)
    .join(' · ');
  const matrix = itemMatrix(form, ids);
  const differing = pricesDiffering(
    form.variants.map((row) => row.price),
    form.price,
  );
  const itemsLine = `${cw('itemsMade', {
    parts: matrix.parts
      .map((part) =>
        part.kind === 'design'
          ? cw(grouped ? 'partDesigns' : 'partPhotos', { n: part.count })
          : part.kind === 'size'
            ? cw('partSizes', { n: part.count })
            : part.kind === 'colour'
              ? cw('partColours', { n: part.count })
              : cw('partOther', { n: part.count, name: part.name }),
      )
      .join(' × '),
    n: matrix.items,
  })} · ${differing > 0 ? cw('pricesDiffer', { n: differing }) : cw('pricesSame')}`;
  const skuTyped = [
    ...(form.variants.length > 0 ? form.variants.map((row) => row.sku) : [form.sku]),
  ].filter((sku) => sku.trim() !== '');

  const tiles: Tile[] = [
    ...(grouped
      ? form.designs.map((design): Tile => {
          const photos = photosOf(form, design.key);
          return {
            kind: 'design',
            id: design.key,
            uri: thumbs.get(photos[0] ?? '') ?? null,
            text: shownName(design),
            sub: cw('photoCount', { n: photos.length }),
          };
        })
      : []),
    ...form.imageIds
      .filter((photoId) => !grouped || (form.photoDesigns[photoId] ?? null) === null)
      .map((photoId): Tile => ({
        kind: 'photo',
        id: photoId,
        uri: thumbs.get(photoId) ?? null,
        text: '',
        sub: (form.photoDesigns[photoId] ?? null) === null ? cw('plainPhoto') : '',
      })),
    ...(form.videoId
      ? [
          {
            kind: 'video' as const,
            id: form.videoId,
            uri: thumbs.get(form.videoId) ?? null,
            text: '',
            sub: grouped ? cw('video') : '',
          },
        ]
      : []),
    ...uploads.map((up): Tile => ({
      kind: 'upload',
      id: up.key,
      uri: up.uri,
      text: '',
      sub:
        up.stage === 'refused'
          ? uploadWord(up.reason)
          : up.stage === 'preparing'
            ? cw('upPreparing')
            : '',
      refused: up.stage === 'refused',
    })),
  ];

  const optionRows = form.splits
    .filter((split) => split.attributeId !== designAttributeId)
    .map((split) => ({
      attributeId: split.attributeId,
      chips: split.options.map((option) => ({
        value: option.value,
        pick: pickOf(option),
        image: option.swatchImage?.urls.thumbnail ?? null,
      })),
    }));
  const itemsCard = manyItems(form) && optionRows.length > 0;
  const room = mayAddOption(form);
  const adds: ('size' | 'colour' | 'other')[] = [
    ...(ready && sizeAttribute && !sizeSplit && room ? ['size' as const] : []),
    ...(ready && colourAttribute && !colourSplit && room ? ['colour' as const] : []),
    ...(room ? ['other' as const] : []),
  ];

  const view: FormView = {
    title: product ? cw('editProduct') : cw('newProduct'),
    sourceLine: shared
      ? source.videoCount > 0
        ? cw('sharedPhotosVideo', { n: source.photoCount, v: source.videoCount })
        : cw('sharedPhotos', { n: source.photoCount })
      : null,
    priceFirst: shared,
    grouped,
    designCount: form.designs.length,
    tiles,
    addIcon: shared ? 'add' : 'camera',
    // PF-01 draws no items card for photos alone (each its own item, priced and counted from আরও সেটিংস › স্টক); PF-02
    // draws it once an option splits them.
    priceNote: itemsCard,
    description: form.description,
    options: {
      title: ready ? cw('sizeColour') : cw('optionsHead'),
      rows: optionRows,
      adds,
      items: itemsCard ? itemsLine : null,
    },
    rows: {
      category: category
        ? form.categoryIds.length > 1
          ? cw('categoryMore', { name: category.name, more: form.categoryIds.length - 1 })
          : category.name
        : cw('uncategorized'),
      policy: policyText(form.paymentPolicy, form.advanceAmount, defaults.shopPaymentPolicy),
      // QD-01, QD-07: the rule's row, quiet when unset, in words when set.
      rule: ruleRowText(form.quantityRule, form.settings.stockUnit),
      more: addOnsList !== '' ? cw('addOnsLine', { list: addOnsList }) : cw('moreSub'),
    },
    problems,
    storageFull:
      storageFull === null
        ? null
        : {
            line: cw(
              !canBuy()
                ? 'storagePlay'
                : allows(hub.viewer, 'payments:manage')
                  ? 'storageLine'
                  : 'storageOwner',
              {
                used: sizeText(storageFull.used),
                limit: sizeText(storageFull.limit ?? storageFull.used),
              },
            ),
            addons: allows(hub.viewer, 'payments:manage'),
          },
    saving,
  };

  const moreView: MoreView = {
    stock: stockLine,
    addOns: addOnsList !== '' ? addOnsList : cw('addOnsUnset'),
    zones:
      form.deliveryZoneIds.length === 0
        ? cw(coversCountry(props.delivery) ? 'zonesCountry' : 'zonesAllShop')
        : cw('zonesSome', { zones: zones.join(', ') || String(form.deliveryZoneIds.length) }),
    // Decision 11: the product's own chart only; the category's is edited on the category screen.
    chart: form.chart.own ? cw('chartOwn') : cw('chartUnset'),
    unit: unitWord(unit),
    cost:
      product === null
        ? form.cost.trim() !== ''
          ? `৳${form.cost.trim()}`
          : cw('costUnset')
        : null,
    sku: skuTyped.length > 0 ? skuTyped.join(', ') : cw('skuAuto'),
    weight:
      form.weightKg.trim() !== '' ? cw('weightKg', { n: form.weightKg.trim() }) : cw('weightUnset'),
    active: form.active,
  };

  const canSellOf = new Map(
    (props.stock?.variants ?? [])
      .filter((row) => !row.retired)
      .map((row) => [keyOf(row.optionIds), withUnit(Number(row.available), unit)] as const),
  );
  const itemViews: ItemGroupView[] = itemGroups(form, designAttributeId).map((group) => {
    const design = form.designs.find((each) => each.key === group.design);
    return {
      key: group.design ?? 'none',
      cover: design ? (thumbs.get(photosOf(form, design.key)[0] ?? '') ?? null) : null,
      name: design ? shownName(design) : '',
      rows: group.rows.map((row) => ({
        ...row,
        canSell: canSellOf.get(keyOf(row.optionIds)) ?? null,
      })),
    };
  });
  const skuLines: SkuLine[] =
    form.variants.length > 0
      ? itemGroups(form, designAttributeId).flatMap((group) => {
          const design = form.designs.find((each) => each.key === group.design);
          const name = design ? shownName(design) : '';
          return group.rows.map((row) => {
            const variant = form.variants.find(
              (each) => keyOf(each.optionIds) === keyOf(row.optionIds),
            );
            return {
              key: keyOf(row.optionIds),
              label: [name, row.label].filter((part) => part !== '').join(' · '),
              sku: variant?.sku ?? '',
              barcode: variant?.barcode ?? '',
            };
          });
        })
      : [{ key: '', label: '', sku: form.sku, barcode: form.barcode }];

  return (
    <View style={styles.screen}>
      <FormBody
        view={view}
        form={form}
        onBack={() => {
          navigation.goBack();
        }}
        onMenu={() => {
          setSheet('menu');
        }}
        onTile={(tile) => {
          if (tile.kind === 'design') {
            const photos = photosOf(form, tile.id);
            setPhotoGroup(photos);
            setPhotoAt(photos[0] ?? null);
            setSheet('photo');
          } else if (tile.kind === 'photo') {
            setPhotoGroup([]);
            setPhotoAt(tile.id);
            setSheet('photo');
          } else if (tile.kind === 'video') {
            setForm((current) => ({ ...current, videoId: null }));
          } else if (tile.refused) {
            setUploads((before) => before.filter((up) => up.key !== tile.id));
          }
        }}
        onAdd={() => {
          setSheet('menu');
        }}
        onName={(name) => {
          setForm((current) => ({ ...current, name }));
        }}
        onPrice={(price) => {
          setForm((current) => ({ ...current, price }));
        }}
        onNames={() => {
          setSheet('names');
        }}
        onDescription={() => {
          setSheet('description');
        }}
        onAddOption={(kind) => {
          if (kind === 'other') openOption(null);
          else openSizeColour();
        }}
        onChangeOption={(attributeId) => {
          if (attributeId === ids.size || attributeId === ids.colour) openSizeColour();
          else openOption(attributeId);
        }}
        onItems={() => {
          setItemsOpen(true);
        }}
        onRow={(row) => {
          if (row === 'more') setMoreOpen(true);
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
        group={photoGroup}
        thumbs={thumbs}
        form={form}
        mayDesign={mayDesign(form) || form.designs.length > 0}
        onClose={() => {
          setSheet(null);
        }}
        onChoose={(photoId, choice) => {
          change((before) => withChoice(before, photoId, choice));
          setSheet(null);
        }}
        onRemove={(photoId) => {
          change((before) => withoutPhoto(before, photoId));
          setSheet(null);
        }}
      />
      <NamesSheet
        open={sheet === 'names'}
        form={form}
        thumbs={thumbs}
        onClose={() => {
          setSheet(null);
        }}
        onDone={(names) => {
          change((before) =>
            Object.entries(names).reduce(
              (state, [key, name]) => withTypedName(state, key, name),
              before,
            ),
          );
          setSheet(null);
        }}
      />
      <SizeColourSheet
        open={sheet === 'options'}
        draft={optionsDraft}
        sizes={[...READY_SIZES]}
        parts={{
          photos: form.designs.length,
          others: form.splits
            .filter(
              (split) =>
                split.attributeId !== designAttributeId &&
                split.attributeId !== ids.size &&
                split.attributeId !== ids.colour,
            )
            .map((split) => ({ name: split.name, count: split.options.length })),
        }}
        video={form.videoId !== null}
        colours={colourAttribute !== undefined}
        canOther={room}
        busy={busy}
        onDraft={setOptionsDraft}
        onOtherColour={() => {
          setColourDraft(BLANK_COLOUR);
          setSheet('colour');
        }}
        onOtherOption={() => {
          openOption(null);
        }}
        onClose={() => {
          setSheet(null);
        }}
        onDone={applySizeColour}
      />
      <ColourSheet
        open={sheet === 'colour'}
        draft={colourDraft}
        photos={photoPicks}
        uploading={swatchUploading}
        onDraft={setColourDraft}
        onShade={() => {
          setSheet('shade');
        }}
        onNewPicture={() => {
          void newSwatchPicture().then((pick) => {
            if (pick) setColourDraft((before) => ({ ...before, picture: pick }));
          });
        }}
        onClose={() => {
          setSheet('options');
        }}
        onAdd={(choice) => {
          setOptionsDraft((before) => ({
            ...before,
            colours: [
              choice,
              ...before.colours.filter((each) => !sameText(each.value, choice.value)),
            ],
            chosenColours: [
              ...before.chosenColours.filter((each) => !sameText(each, choice.value)),
              choice.value,
            ],
          }));
          setSheet('options');
        }}
      />
      <ShadeSheet
        open={sheet === 'shade'}
        hex={colourDraft.hex}
        onClose={() => {
          setSheet('colour');
        }}
        onDone={(hex) => {
          setColourDraft((before) => ({ ...before, mode: 'colour', hex }));
          setSheet('colour');
        }}
      />
      <OptionSheet
        open={sheet === 'custom'}
        draft={optionDraft}
        busy={busy}
        onDraft={setOptionDraft}
        onClose={() => {
          setSheet(null);
        }}
        onDone={applyOption}
      />
      <PictureSheet
        open={sheet === 'pictures'}
        title={pictures?.title ?? ''}
        values={pictures?.values ?? []}
        photos={photoPicks}
        uploading={swatchUploading}
        busy={busy}
        onValues={(values) => {
          setPictures((before) => (before ? { ...before, values } : before));
        }}
        onNewPicture={(valueId) => {
          void newSwatchPicture().then((pick) => {
            if (pick)
              setPictures((before) =>
                before
                  ? {
                      ...before,
                      values: before.values.map((each) =>
                        each.id === valueId ? { ...each, picture: pick } : each,
                      ),
                    }
                  : before,
              );
          });
        }}
        onClose={() => {
          setSheet(null);
          setPictures(null);
        }}
        onDone={applyPictures}
      />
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
      <DescriptionSheet
        open={sheet === 'description'}
        value={form.description}
        name={form.name}
        cover={thumbs.get(form.imageIds[0] ?? form.videoId ?? '') ?? null}
        onClose={() => {
          setSheet(null);
        }}
        onDone={(description) => {
          setForm((current) => ({ ...current, description }));
          setSheet(null);
        }}
      />
      <PolicySheet
        open={sheet === 'policy'}
        policy={form.paymentPolicy}
        advance={form.advanceAmount}
        shop={defaults.shopPaymentPolicy}
        onClose={() => {
          setSheet(null);
        }}
        onDone={(paymentPolicy, advanceAmount) => {
          setForm((current) => ({ ...current, paymentPolicy, advanceAmount }));
          setSheet(null);
        }}
      />
      <QuantityRuleSheet
        open={sheet === 'rule'}
        draft={form.quantityRule}
        price={Number(form.price) || 0}
        stockUnit={form.settings.stockUnit}
        onClose={() => {
          setSheet(null);
        }}
        onDone={(quantityRule) => {
          setForm((current) => ({ ...current, quantityRule }));
          setSheet(null);
        }}
      />
      <Sheet
        open={sheet === 'menu'}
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
      <MorePage
        open={moreOpen}
        view={moreView}
        addOns={form.addOns}
        thumbs={thumbs}
        photos={form.imageIds.map((id) => ({ id, uri: thumbs.get(id) ?? null }))}
        onNewPicture={newAddOnPicture}
        stockBox={form.stock.box}
        unit={unit}
        cost={form.cost}
        weight={form.weightKg}
        skus={skuLines}
        stockError={manyItems(form) ? undefined : problems.stock}
        onClose={() => {
          setMoreOpen(false);
        }}
        onStockRow={() => {
          // C2: a saved product's stock is added in the stock page's own sheet (D-20…D-22).
          if (product !== null) {
            setAdding(true);
            return null;
          }
          if (form.settings.batchTracked || form.settings.serialTracked) {
            hub.toast(cw('stockBatches'));
            return null;
          }
          if (manyItems(form)) {
            setItemsOpen(true);
            return null;
          }
          return 'box';
        }}
        onStockBox={(box) => {
          setForm((current) => ({ ...current, stock: { box } }));
        }}
        onAddOns={(addOns) => {
          setForm((current) => ({ ...current, addOns }));
        }}
        onZones={() => {
          setSheet('zones');
        }}
        onChart={() => {
          setChartOpen(true);
        }}
        onUnit={(stockUnit) => {
          setForm((current) => ({ ...current, settings: { ...current.settings, stockUnit } }));
        }}
        onCost={(cost) => {
          setForm((current) => ({ ...current, cost }));
        }}
        onSkus={(lines) => {
          setForm((current) =>
            current.variants.length > 0
              ? {
                  ...current,
                  variants: current.variants.map((row) => {
                    const line = lines.find((each) => each.key === keyOf(row.optionIds));
                    return line
                      ? { ...row, sku: line.sku.trim(), barcode: line.barcode.trim() }
                      : row;
                  }),
                }
              : {
                  ...current,
                  sku: lines[0]?.sku.trim() ?? '',
                  barcode: lines[0]?.barcode.trim() ?? '',
                },
          );
        }}
        onWeight={(weightKg) => {
          setForm((current) => ({ ...current, weightKg }));
        }}
        onActive={(active) => {
          setForm((current) => ({ ...current, active }));
        }}
      >
        <ZonesSheet
          open={sheet === 'zones'}
          chosen={form.deliveryZoneIds}
          delivery={props.delivery}
          onClose={() => {
            setSheet(null);
          }}
          onDone={(deliveryZoneIds) => {
            setForm((current) => ({ ...current, deliveryZoneIds }));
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
      </MorePage>
      <ItemsPage
        open={itemsOpen}
        count={form.variants.length}
        price={form.price}
        groups={itemViews}
        saved={product !== null}
        error={problems.items ?? (manyItems(form) ? problems.stock : undefined)}
        onClose={() => {
          setItemsOpen(false);
        }}
        onPrice={(optionIds, price) => {
          setForm((current) => ({
            ...current,
            variants: withItem(current.variants, optionIds, { price }),
          }));
        }}
        onStock={(optionIds, openingStock) => {
          setForm((current) => ({
            ...current,
            variants: withItem(current.variants, optionIds, { openingStock }),
          }));
        }}
        onEvery={(patch) => {
          setForm((current) => ({ ...current, variants: withEveryItem(current.variants, patch) }));
        }}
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
      {limits.element}
    </View>
  );
}

/** ATR-16: sizes as the shop's Size options: a value it has comes back as it is, a new one is added. */
async function resolveSizes(
  api: Pick<CatalogueApi, 'addOptions'>,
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

/**
 * One tile of the photo strip: a design (PF-02: its cover, its typed name, how many photos), a photo (PF-01), the video,
 * or an upload under way or refused.
 */
export interface Tile {
  kind: 'design' | 'photo' | 'video' | 'upload';
  id: string;
  uri: string | null;
  /** A design's typed name ('' for none). */
  text: string;
  /** The line under it: a design's photo count, a plain photo's, the video's, an upload's state. */
  sub: string;
  refused?: boolean;
}

/** A row of the options' chips (PF-02): an option's values, each with its swatch. */
export interface OptionRowView {
  attributeId: string;
  chips: { value: string; pick: SwatchPick; image: string | null }[];
}

/** What the form shows, worked out by its screen (the preview build gives the sketch's). */
export interface FormView {
  title: string;
  sourceLine: string | null;
  priceFirst: boolean;
  /** PF-02: the strip shows designs (a design holds several photos, or has a typed name). */
  grouped: boolean;
  designCount: number;
  tiles: Tile[];
  addIcon: 'camera' | 'add';
  /** PF-02: "· সবগুলোর, আলাদা হলে নিচে" after the price, once there are several items. */
  priceNote: boolean;
  description: string;
  options: {
    title: string;
    rows: OptionRowView[];
    adds: ('size' | 'colour' | 'other')[];
    /** The amber card's line, once there are several items. */
    items: string | null;
  };
  rows: Record<'category' | 'policy' | 'more', string> & { rule: { text: string; set: boolean } };
  problems: Partial<
    Record<'photo' | 'name' | 'price' | 'variants' | 'items' | 'stock' | 'advance', string>
  >;
  storageFull: { line: string; addons: boolean } | null;
  saving: boolean;
  /** The preview build draws the price field as being typed in, as the sketch does. */
  focus?: 'price' | null;
}

/** PF-01, PF-02 (and SH-15) as drawn: the photos, name, price, description, options and the three rows. */
export function FormBody(props: {
  view: FormView;
  form: Pick<ProductForm, 'name' | 'price'>;
  onBack: () => void;
  onMenu: () => void;
  onTile: (tile: Tile) => void;
  onAdd: () => void;
  onName: (name: string) => void;
  onPrice: (price: string) => void;
  onNames: () => void;
  onDescription: () => void;
  onAddOption: (kind: 'size' | 'colour' | 'other') => void;
  onChangeOption: (attributeId: string) => void;
  onItems: () => void;
  onRow: (row: 'category' | 'policy' | 'rule' | 'more') => void;
  onSave: () => void;
  onAddons: () => void;
  onPhotos: () => void;
  /** The preview build opens the form scrolled down (QD-01, QD-07: the rule's row in view). */
  initialScroll?: number;
}): React.JSX.Element {
  const { view } = props;
  const insets = useSafeAreaInsets();
  const tile = view.grouped ? 88 : 72;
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
      after={view.priceNote ? cw('priceAll') : undefined}
      max={12}
    />
  );
  const addLabel: Record<'size' | 'colour' | 'other', string> = {
    size: cw('addSize'),
    colour: cw('addColour'),
    other: cw('addOther'),
  };
  return (
    <View style={{ flex: 1 }}>
      <AppBar
        title={view.title}
        onBack={props.onBack}
        actions={[{ icon: 'more', label: cw('more'), onPress: props.onMenu }]}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        // The preview build may open further down than the page's own end, as the sketch draws it.
        contentContainerStyle={{
          paddingBottom: 100 + insets.bottom + (props.initialScroll ?? 0),
        }}
        contentOffset={props.initialScroll ? { x: 0, y: props.initialScroll } : undefined}
      >
        {view.sourceLine ? (
          <View style={styles.source}>
            <Icon name="image" size={20} color="#0a5953" />
            <T size={13} color="#0a5953">
              {view.sourceLine}
            </T>
          </View>
        ) : null}
        <T size={14} weight={700} style={styles.sec}>
          {view.grouped ? cw('designsHead') : cw('photosOrVideo')}{' '}
          <T size={12.5} color={color.onSurfaceVariant}>
            {view.grouped ? cw('designsCount', { n: view.designCount }) : cw('firstIsCover')}
          </T>
        </T>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.tiles, { gap: view.grouped ? 10 : 8 }]}
        >
          {view.tiles.map((each) => (
            <Pressable
              key={each.id}
              accessibilityRole="button"
              onPress={() => {
                props.onTile(each);
              }}
              style={{ width: tile }}
            >
              <View style={[styles.tileBox, { width: tile, height: tile }]}>
                {each.uri ? (
                  <Image source={{ uri: each.uri }} style={{ width: tile, height: tile }} />
                ) : null}
                {each.kind === 'video' ? (
                  <View style={styles.play}>
                    <Icon name="play" size={24} color="#fff" />
                  </View>
                ) : null}
                {each.kind === 'upload' && !each.refused ? (
                  <View style={styles.uploading}>
                    <ActivityIndicator color="#fff" />
                  </View>
                ) : null}
                {each.refused ? (
                  <View style={[styles.uploading, { backgroundColor: 'rgba(186,26,26,0.7)' }]}>
                    <Icon name="close" size={20} color="#fff" />
                  </View>
                ) : null}
              </View>
              {each.text !== '' ? (
                <T size={12.5} weight={700} lines={1} style={{ marginTop: 3 }}>
                  {each.text}
                </T>
              ) : null}
              {each.sub !== '' ? (
                <T
                  size={11.5}
                  color={each.refused ? color.error : color.onSurfaceVariant}
                  lines={1}
                  style={each.text === '' ? { marginTop: 3 } : null}
                >
                  {each.sub}
                </T>
              ) : null}
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cw('addPhoto')}
            onPress={props.onAdd}
            style={[styles.addTile, { width: tile, height: tile }]}
          >
            <Icon name={view.addIcon} size={20} color={color.primary} />
            <T size={11} weight={700} color={color.primary}>
              {view.grouped ? cw('addDesignTile') : cw('addTile')}
            </T>
          </Pressable>
        </ScrollView>
        {view.grouped ? (
          <View style={styles.hintGrouped}>
            <T size={12.5} color={color.onSurfaceVariant} line={1.45}>
              {`${cw('groupedHint')} · `}
            </T>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={props.onNames}>
              <T size={12.5} weight={700} color={color.primary} line={1.45}>
                {cw('nameLink')}
              </T>
            </Pressable>
          </View>
        ) : (
          <T size={12.5} color={color.onSurfaceVariant} line={1.45} style={styles.hint}>
            {cw('designsHint')}
          </T>
        )}
        {view.problems.photo ? (
          <T size={12.5} color={color.error} style={{ paddingTop: 4, paddingHorizontal: 20 }}>
            {view.problems.photo}
          </T>
        ) : null}
        <View style={{ height: 16 }} />
        {view.priceFirst ? [priceField, nameField] : [nameField, priceField]}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={cw('descriptionOpt')}
          onPress={props.onDescription}
          style={styles.descBox}
        >
          <View style={styles.descLabel} pointerEvents="none">
            <T size={12} color={color.onSurfaceVariant} line={1.3} clip>
              {cw('descriptionOpt')}
            </T>
          </View>
          {view.description.trim() === '' ? (
            <T size={16} color={color.onSurfaceVariant} line={1.5}>
              {cw('descriptionTap')}
            </T>
          ) : (
            <T size={16} line={1.5} lines={2}>
              {view.description.trim()}
            </T>
          )}
        </Pressable>
        <View style={{ height: 6 }} />
        <T size={14} weight={700} style={styles.sec}>
          {view.options.title}
        </T>
        {view.options.rows.map((row, at) => (
          <View key={row.attributeId} style={[styles.optionRow, at > 0 ? { paddingTop: 6 } : null]}>
            {row.chips.map((chip) => (
              <ValueChip
                key={chip.value}
                label={chip.value}
                on
                pick={chip.pick}
                image={chip.image}
              />
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                props.onChangeOption(row.attributeId);
              }}
              style={styles.change}
            >
              <T size={14} weight={600} color={color.primary}>
                {cw('change')}
              </T>
            </Pressable>
          </View>
        ))}
        {view.options.adds.length > 0 ? (
          <View style={[styles.addRow, view.options.rows.length > 0 ? { paddingTop: 6 } : null]}>
            {view.options.adds.map((kind) => (
              <DashChip
                key={kind}
                label={addLabel[kind]}
                onPress={() => {
                  props.onAddOption(kind);
                }}
              />
            ))}
          </View>
        ) : null}
        {view.problems.variants ? (
          <T size={12.5} color={color.error} style={{ paddingTop: 6, paddingHorizontal: 20 }}>
            {view.problems.variants}
          </T>
        ) : null}
        {view.options.items !== null ? (
          <View style={styles.itemsCard}>
            <OpenRow
              title={cw('itemsTitle')}
              sub={view.problems.items ?? view.problems.stock ?? view.options.items}
              subColor={view.problems.items || view.problems.stock ? color.error : undefined}
              onPress={props.onItems}
            />
          </View>
        ) : null}
        <View style={{ height: 6 }} />
        <OpenRow
          title={cw('category')}
          sub={view.rows.category}
          onPress={() => {
            props.onRow('category');
          }}
        />
        <OpenRow
          title={cw('policyRow')}
          sub={view.problems.advance ?? view.rows.policy}
          subColor={view.problems.advance ? color.error : undefined}
          onPress={() => {
            props.onRow('policy');
          }}
        />
        {/* QD-01, QD-07: বেশি নিলে ছাড়, under the payment policy and above আরও সেটিংস. */}
        <OpenRow
          title={cw('qdRow')}
          sub={view.rows.rule.text}
          subColor={view.rows.rule.set ? '#14521a' : undefined}
          subWeight={view.rows.rule.set ? 600 : undefined}
          onPress={() => {
            props.onRow('rule');
          }}
        />
        <OpenRow
          title={cw('moreRow')}
          sub={
            view.options.items === null && view.problems.stock
              ? view.problems.stock
              : view.rows.more
          }
          subColor={view.options.items === null && view.problems.stock ? color.error : undefined}
          onPress={() => {
            props.onRow('more');
          }}
        />
      </ScrollView>
      {/* D-38, PL-14: the card stands over the form, 6dp above its foot, as the sketch's (bottom 96). */}
      {view.storageFull ? (
        <View style={[styles.full, { bottom: 96 + Math.max(0, insets.bottom - 20) }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="warn" size={20} color="#410002" />
            <T size={15} weight={700} color="#410002" clip>
              {cw('storageFull')}
            </T>
          </View>
          <T size={13.5} color="#410002" style={{ marginTop: 4 }}>
            {view.storageFull.line}
          </T>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            {/* PL-14 (PLAY-RELEASE-PLAN §2): the Play build offers no add-on to buy. */}
            {view.storageFull.addons && canBuy() ? (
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

/**
 * D-08, PF-03: what a photo is: its own design, another photo of a design (which one, by its cover), not a design, or
 * removed. Opened from a design with several photos, it asks which photo first.
 */
export function PhotoSheet(props: {
  open: boolean;
  photoId: string | null;
  /** The tapped design's photos when it has several; empty for one photo. */
  group: readonly string[];
  thumbs: ReadonlyMap<string, string>;
  form: ProductForm;
  mayDesign: boolean;
  onClose: () => void;
  onChoose: (photoId: string, choice: PhotoChoice) => void;
  onRemove: (photoId: string) => void;
  /** The preview build opens it as the sketch draws it (PF-03: another photo of the first design). */
  initialChoice?: PhotoChoice;
}): React.JSX.Element {
  const [selected, setSelected] = useState<string | null>(null);
  const [choice, setChoice] = useState<PhotoChoice>({ kind: 'own' });
  const [wasOpen, setWasOpen] = useState(false);
  const designOf = (photoId: string | null): string | null =>
    photoId ? (props.form.photoDesigns[photoId] ?? null) : null;
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) {
      setSelected(props.photoId);
      setChoice(
        props.initialChoice ??
          (designOf(props.photoId) === null ? { kind: 'not' } : { kind: 'own' }),
      );
    }
  }
  const current = designOf(selected);
  const others = props.form.designs.filter((design) => design.key !== current);
  const cover = (key: string): string | null =>
    props.thumbs.get(photosOf(props.form, key)[0] ?? '') ?? null;
  return (
    <Sheet open={props.open} onClose={props.onClose}>
      <View style={styles.photoHead}>
        <Thumb uri={selected ? (props.thumbs.get(selected) ?? null) : null} size={56} radius={12} />
        <T size={18} weight={700}>
          {cw('photoTitle')}
        </T>
      </View>
      {props.group.length > 1 ? (
        <View style={styles.whichRow}>
          <T size={13} color={color.onSurfaceVariant}>
            {cw('whichPhoto')}
          </T>
          {props.group.map((photoId) => (
            <Pressable
              key={photoId}
              accessibilityRole="radio"
              accessibilityState={{ checked: photoId === selected }}
              onPress={() => {
                setSelected(photoId);
              }}
              style={[styles.whichPhoto, photoId === selected ? styles.whichOn : null]}
            >
              <Thumb uri={props.thumbs.get(photoId) ?? null} size={36} radius={8} />
            </Pressable>
          ))}
        </View>
      ) : null}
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
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: choice.kind === 'same' }}
            onPress={() => {
              if (others[0]) setChoice({ kind: 'same', key: others[0].key });
            }}
            style={[styles.same, choice.kind === 'same' ? styles.sameOn : null]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={[styles.radio, choice.kind === 'same' ? styles.radioOn : null]} />
              <View style={{ flex: 1 }}>
                <T size={15} weight={600}>
                  {cw('photoSame')}
                </T>
                <T size={13} color={color.onSurfaceVariant}>
                  {cw('photoSameSub')}
                </T>
              </View>
            </View>
            {choice.kind === 'same' ? (
              <View style={styles.sameChips}>
                {others.map((design) => (
                  <Pressable
                    key={design.key}
                    accessibilityRole="radio"
                    accessibilityLabel={shownName(design) || design.key}
                    accessibilityState={{ checked: choice.key === design.key }}
                    onPress={() => {
                      setChoice({ kind: 'same', key: design.key });
                    }}
                    style={[styles.which, choice.key === design.key ? styles.whichChosen : null]}
                  >
                    <Thumb uri={cover(design.key)} size={28} radius={14} />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </Pressable>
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
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (selected) props.onRemove(selected);
        }}
        style={{ paddingTop: 4, paddingHorizontal: 20, paddingBottom: 12, alignSelf: 'flex-start' }}
      >
        <T size={14} weight={600} color={color.error}>
          {cw('photoRemove')}
        </T>
      </Pressable>
      <View style={{ paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          onPress={() => {
            if (selected) props.onChoose(selected, choice);
          }}
        />
      </View>
    </Sheet>
  );
}

/** D-09, PF-13: the designs' names: optional; a typed name shows for shoppers too, none shows none. */
export function NamesSheet(props: {
  open: boolean;
  form: ProductForm;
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
        Object.fromEntries(props.form.designs.map((design) => [design.key, shownName(design)])),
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
            placeholder={cw('noName')}
            max={80}
            style={{ flex: 1, marginHorizontal: 0, marginBottom: 0 }}
          />
        </View>
      ))}
      <View style={{ paddingTop: 8, paddingHorizontal: 16 }}>
        <Btn
          label={cw('ok')}
          onPress={() => {
            props.onDone(names);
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
  sec: { paddingTop: 10, paddingHorizontal: 20, paddingBottom: 6 },
  tiles: { gap: 8, paddingHorizontal: 16, paddingBottom: 4 },
  tileBox: formStyles.tileBox,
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
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#9fb0ae',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  hint: { paddingTop: 4, paddingHorizontal: 20 },
  hintGrouped: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: 2, paddingHorizontal: 20 },
  descBox: {
    minHeight: 56,
    marginHorizontal: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: color.outline,
    borderRadius: 8,
    paddingTop: 14,
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  descLabel: {
    position: 'absolute',
    top: -10,
    left: 10,
    paddingHorizontal: 4,
    backgroundColor: color.surface,
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  change: { height: 34, justifyContent: 'center', paddingHorizontal: 10 },
  addRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 },
  itemsCard: {
    marginTop: 10,
    marginHorizontal: 16,
    paddingVertical: 2,
    borderRadius: 16,
    backgroundColor: '#fff8e5',
    borderWidth: 1,
    borderColor: '#f2d38a',
  },
  whichRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  whichPhoto: { borderRadius: 10, borderWidth: 2, borderColor: 'transparent' },
  whichOn: { borderColor: color.primary },
  same: {
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: color.surfaceLow,
  },
  sameOn: {
    backgroundColor: '#e6f4f1',
    borderWidth: 2,
    borderColor: color.primary,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  which: {
    height: 36,
    paddingLeft: 4,
    paddingRight: 10,
    borderRadius: 18,
    justifyContent: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#c3cdcb',
  },
  whichChosen: { backgroundColor: '#e6f4f1', borderWidth: 2, borderColor: color.primary },
  full: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 40,
    elevation: 4,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: '#ffdad6',
  },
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
    paddingTop: 10,
    paddingLeft: 34,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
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
