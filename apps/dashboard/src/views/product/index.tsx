import { useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ApiClientError } from '@lytronix/api-client';
import { formatTaka } from '@lytronix/ui';
import {
  AttributeDataType,
  MAX_VARIANT_ATTRIBUTES,
  MAX_VARIANTS_PER_PRODUCT,
  MediaKind,
  OfferState,
  Permission,
  ProductKind,
  SerialFormat,
  shownDesignName,
  StockEditReason,
  StockTracking,
  TutorialScreen,
  type ProductFormField,
} from '@lytronix/validators';
import { useTaxClasses } from '@/api/tax-classes';
import { useTourMark } from '@/api/tour-steps';
import {
  useAddOptions,
  useAttributes,
  useProductDefaults,
  useProductStock,
} from '@/api/attributes';
import { coversCountry, useDeliverySettings } from '@/api/delivery';
import { useCategories, useProductRoom } from '@/api/catalogue';
import { usePresets } from '@/api/shop-setup';
import { unusedMedia } from '@/api/media';
import {
  useComboQuote,
  useCreateProduct,
  useDuplicateProduct,
  useProduct,
  useProductCombos,
  useRemoveProduct,
  useSaveProduct,
} from '@/api/products';
import { useAddStocks } from '@/api/stock';
import { credits } from '@/lib/money';
import { quickAdditions, quickTotal } from '@/lib/quick-stock';
import { BalanceNote } from '@/components/balance-note';
import { ErrorBanner } from '@/components/error-banner';
import { ActionBar } from '@/components/ui/action-bar';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { PickField } from '@/components/ui/field';
import { EmptyState } from '@/components/ui/empty-state';
import { Sheet } from '@/components/ui/sheet';
import { SkeletonRows } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useErrorText } from '@/hooks/use-error-text';
import { useToast } from '@/hooks/use-toast';
import {
  changedParts,
  comboQuoteBody,
  createBody,
  formOf,
  isDirty,
  NEW_PRODUCT,
  problemsOf,
  withDesignIds,
  withIds,
  withSaved,
  type ProductForm,
} from '@/lib/product-form';
import {
  applyDefaults,
  TYPE_SETTINGS,
  type ProductSettings,
  type TypeSetting,
} from '@/lib/product-settings';
import { requestIdOf } from '@/lib/help-line';
import { extraOptionTypes, stockTotal } from '@/lib/short-edit';
import { keyOf, overLimit, reconcile, type SplitAttribute } from '@/lib/variant-matrix';
import {
  addOnsList,
  colourAttributeOf,
  colourChoices,
  differingPrices,
  groupedStrip,
  itemFactors,
  itemRows,
  newStockSummary,
  optionRoom,
  skuSummary,
  stripTiles,
  typedItemPrice,
  v2Body,
  withAddOnsList,
  withSplit,
  withTypedNames,
} from '@/lib/product-form-v2';
import {
  countsStock,
  madeToOrderBefore,
  quickBody,
  quickStockMode,
  quickStockProblems,
  rowFor,
  sameForAll,
  sizePreset,
  withRowStock,
} from '@/lib/quick-add';
import type { ProductDefaults } from '@/types/attribute';
import { useBalanceGate } from '@/hooks/use-balance-gate';
import { allows } from '@/shell/hubs';
import { useSamplesLeaveOnAdd } from './samples-leave';
import { useShell } from '@/shell/shell-context';
import { ShellPage } from '@/shell/shell-page';
import type { ProductDetail } from '@/types/product';
import { ProductLimitBanner } from '@/views/products/product-limit-banner';
import { useLimitSpent } from '@/api/over-quota';
import {
  balanceAfterShort,
  creditsFellShort,
  limitSheetOf,
  ownerOnly,
  ownerOnlyLimit,
  takaOfCredits,
  trialLimitOf,
} from '@/lib/over-limit';
import { credits as creditWords } from '@/lib/money';
import { ProductLimitSheet, type ProductAsk } from './over-limit-sheet';
import { StockTag } from '@/views/products/product-row';
import { StatusTag } from '@/components/ui/status-tag';
import { ComboDeliveryCard, ComboOutBanners, ComboPartsCard, KindCard } from './combo-card';
import { EditLead, SavedStock } from './edit-more';
import { CombosSheet } from './combos-sheet';
import { InCombosDialog } from './in-combos-dialog';
import { combosIn } from './in-combos';
import { ArchivedProduct } from './archived-product';
import { BasicsCard } from './basics-card';
import { CategoryPicker } from './category-picker';
import {
  AddSizesButton,
  ComboLink,
  Description,
  MadeToOrderLine,
  NamePrice,
  PhotoMenuSheet,
  QuickCard,
  QuickCategory,
  QuickFee,
  QuickMore,
  QuickPhotos,
  QuickStock,
  SizeSheet,
  SplitChips,
} from './quick-add';
import { ZonesSheet } from './zones-sheet';
import { SavedSheet } from './saved-sheet';
import { OfferCards } from './offer-card';
import { MediaSheet } from './media-sheet';
import { PhotoStrip } from './photo-strip';
import { useProductMedia } from './product-media';
import { usePhotoDesigns } from './use-photo-designs';
import { photosOf, withDesignWord } from '@/lib/photo-designs';
import { StorageFullBanner } from './storage-full-banner';
import { AddOnsCard } from './addons-card';
import { MoreSettings } from './more-settings';
import { useTrackingChoice } from './made-to-order';
import { RemoveDialog } from './remove-dialog';
import { SizeChartSheet } from './size-chart-sheet';
import { StockCard, StockSheets, type StockSheet } from './stock-card';
import { StockChangeSheets } from './stock-change';
import { StockDeliveryCard } from './stock-delivery-card';
import { isMeasured, useFieldNames } from './stock-words';
import { DefaultsLine, TypeBanner, UpfrontCard, WhyCard } from './type-cards';
import { VariantsCard, type StockKind } from './variants-card';
import {
  AddOnsPanel,
  DashButton,
  DescriptionBox,
  Gap,
  ItemsLink,
  ItemsTable,
  MoreCardV2,
  MoreRowV2,
  StripV2,
} from './form-v2';
import { useFactorsText } from './form-v2-words';
import {
  AmountSheet,
  ColourSheet,
  DescriptionSheet,
  NamesSheet,
  OptionSheet,
  PicturesSheet,
  SizeColourSheet,
  SkuSheet,
  StockBoxSheet,
  UnitSheet,
} from './form-v2-sheets';
import { PolicyField } from './policy-field';
import { QuantityRuleField } from './quantity-rule-field';
import { AdjustRow } from './stock-delivery-card';
import { OptionNameTaken, splitOf, useOptionWriter, type ColourPick } from './use-option-writer';

/**
 * The product editor (TENANT-DASHBOARD-DESIGN §7.4, the prototype's `product` and Parts 13 and 14's states): Basics,
 * More settings with Duplicate, Archive and Delete, the product link, one Save, and the question before leaving with
 * something unsaved (Slice 11.7a); options and variants (Slice 11.7b). An archived product opens its own page with
 * Restore. `first` is the shop's first landing after it was made (`oe-first`), now the add form as any visit shows it
 * (ONBOARDING-FLOW-DESIGN §7.9).
 * Onboarding ease (§7.50a, the owner 2026-11-30): add AND edit open the short form; `full` (or পুরো এডিটর) opens today's
 * long editor.
 */
export function ProductEditor({
  productId,
  first = false,
  full = false,
}: {
  productId: string | null;
  first?: boolean;
  full?: boolean;
}): React.JSX.Element {
  const { t } = useTranslation('shop');
  const product = useProduct(productId);
  const navigate = useNavigate();
  const { slug } = useShell();
  // A new product saved, then "আরেকটা প্রোডাক্ট যোগ করুন" (`pq-saved`): a fresh form, from the top.
  const [round, setRound] = useState(0);
  // ONBOARDING-FLOW-DESIGN §7.9: the first landing is the add form as any visit shows it; ?first=1 still drops from the
  // address, so older links keep working. §7.10: opening the add form takes the sample products away.
  useSamplesLeaveOnAdd(productId === null);
  // §7.11: the tour's end reached (the tour sends ?first=1; the server records the shop's owner only).
  useTourMark('first_landing', 'reached', first && productId === null);
  useEffect(() => {
    if (first) {
      void navigate({
        to: '/$shop/products/new',
        params: { shop: slug },
        search: {},
        replace: true,
      });
    }
  }, [first, navigate, slug]);
  if (productId !== null && product.isPending) {
    return (
      <ShellPage>
        <Card flush>
          <SkeletonRows count={4} />
        </Card>
      </ShellPage>
    );
  }
  if (productId !== null && product.isError) {
    const missing = product.error instanceof ApiClientError && product.error.code === 'not_found';
    return (
      <ShellPage>
        {missing ? (
          <Card>
            <EmptyState icon="tag">{t('notFound')}</EmptyState>
          </Card>
        ) : (
          <ErrorBanner error={product.error} />
        )}
      </ShellPage>
    );
  }
  if (product.data?.archived) return <ArchivedProduct product={product.data} />;
  return (
    <ProductPage
      key={product.data?.id ?? `new-${String(round)}`}
      product={product.data ?? null}
      full={full}
      onAnother={() => {
        setRound((current) => current + 1);
      }}
    />
  );
}

/** How long the price rests before the combo's figures follow it. */
const PRICE_REST_MS = 300;

/** The ways an edit can stop short: the shop at its limit, or a part the server refused (Part 13). */
type Stop =
  | { kind: 'limit'; refused: boolean }
  | { kind: 'parts'; parts: { part: string; message: string; error: unknown }[] };

function ProductPage({
  product,
  full,
  onAnother,
}: {
  product: ProductDetail | null;
  full: boolean;
  onAnother: () => void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation('shop');
  const fieldNames = useFieldNames();
  const errorText = useErrorText();
  const navigate = useNavigate();
  const { slug, viewer, showToast } = useShell();
  const mayManage = allows(viewer, [Permission.ProductsManage]);
  const { t: shell } = useTranslation('shell');
  // The owner, 2026-11-19 (`bg-products`): a new product, or a copy, costs pay-as-you-go's fee; a balance that can't
  // cover it greys Save and Duplicate out and says why. A refusal anyway (the balance moved) is said too.
  const productShort = useBalanceGate().product();
  const [balanceRefusal, setBalanceRefusal] = useState<ApiClientError | null>(null);
  const [saved, setSaved] = useState<ProductForm>(() =>
    product ? withDesignWord(formOf(product), t('pdDesign')) : NEW_PRODUCT,
  );
  const [form, setForm] = useState<ProductForm>(saved);
  const [tried, setTried] = useState(false);
  const [serverProblems, setServerProblems] = useState<Record<string, string>>({});
  // The server's problems with the options, variants and descriptions, by field ("variants.2.sku").
  const [matrixProblems, setMatrixProblems] = useState<Record<string, string>>({});
  const [stop, setStop] = useState<Stop | null>(null);
  // OVER-QUOTA-ORDERS-DESIGN OQ-P1, OQ-P8, OQ-P9: the sheet a save past the plan's products or storage asks with, and
  // what its yes does (the same save again, with the credits it showed).
  const [limitAsk, setLimitAsk] = useState<{
    ask: ProductAsk;
    yes: (credits: number) => void;
  } | null>(null);
  const [limitFailure, setLimitFailure] = useState<unknown>(null);
  const limitSpent = useLimitSpent();
  const [removing, setRemoving] = useState<'archive' | 'hard' | null>(null);
  const [picking, setPicking] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  // PST-06: the type settings changed by hand, which another type's defaults never overwrite, and the last defaults
  // applied, so a category bringing other ones is told apart.
  const touched = useRef(new Set<TypeSetting>());
  const applied = useRef<ProductDefaults | null>(null);
  const [typeChange, setTypeChange] = useState<{ text: string; before: ProductSettings } | null>(
    null,
  );
  const room = useProductRoom();
  const taxes = useTaxClasses();
  const presets = usePresets();
  const categories = useCategories();
  const attributes = useAttributes();
  // PST-02, PST-06: a new product is what its primary category's type, or the shop's, makes it; either way, its
  // suggested attributes come from there.
  const defaults = useProductDefaults(form.primaryCategoryId);
  // The Stock card follows stock's permissions (agreed in the 11.7c read).
  const mayReadStock = allows(viewer, [Permission.InventoryRead]);
  const mayManageStock = allows(viewer, [Permission.InventoryManage]);
  const [stockSheet, setStockSheet] = useState<StockSheet | null>(null);
  const stock = useProductStock(product?.id ?? null, { enabled: mayReadStock });
  const kind: StockKind = {
    tracked: form.settings.stockTracking === StockTracking.Tracked,
    batch: form.settings.batchTracked,
    serial: form.settings.serialTracked,
    format: form.settings.serialFormat,
    unit: form.settings.stockUnit,
  };
  // CMB-01 (Slice 4.8c): a combo's form. Whoever may edit products sees what its parts come to as they stand here, and
  // the exact counts (agreed 2026-11-02); whoever may read stock, what the saved combo can make.
  const isCombo = form.kind === ProductKind.Combo;
  // Quick add (TENANT-DASHBOARD-DESIGN §7.4b, the owner 2026-11-25) and onboarding ease (§7.50a, the owner 2026-11-30:
  // "every time product edit or create screen is the shorter one we pick"): add AND edit are one card, with what it
  // can't hold in আরও সেটিংস, each part in its own sheet. One state, two layouts: পুরো এডিটর (or `?full=1`) opens
  // today's long editor with everything typed. A new combo, from the card's link, keeps the combo editor.
  const [fullOpen, setFullOpen] = useState(full);
  // Decision C: a product made to order by the old switch, its line's বন্ধ করুন pressed.
  const [countOn, setCountOn] = useState(false);
  const quickAdd = !fullOpen && !(product === null && isCombo);
  // The product form v2 (the owner 2026-12-14; the sketch's `pfw-*`): add and edit of an ordinary product. A saved combo
  // keeps the built short form (its parts, no options of its own).
  const v2 = quickAdd && !isCombo;
  // A saved product that counts no stock yet takes its first count in the same boxes, one per variant (§7.50a).
  const savedCounted = saved.settings.stockTracking === StockTracking.Tracked;
  const firstCount =
    quickAdd && product !== null && !isCombo && !savedCounted && mayReadStock && mayManageStock;
  const typedPrice = useDebouncedValue(form.price, PRICE_REST_MS);
  const quoted = useComboQuote(
    isCombo && mayManage && form.parts.length > 0 ? comboQuoteBody(form.parts, typedPrice) : null,
  );
  const quote = isCombo && form.parts.length > 0 ? quoted.data : undefined;
  const canMake = quote ?? (isCombo ? (stock.data?.combo ?? undefined) : undefined);
  const create = useCreateProduct();
  const save = useSaveProduct(product?.id ?? '');
  // The fixes PR (`fx-product-quick`, 2026-11-14): a saved, counted product's quick Add stock box on each variant row, for
  // someone who may add stock -- added on Save, all of them or none. Batches and serials keep the Stock card's sheet.
  const addStocks = useAddStocks(product?.id ?? '');
  const [quick, setQuick] = useState<Record<string, string>>({});
  const [quickRefused, setQuickRefused] = useState<Record<string, string>>({});
  const countedPlainly = (settings: ProductSettings, shared: boolean): boolean =>
    settings.stockTracking === StockTracking.Tracked &&
    !settings.batchTracked &&
    !settings.serialTracked &&
    !shared;
  const offersQuick =
    product !== null &&
    !isCombo &&
    mayReadStock &&
    mayManageStock &&
    countedPlainly(saved.settings, saved.sharedStock) &&
    countedPlainly(form.settings, form.sharedStock);
  const savedIds = new Set([
    ...form.variants.flatMap((row) => (row.id === null ? [] : [row.id])),
    ...(form.splits.length === 0 ? (product?.variants ?? []).map((variant) => variant.id) : []),
  ]);
  const quickOn = offersQuick || firstCount;
  const quickRead = quickAdditions(
    quickOn ? Object.fromEntries(Object.entries(quick).filter(([id]) => savedIds.has(id))) : {},
    firstCount ? form.settings.stockUnit : saved.settings.stockUnit,
  );
  // The first count, or বন্ধ করুন on the made-to-order line: the product counts its stock from this save (decision C:
  // "none if the count is left empty").
  const turnOn = firstCount && (countOn || quickRead.additions.length > 0);
  const duplicate = useDuplicateProduct(product?.id ?? '');
  const remove = useRemoveProduct(product?.id ?? '');
  // Set once the page itself leaves (after a save, a copy or a removal), so nothing asks first.
  const leaving = useRef(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  // MED-03: each item joins the photos, or becomes the video, once prepared; a photo as a design when it may be one.
  const addPhoto = useRef<(id: string) => void>(() => undefined);
  const media = useProductMedia(product, (item) => {
    if (item.kind === MediaKind.Video) setForm((current) => ({ ...current, videoId: item.id }));
    else addPhoto.current(item.id);
  });
  const photos = form.imageIds.flatMap((id) => {
    const item = media.items.get(id);
    return item ? [item] : [];
  });
  const video = (form.videoId ? media.items.get(form.videoId) : undefined) ?? null;
  const uploading = media.uploads.some((each) => each.stage !== 'refused');
  // ATR-19 (§7.42): the photos as designs, and the design split following them.
  const designAttributeId = isCombo ? null : (defaults.data?.designAttributeId ?? null);
  const designs = usePhotoDesigns({
    form,
    setForm,
    saved,
    product,
    designAttributeId,
    combo: isCombo,
    stock: stock.data,
    items: media.items,
    onChange: () => {
      setServerProblems({});
      setMatrixProblems({});
    },
  });
  addPhoto.current = designs.addPhoto;

  /**
   * PRD-11, agreed 2026-10-27: what the product let go of, and what this visit uploaded and left unsaved, deleted when
   * nothing else shows it; `keep` is what the product still has or the form still holds.
   */
  function forget(keep: readonly (string | null)[], from: readonly (string | null)[]): void {
    const kept = new Set(keep);
    void unusedMedia.forget(
      [...from, ...media.madeHere].filter((id): id is string => id !== null && !kept.has(id)),
    );
  }

  const quickTyped = quickRead.additions.length > 0 || Object.keys(quickRead.problems).length > 0;
  const dirty = isDirty(saved, form) || uploading || quickTyped;
  const blocker = useBlocker({
    shouldBlockFn: () => !leaving.current && dirty,
    enableBeforeUnload: () => !leaving.current && dirty,
    withResolver: true,
  });

  const presetOf = (key: string | null | undefined) => {
    const preset = presets.data?.find((each) => each.key === (key ?? 'other'));
    return preset ? (i18n.language === 'bn' ? preset.labelBn : preset.labelEn) : '';
  };

  /** PST-06: what another type's defaults moved, in the shop's words, the last joined by "and". */
  function changeText(
    moved: readonly TypeSetting[],
    upFront: readonly ProductFormField[],
    settings: ProductSettings,
  ): string {
    const kind = settings.serialFormat === SerialFormat.Imei ? t('imei') : t('anyCode');
    const items = moved.flatMap((key): string[] => {
      switch (key) {
        case 'stockTracking':
          return [settings.stockTracking === StockTracking.Tracked ? t('chTracked') : t('chMto')];
        case 'stockUnit':
          return [t('chUnit', { unit: t(`unitName_${settings.stockUnit}`) })];
        case 'lowStockThreshold':
          return [t('chLow', { n: settings.lowStockThreshold })];
        case 'batchTracked':
          return [settings.batchTracked ? t('chBatchOn') : t('chBatchOff')];
        case 'serialTracked':
          return [settings.serialTracked ? t('chSerialOn', { format: kind }) : t('chSerialOff')];
        case 'serialFormat':
          return moved.includes('serialTracked') || !settings.serialTracked
            ? []
            : [t('chSerialOn', { format: kind })];
      }
    });
    // A field whose setting moved is said once, by what it now is ("serials turned on (IMEI)"); its name mid-sentence.
    const said = new Set<string>(moved);
    items.push(
      ...upFront
        .filter((field) => !said.has(field))
        .map((field) => {
          const name = fieldNames[field];
          return t('chUpfront', { field: name.charAt(0).toLowerCase() + name.slice(1) });
        }),
    );
    return items.length > 1
      ? `${items.slice(0, -1).join(', ')}${t('chAnd')}${items[items.length - 1] ?? ''}`
      : (items[0] ?? '');
  }

  // PST-02, PST-06: a new product starts with its type's defaults, and takes another type's when its category brings
  // them -- except what was changed by hand -- saying what moved, with Undo. A saved product never follows them.
  useEffect(() => {
    const next = defaults.data;
    if (product !== null || !next) return;
    const before = applied.current;
    if (before?.presetKey === next.presetKey && before.fromCategoryId === next.fromCategoryId)
      return;
    applied.current = next;
    const { settings, moved } = applyDefaults(form.settings, next, touched.current);
    const upFront = before
      ? next.upFrontFields.filter((field) => !before.upFrontFields.includes(field))
      : [];
    const category = categories.data?.find((each) => each.id === next.fromCategoryId);
    if (before && category && (moved.length > 0 || upFront.length > 0)) {
      setTypeChange({
        text: t('typeApplied', {
          category: category.name,
          type: presetOf(next.presetKey),
          changes: changeText(moved, upFront, settings),
        }),
        before: form.settings,
      });
    } else setTypeChange(null);
    setForm((current) => ({ ...current, settings }));
    // The type's first defaults are where a new product starts, not something the seller changed: leaving at once asks
    // nothing (batch 4: the start, untracked, can differ from what the shop's type brings).
    if (!before) setSaved((current) => ({ ...current, settings }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaults.data, product]);

  /** A setting typed: one the type sets is the seller's from now on (PST-06). */
  function updateSettings(patch: Partial<ProductSettings>): void {
    for (const key of TYPE_SETTINGS) if (key in patch) touched.current.add(key);
    // INV-02: batches or serials are counted stock, so turning either on counts it (the short form has no switch).
    const counting = patch.batchTracked === true || patch.serialTracked === true;
    if (counting && firstCount) setCountOn(true);
    setForm((current) => ({
      ...current,
      settings: {
        ...current.settings,
        ...patch,
        ...(counting ? { stockTracking: StockTracking.Tracked } : {}),
      },
    }));
    setServerProblems({});
    setMatrixProblems({});
  }

  // INV-02: made to order holds no batches or serials; one holding stock asks first.
  const tracking = useTrackingChoice({
    name: form.name.trim() || (product?.name ?? ''),
    product,
    stock: stock.data,
    onTracking: (stockTracking) => {
      updateSettings(
        stockTracking === StockTracking.NotTracked
          ? { stockTracking, batchTracked: false, serialTracked: false }
          : { stockTracking },
      );
    },
  });

  const [quickSplit, setQuickSplit] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [sizesOpen, setSizesOpen] = useState(false);
  const [menuPhoto, setMenuPhoto] = useState<string | null>(null);
  // The owner, 2026-11-25: after a new product's first save, its landing link to share (`pq-saved`); after the shop's
  // first product, the app's install pushed in it (`oe-saved`).
  const [justSaved, setJustSaved] = useState<ProductDetail | null>(null);
  // OVER-QUOTA-ORDERS-DESIGN `oq-p-added`: the credits the saved product took, said over its saved sheet.
  const charged = useToast();
  const [firstSaved, setFirstSaved] = useState(false);
  const [quickZones, setQuickZones] = useState(false);
  // §7.50a: what the card can't hold, each in its own sheet from আরও সেটিংস.
  const [editSheet, setEditSheet] = useState<
    'options' | 'offers' | 'addOns' | 'parts' | 'combos' | null
  >(null);
  // The product form v2's own pages and sheets: each item's price and stock, the description, the designs' names, size
  // and colour, a colour of the seller's own, an option of theirs and its pictures, and আরও সেটিংস' rows.
  const [itemsOpen, setItemsOpen] = useState(false);
  const [descOpen, setDescOpen] = useState(false);
  const [namesOpen, setNamesOpen] = useState(false);
  const [sizeColourOpen, setSizeColourOpen] = useState(false);
  const [colourOpen, setColourOpen] = useState(false);
  const [addedColours, setAddedColours] = useState<ColourPick[]>([]);
  const [optionOpen, setOptionOpen] = useState<{ attributeId: string | null } | null>(null);
  const [picturesFor, setPicturesFor] = useState<string | null>(null);
  const [moreSheet, setMoreSheet] = useState<'stock' | 'unit' | 'cost' | 'sku' | 'weight' | null>(
    null,
  );
  const [addOnsOpen, setAddOnsOpen] = useState(false);
  const [optionError, setOptionError] = useState<string | null>(null);
  const writer = useOptionWriter();
  const factorsText = useFactorsText();
  // Each item's price and stock is a page of its own: it opens at its top, and so does the form after it.
  useEffect(() => {
    document.querySelector('main')?.scrollTo({ top: 0 });
  }, [itemsOpen]);
  // CMB-08 (§7.50a): the combos a saved product is a part of, for the কম্বো group's যে কম্বোতে আছে.
  const holding = useProductCombos(product && !isCombo ? product.id : null);
  const holdingCombos = holding.data?.combos ?? [];
  const [stockChange, setStockChange] = useState<{ reason: StockEditReason | null } | null>(null);
  const addOptions = useAddOptions();
  const delivery = useDeliverySettings();
  const quickMode = quickStockMode(form, product === null ? quickSplit : true, designAttributeId);
  const stockChecks =
    quickAdd && !v2 && product === null ? quickStockProblems(form, quickMode) : { cells: [] };
  const preset = sizePreset(defaults.data?.presetKey);
  const sizeAttribute = attributes.data?.find(
    (each) => each.name === 'Size' && each.scope === 'platform' && !each.retired,
  );
  const sizeSplit = form.splits.find((split) => split.attributeId === sizeAttribute?.id) ?? null;
  const otherSplits = form.splits.filter(
    (split) => split.attributeId !== designAttributeId && split.attributeId !== sizeAttribute?.id,
  );
  const fee = useBalanceGate().productFee();
  const zoneNames = (delivery.data?.zones ?? [])
    .filter((zone) => form.deliveryZoneIds.includes(zone.id))
    .map((zone) => (i18n.language === 'bn' ? zone.label.bn : zone.label.en));
  const deliversTo =
    form.deliveryZoneIds.length === 0
      ? coversCountry(delivery.data)
        ? t('zonesCountry')
        : t('everywhere')
      : zoneNames.length > 0
        ? zoneNames.join(', ')
        : t('zonesN', { count: form.deliveryZoneIds.length });

  // The category as Basics words it: the primary one, and how many more.
  const primaryCategory = categories.data?.find((each) => each.id === form.primaryCategoryId);
  const categoryWords =
    form.categoryIds.length === 0
      ? t('uncategorized')
      : primaryCategory
        ? form.categoryIds.length > 1
          ? t('categoryMore', { name: primaryCategory.name, more: form.categoryIds.length - 1 })
          : primaryCategory.name
        : '';

  /** The splits as they now stand, the rows following them (the variants card's rule). */
  function setQuickSplits(splits: SplitAttribute[]): void {
    update({ splits, variants: reconcile(splits, form.variants, saved.variants) });
  }

  /** A split's option taken off; the split goes with its last one. */
  function removeOption(split: SplitAttribute, optionId: string): void {
    const options = split.options.filter((option) => option.id !== optionId);
    setQuickSplits(
      options.length === 0
        ? form.splits.filter((each) => each.attributeId !== split.attributeId)
        : form.splits.map((each) =>
            each.attributeId === split.attributeId ? { ...each, options } : each,
          ),
    );
  }

  /** "+ সাইজ যোগ করুন": the picked sizes, made the size attribute's values if new, split the product. */
  function addSizes(values: string[]): void {
    const attribute = sizeAttribute;
    if (!attribute) return;
    addOptions.mutate(
      { attributeId: attribute.id, values },
      {
        onSuccess: (made) => {
          const current: SplitAttribute = sizeSplit ?? {
            attributeId: attribute.id,
            name: attribute.name,
            dataType: attribute.dataType,
            unitKind: attribute.unitKind,
            options: [],
          };
          const known = new Set(current.options.map((option) => option.id));
          const next: SplitAttribute = {
            ...current,
            options: [
              ...current.options,
              ...made
                .filter((option) => !known.has(option.id))
                .map((option) => ({
                  id: option.id,
                  value: option.value,
                  swatchColor: option.swatchColor,
                  swatchImage: option.swatchImage,
                })),
            ],
          };
          setQuickSplits(
            sizeSplit
              ? form.splits.map((each) => (each.attributeId === attribute.id ? next : each))
              : [...form.splits, next],
          );
          setSizesOpen(false);
        },
      },
    );
  }

  /** PRD-17: the nearest category, the primary one or one above it, with a chart of its own. */
  const categoryChart = ((): { name: string } | null => {
    const list = categories.data ?? [];
    let id = form.primaryCategoryId;
    while (id) {
      const found = list.find((each) => each.id === id);
      if (!found) return null;
      if (found.sizeChart || found.sizeChartImage) return { name: found.name };
      id = found.parentId;
    }
    return null;
  })();
  const chartText = form.chart.own
    ? t('chartOwnShort')
    : categoryChart
      ? `${t('chartUses')} · ${categoryChart.name}`
      : t('chartNone');
  const suggestedNames = (defaults.data?.suggestedAttributeIds ?? []).flatMap((id) => {
    const found = attributes.data?.find((each) => each.id === id);
    return found ? [found.name] : [];
  });

  // UOM-03, INV-14: a serial is one per unit, so a measured unit cannot carry them.
  const measuredSerials =
    form.settings.serialTracked &&
    form.settings.stockTracking === StockTracking.Tracked &&
    isMeasured(form.settings.stockUnit);
  const own = problemsOf(form);
  // Decision 1 (the owner, 2026-12-14): a new product needs a photo or a video besides its name and price; one still
  // uploading counts as none until it joins the product. The long editor, a combo and an edit keep their own rules.
  const needsPhoto = v2 && product === null && form.imageIds.length === 0 && form.videoId === null;
  // A quick Add stock box that can't be added, said under it once Save is tried; or what the server said of its row.
  const unitWord = t(`su_${saved.settings.stockUnit}`);
  const quickProblems: Record<string, string> = {
    ...(tried
      ? Object.fromEntries(
          Object.entries(quickRead.problems).map(([id, problem]) => [
            id,
            problem === 'whole' ? t('errStockWhole', { unit: unitWord }) : t('errStockNegative'),
          ]),
        )
      : {}),
    ...quickRefused,
  };
  // A new product's stock typed in the table (`fx-pf-new-bad`), checked as the quick boxes are once Save is tried: 0 or
  // more, and whole where the unit can't be split.
  const openingRead =
    product === null && kind.tracked && !kind.batch && !form.sharedStock
      ? quickAdditions(
          Object.fromEntries(form.variants.map((row, at) => [String(at), row.openingStock])),
          form.settings.stockUnit,
        ).problems
      : {};
  const openingUnit = t(`su_${form.settings.stockUnit}`);
  const tableProblems: Record<string, string> = {
    ...(tried
      ? Object.fromEntries(
          Object.entries(openingRead).map(([at, problem]) => [
            `variants.${at}.openingStock`,
            problem === 'whole' ? t('errStockWhole', { unit: openingUnit }) : t('errStockNegative'),
          ]),
        )
      : {}),
    ...matrixProblems,
  };
  const problems: Record<string, string | undefined> = {
    name: tried && own.name ? t('errName') : serverProblems.name,
    price:
      tried && own.price
        ? t(own.price === 'required' ? 'errPrice' : 'errNotAPrice')
        : serverProblems.basePrice,
    description: serverProblems.description,
    category: serverProblems.categoryIds ?? serverProblems.primaryCategoryId,
    unit: measuredSerials
      ? t('errSerialMeasured')
      : (serverProblems.stockUnit ?? serverProblems.serialTracked),
    low: serverProblems.lowStockThreshold,
    // The one variant's stock on the shelf, with its batch, cost or serials (INV-03, INV-12, INV-14).
    opening: Object.entries(serverProblems).find(([key]) =>
      key.startsWith('variants.0.opening'),
    )?.[1],
    weight: serverProblems.weightKg,
    charge: serverProblems.deliveryCharge,
    zones: serverProblems.deliveryZoneIds ?? serverProblems.zoneIds,
    policy: serverProblems.advanceAmount ?? serverProblems.paymentPolicy,
    // ATR-14: past 100 variants at once; a splitting attribute with no option yet once Save is tried.
    variants:
      overLimit(form.splits) || (tried && form.splits.some((each) => each.options.length === 0))
        ? 'variants'
        : undefined,
    rows: Object.keys(tableProblems).length > 0 ? 'rows' : undefined,
    quick: Object.keys(quickProblems).length > 0 ? 'quick' : undefined,
    // Quick add (§7.4b, §7.50): split boxes left empty beside ones with a number, once Save is tried.
    stock: tried && quickAdd && stockChecks.cells.length > 0 ? 'stock' : undefined,
    photo: tried && needsPhoto ? t('pfwErrPhoto') : undefined,
    // CMB-01: Save tried with nothing inside, or a part the server refused.
    parts:
      (tried && own.parts) || Object.keys(serverProblems).some((key) => key.startsWith('parts'))
        ? 'parts'
        : undefined,
  };
  const count = Object.values(problems).filter(Boolean).length;
  // A part the server refused, by its place: a variant that has gone says what to do; anything else, the server's words.
  const refusedParts = new Map<number, string>();
  for (const [key, message] of Object.entries(serverProblems)) {
    const found = /^parts\.(\d+)\.(\w+)/.exec(key);
    if (found) {
      refusedParts.set(Number(found[1]), found[2] === 'variantIds' ? t('comboPartGone') : message);
    }
  }

  function update(patch: Partial<ProductForm>): void {
    setForm((current) => ({ ...current, ...patch }));
    setServerProblems({});
    setMatrixProblems({});
  }

  function leaveTo(
    to: '/$shop/products' | '/$shop/products/$productId' | '/$shop/products/$productId/edit',
    productId?: string,
  ): void {
    leaving.current = true;
    if (to === '/$shop/products') void navigate({ to, params: { shop: slug } });
    else void navigate({ to, params: { shop: slug, productId: productId ?? '' } });
  }

  const savedWords = (done: ProductDetail): string =>
    done.kind === ProductKind.Combo
      ? t('comboSaved', { name: done.name })
      : done.active
        ? t('savedLive', { name: done.name })
        : t('saved');

  /**
   * OQ-P1, OQ-P6, OQ-P8, OQ-P9: a save past the plan's products or storage asks with its sheet; staff who may not spend
   * the credits are told to ask the owner; credits that fell short at the charge leave the sheet open, the top-up
   * leading. True when the refusal was one of these.
   */
  function askedPastLimit(
    error: unknown,
    kind: 'new' | 'edit',
    yes: { credits: number } | undefined,
    again: (credits: number) => void,
  ): boolean {
    // The owner, 2026-12-25: a trial past its limit takes a plan, no credits (`oq-p-trial`).
    const trial = trialLimitOf(error);
    if (trial) {
      setLimitAsk({ ask: { kind: 'trial', trial }, yes: () => undefined });
      return true;
    }
    const figures = limitSheetOf(error);
    if (figures?.kind === 'product') {
      setLimitFailure(null);
      setLimitAsk({ ask: { kind, figures }, yes: again });
      return true;
    }
    if (ownerOnly(error)) {
      // Which limit: as the refusal says, else a new product while the products are full.
      const said = ownerOnlyLimit(error);
      setLimitAsk({
        ask: {
          kind: 'staff',
          products: said ? said.limit === 'products' : kind === 'new' && room.data?.full === true,
          limit: said?.products ?? room.data?.limit ?? null,
        },
        yes: () => undefined,
      });
      return true;
    }
    if (yes && creditsFellShort(error)) {
      const balance = balanceAfterShort(error);
      setLimitAsk((open) =>
        open && (open.ask.kind === 'new' || open.ask.kind === 'edit') && balance !== null
          ? { ...open, ask: { ...open.ask, figures: { ...open.ask.figures, balance } } }
          : open,
      );
      return true;
    }
    if (yes) setLimitFailure(error);
    return yes !== undefined;
  }

  function submit(yes?: { credits: number }): void {
    setTried(true);
    setStop(null);
    if (own.name || own.price || own.parts || overLimit(form.splits) || measuredSerials) return;
    if (form.splits.some((each) => each.options.length === 0)) return;
    if (Object.keys(quickRead.problems).length > 0 || Object.keys(openingRead).length > 0) return;
    if (quickAdd && stockChecks.cells.length > 0) return;
    if (needsPhoto) return;
    if (product === null) {
      // The shop's first product: its saved sheet pushes the app (`oe-saved`).
      const first = room.data?.used === 0;
      const body = v2 ? v2Body(form) : quickAdd ? quickBody(form, quickMode) : form;
      const sent = createBody(body, designs.labels);
      create.mutate(yes ? { ...sent, overLimit: yes } : sent, {
        onSuccess: (made) => {
          // `oq-p-added`: the credits it took, said once (OQ-P8) -- the shell's toast for a combo, which has no saved
          // sheet; else over the saved sheet.
          if (yes) {
            const took = t('oq.pAdded', {
              credits: creditWords(takaOfCredits(yes.credits), i18n.language),
            });
            setLimitAsk(null);
            limitSpent();
            if (isCombo) showToast(took);
            else charged.show(took);
          }
          forget([...made.images.map((image) => image.id), made.video?.id ?? null], []);
          // A new product says it is saved in its sheet; a combo, as before.
          if (isCombo) showToast(savedWords(made));
          // A new combo opens with its link (`k31-combo-saved`), now on its page (§7.4c); a new product shows its link to
          // share (`pq-saved`).
          if (isCombo) leaveTo('/$shop/products/$productId', made.id);
          else {
            leaving.current = true;
            setFirstSaved(first);
            setJustSaved(made);
          }
        },
        onError: (error) => {
          if (
            askedPastLimit(error, 'new', yes, (credits) => {
              submit({ credits });
            })
          ) {
            return;
          }
          if (error instanceof ApiClientError && error.code === 'plan_limit_reached') {
            setStop({ kind: 'limit', refused: true });
          } else if (error instanceof ApiClientError && error.code === 'quota_exceeded') {
            setBalanceRefusal(error);
          } else if (error instanceof ApiClientError) {
            const fields = error.fieldProblems();
            setServerProblems(fields);
            setMatrixProblems(matrixOf(fields));
          }
        },
      });
      return;
    }
    // §7.50a: a first count, or বন্ধ করুন, makes the product count its stock with this save; the count itself is added
    // after it, as the quick Add stock boxes are.
    const sending: ProductForm = turnOn
      ? { ...form, settings: { ...form.settings, stockTracking: StockTracking.Tracked } }
      : form;
    // OQ-P9: the yes on the storage sheet goes with the photos and the video, which carry the new MB.
    const parts = changedParts(saved, sending, designs.labels).map((each) =>
      yes && (each.part === 'images' || each.part === 'video')
        ? ({ ...each, body: { ...each.body, overLimit: yes } } as unknown as typeof each)
        : each,
    );
    if (parts.length === 0) {
      addQuickStock();
      return;
    }
    save.mutate(parts, {
      onSuccess: (outcome) => {
        // The quick Add stock boxes go after the product's own changes, whatever those came to.
        addQuickStock();
        const refused = new Set(outcome.refused.map((each) => each.part));
        // PD-16: the designs the photos save made are named by their ids from now on.
        const next = withSaved(
          saved,
          withDesignIds(sending, outcome.designIds, outcome.product),
          parts.map((each) => each.part).filter((part) => !refused.has(part)),
          outcome.product,
        );
        setSaved(next);
        // The variants this save made are saved ones now.
        setForm((current) => {
          const named = withDesignIds(current, outcome.designIds, outcome.product);
          return {
            ...named,
            settings: { ...named.settings, stockTracking: next.settings.stockTracking },
            variants: withIds(named.variants, outcome.product),
          };
        });
        forget(
          [...next.imageIds, next.videoId, ...form.imageIds, form.videoId],
          [...saved.imageIds, saved.videoId],
        );
        // OQ-P9: new photos past the storage ask with the sheet; the rest of the save stands.
        const pastLimit = outcome.refused.find(
          (each) =>
            (each.part === 'images' || each.part === 'video') &&
            askedPastLimit(each.error, 'edit', yes, (credits) => {
              submit({ credits });
            }),
        );
        if (yes && !pastLimit) {
          setLimitAsk(null);
          limitSpent();
        }
        const fields = outcome.refused.find((each) => each.part === 'fields');
        if (fields?.error instanceof ApiClientError)
          setServerProblems(fields.error.fieldProblems());
        setMatrixProblems(
          Object.assign(
            {},
            ...outcome.refused
              .filter((each) => each.part === 'variants' || each.part === 'attributes')
              .map((each) =>
                each.error instanceof ApiClientError ? matrixOf(each.error.fieldProblems()) : {},
              ),
          ) as Record<string, string>,
        );
        const named = outcome.refused.filter(
          (each) =>
            each !== pastLimit &&
            (pastLimit === undefined || each.error !== pastLimit.error) &&
            !(
              (each.part === 'fields' || each.part === 'variants' || each.part === 'attributes') &&
              each.error instanceof ApiClientError &&
              Object.keys(each.error.fieldProblems()).length > 0
            ),
        );
        if (named.length > 0) {
          setStop({
            kind: 'parts',
            parts: named.map((each) => ({
              part: each.part,
              message: errorText(each.error),
              error: each.error,
            })),
          });
        } else if (outcome.refused.length === 0 && outcome.product) {
          showToast(savedWords(outcome.product));
          // §7.4c (the owner, 2026-11-25): saving an edit returns to the product's page.
          leaveTo('/$shop/products/$productId', outcome.product.id);
        }
      },
    });
  }

  /**
   * The quick Add stock boxes, added together (the fixes PR): all of them, or none with the row that stopped it marked
   * by what the server said of it.
   */
  function addQuickStock(): void {
    const additions = quickRead.additions;
    if (additions.length === 0) return;
    addStocks.mutate(additions, {
      onSuccess: () => {
        setQuick({});
        setQuickRefused({});
        showToast(
          t('stockAddedN', {
            count: additions.length,
            n: Number(quickTotal(additions).toFixed(3)),
            unit: unitWord,
          }),
        );
      },
      onError: (error) => {
        if (!(error instanceof ApiClientError)) return;
        const refused: Record<string, string> = {};
        for (const [field, message] of Object.entries(error.fieldProblems())) {
          const found = /^additions\.(\d+)\./.exec(field);
          const id = found ? additions[Number(found[1])]?.variantId : undefined;
          if (id) refused[id] = message;
        }
        const { index, variantId } = error.details;
        const at =
          typeof variantId === 'string'
            ? variantId
            : typeof index === 'number'
              ? additions[index]?.variantId
              : undefined;
        if (at !== undefined && refused[at] === undefined) refused[at] = error.message;
        setQuickRefused(refused);
      },
    });
  }

  // OQ-P3: a copy past the plan's products asks with the same sheet, as adding one does.
  function copy(yes?: { credits: number }): void {
    duplicate.mutate(yes ? { overLimit: yes } : {}, {
      onSuccess: (made) => {
        if (yes) {
          setLimitAsk(null);
          limitSpent();
        }
        showToast(t('peCopied'));
        leaveTo('/$shop/products/$productId/edit', made.id);
      },
      onError: (error) => {
        if (
          askedPastLimit(error, 'new', yes, (credits) => {
            copy({ credits });
          })
        ) {
          return;
        }
        if (error instanceof ApiClientError && error.code === 'plan_limit_reached') {
          setStop({ kind: 'limit', refused: false });
        } else if (error instanceof ApiClientError && error.code === 'quota_exceeded') {
          setBalanceRefusal(error);
        }
      },
    });
  }

  const busy = create.isPending || save.isPending || addStocks.isPending;
  // §7.50a: the short form's edit is titled as one; the long editor keeps the product's name.
  const title =
    v2 && itemsOpen ? (
      t('pfwItemsTitle')
    ) : quickAdd && product ? (
      t('oeEditTitle')
    ) : product ? (
      isCombo ? (
        <>
          {product.name} <StatusTag tone="neutral">{t('comboTag')}</StatusTag>
        </>
      ) : (
        product.name
      )
    ) : isCombo ? (
      t('newCombo')
    ) : (
      t('newProduct')
    );
  const inCombos = combosIn(remove.error);
  // Slice 8.8's `p88-err-save`: a part the server failed on is its sentence and error ID, above the page; a part refused
  // names itself under the title, as before.
  const failedParts = stop?.kind === 'parts' ? stop.parts : [];
  const faults = failedParts.filter((each) => requestIdOf(each.error) !== null);
  const refusals = failedParts.filter((each) => requestIdOf(each.error) === null);
  // Decision B (the owner, 2026-11-30): on edit the card shows sizes as chips only where size is the first option; any
  // other option type stays in আরও সেটিংস › আরও অপশন.
  const nonDesign = form.splits.filter((split) => split.attributeId !== designAttributeId);
  const sizeFirst = sizeSplit !== null && nonDesign[0]?.attributeId === sizeSplit.attributeId;
  const sizesOnCard = product === null || nonDesign.length === 0 || sizeFirst;
  const cardSplits = product === null ? otherSplits : [];
  const extraTypes =
    product === null
      ? 0
      : extraOptionTypes(form, [
          designAttributeId ?? '',
          ...(sizeFirst ? [sizeSplit.attributeId] : []),
        ]);
  // Decision C: a product made to order by the old switch says so, with বন্ধ করুন, until it is pressed.
  const madeLine = firstCount && madeToOrderBefore(product) && !countOn;
  const onlyVariant = product !== null && form.splits.length === 0 ? product.variants[0]?.id : null;
  const closeSheet = (): void => {
    setEditSheet(null);
  };
  // Batch 4 (the owner, 2026-12-02): a new product counts its stock only once the seller types a count; left empty, it
  // saves untracked. Batches and serials keep their own switches.
  const withCount = (patch: Partial<ProductForm>): Partial<ProductForm> => {
    const next = { ...form, ...patch };
    if (next.settings.batchTracked || next.settings.serialTracked) return patch;
    const typed = [
      next.openingStock,
      next.sharedOpeningStock,
      ...next.variants.map((row) => row.openingStock),
    ].some((value) => value.trim() !== '');
    const stockTracking = typed ? StockTracking.Tracked : StockTracking.NotTracked;
    return stockTracking === next.settings.stockTracking
      ? patch
      : { ...patch, settings: { ...next.settings, stockTracking } };
  };
  const stockPart =
    product === null ? (
      form.settings.serialTracked ? (
        <p className="text-[14px] text-fg-muted">{t('oeSerialAfter')}</p>
      ) : (
        <QuickStock
          form={form}
          mode={quickMode}
          designAttributeId={designAttributeId}
          covers={(key) => media.items.get(photosOf(form, key)[0] ?? '')?.thumbnail}
          readOnly={!mayManage}
          emptyCells={tried ? stockChecks.cells : []}
          box={form.sharedOpeningStock}
          cell={(optionIds) => rowFor(form.variants, optionIds)?.openingStock ?? ''}
          onBox={(sharedOpeningStock) => {
            update(withCount({ sharedOpeningStock }));
          }}
          onCell={(optionIds, value) => {
            update(withCount({ variants: withRowStock(form.variants, optionIds, value) }));
          }}
          onSame={(value) => {
            update(withCount({ variants: sameForAll(form.variants, value) }));
          }}
          onSplit={setQuickSplit}
        />
      )
    ) : madeLine ? (
      <MadeToOrderLine
        readOnly={!mayManage}
        onOff={() => {
          setCountOn(true);
        }}
      />
    ) : firstCount ? (
      <QuickStock
        form={form}
        mode={quickMode}
        designAttributeId={designAttributeId}
        covers={(key) => media.items.get(photosOf(form, key)[0] ?? '')?.thumbnail}
        readOnly={!mayManage}
        emptyCells={[]}
        box={onlyVariant ? (quick[onlyVariant] ?? '') : ''}
        cell={(optionIds) => quick[rowFor(form.variants, optionIds)?.id ?? ''] ?? ''}
        onBox={(value) => {
          if (onlyVariant) setQuick((current) => ({ ...current, [onlyVariant]: value }));
          setQuickRefused({});
          addStocks.reset();
        }}
        onCell={(optionIds, value) => {
          const id = rowFor(form.variants, optionIds)?.id;
          if (id) setQuick((current) => ({ ...current, [id]: value }));
          setQuickRefused({});
          addStocks.reset();
        }}
        onSame={null}
        onSplit={null}
      />
    ) : savedCounted && mayReadStock ? (
      <SavedStock
        product={product}
        stock={stock.data}
        kind={kind}
        splits={form.splits}
        mayManage={mayManageStock}
        onSheet={setStockSheet}
        onChange={() => {
          setStockChange({ reason: null });
        }}
        onWriteOff={() => {
          setStockChange({ reason: StockEditReason.DamagedOrLost });
        }}
      />
    ) : null;

  // ---------------------------------------------------------------- the product form v2 (`pfw-*`)
  const grouped = groupedStrip(form);
  const tiles = stripTiles(form, grouped);
  const colourAttribute = attributes.data ? colourAttributeOf(attributes.data) : undefined;
  const colourSplit =
    form.splits.find((split) => split.attributeId === colourAttribute?.id) ?? null;
  const customSplits = form.splits.filter(
    (split) =>
      split.attributeId !== designAttributeId &&
      split.attributeId !== sizeAttribute?.id &&
      split.attributeId !== colourAttribute?.id,
  );
  const optionsRoom = optionRoom(form);
  const splitIds = {
    design: designAttributeId,
    size: sizeAttribute?.id ?? null,
    colour: colourAttribute?.id ?? null,
  };
  const itemSum = itemFactors(form, splitIds, grouped);
  const items = itemRows(form, designAttributeId);
  // Every photo is an item of its own; the items' page and its price line show once an option is chosen too
  // (`pfw-short` has neither), and the স্টক row opens the page whenever there are several items.
  const several = form.splits.length > 0 && form.variants.length > 1;
  const optionsChosen =
    several && form.splits.some((split) => split.attributeId !== designAttributeId);
  const formUnit = t(`su_${form.settings.stockUnit}`);
  const language = i18n.language === 'en' ? 'en' : 'bn';
  const coverOf = (key: string): string | undefined =>
    media.items.get(photosOf(form, key)[0] ?? '')?.thumbnail;
  const productPhotos = form.imageIds.flatMap((id) => {
    const item = media.items.get(id);
    return item ? [item] : [];
  });
  const addOns = addOnsList(form.addOns);
  const otherGroups = form.addOns.length - (addOns.length > 0 ? 1 : 0);

  /** The splits changed as they now stand, the rows following them (the variants card's rule). */
  function changeSplits(next: (splits: SplitAttribute[]) => SplitAttribute[]): void {
    setForm((current) => {
      const splits = next(current.splits);
      return { ...current, splits, variants: reconcile(splits, current.variants, saved.variants) };
    });
    setServerProblems({});
    setMatrixProblems({});
  }

  /** PF-04: the sizes and colours chosen, written to the shop's attributes, then splitting the product. */
  async function applySizeColour(sizes: string[], colours: ColourPick[]): Promise<void> {
    const sizeAt = sizeAttribute;
    if (!sizeAt) return;
    setOptionError(null);
    const adding =
      (sizes.length > 0 && !sizeSplit ? 1 : 0) +
      (colours.length > 0 && colourAttribute && !colourSplit ? 1 : 0);
    if (adding > optionsRoom) {
      setOptionError(t('pfwLimitReached', { n: MAX_VARIANT_ATTRIBUTES }));
      return;
    }
    try {
      const sizeOptions = await writer.values(sizeAt, sizes);
      const colourOptions = colourAttribute ? await writer.colours(colourAttribute, colours) : [];
      changeSplits((splits) => {
        const next = withSplit(splits, splitOf(sizeAt, sizeOptions), colourAttribute?.id ?? null);
        return colourAttribute ? withSplit(next, splitOf(colourAttribute, colourOptions)) : next;
      });
      setSizeColourOpen(false);
      setAddedColours([]);
    } catch (error) {
      setOptionError(errorText(error));
    }
  }

  /** PF-05: an option of the seller's own, its attribute found by its name or made, then its pictures if asked. */
  async function applyOption(option: {
    name: string;
    values: string[];
    pictures: boolean;
  }): Promise<void> {
    const editingId = optionOpen?.attributeId ?? null;
    const editing = form.splits.find((split) => split.attributeId === editingId) ?? null;
    setOptionError(null);
    if (!editing && optionsRoom < 1) {
      setOptionError(t('pfwLimitReached', { n: MAX_VARIANT_ATTRIBUTES }));
      return;
    }
    try {
      const split = await writer.custom(attributes.data ?? [], option.name, option.values);
      changeSplits((splits) =>
        withSplit(
          editing && editing.attributeId !== split.attributeId
            ? splits.filter((each) => each.attributeId !== editing.attributeId)
            : splits,
          split,
        ),
      );
      setOptionOpen(null);
      if (option.pictures) setPicturesFor(split.attributeId);
    } catch (error) {
      setOptionError(
        error instanceof OptionNameTaken
          ? t('pfwOptionNotSplit', { name: error.taken })
          : errorText(error),
      );
    }
  }

  /** PF-10: the pictures put on an option's values (the shop's own); switched off, they come off. */
  async function applyPictures(
    on: boolean,
    pictures: Map<string, { id: string; thumbnail: string } | null>,
  ): Promise<void> {
    const split = form.splits.find((each) => each.attributeId === picturesFor);
    const attribute = attributes.data?.find((each) => each.id === picturesFor);
    if (!split || !attribute) {
      setPicturesFor(null);
      return;
    }
    const changes = new Map<string, string | null>();
    for (const option of split.options) {
      const want = on ? (pictures.get(option.id)?.id ?? null) : null;
      if (want !== (option.swatchImage?.id ?? null)) changes.set(option.id, want);
    }
    try {
      const done = await writer.pictures(attribute, changes);
      changeSplits((splits) =>
        splits.map((each) =>
          each.attributeId === split.attributeId
            ? { ...each, options: each.options.map((option) => done.get(option.id) ?? option) }
            : each,
        ),
      );
      setPicturesFor(null);
    } catch (error) {
      showToast(errorText(error));
    }
  }

  /** The place of one item among the form's rows. */
  const rowAt = (optionIds: readonly string[]): number =>
    form.variants.findIndex((row) => keyOf(row.optionIds) === keyOf(optionIds));
  /** The size and colour sheet's line: how many items this many sizes and colours make. */
  const sheetSum = (sizes: number, colours: number): { text: string; over: boolean } => {
    const counted = (attributeId: string, name: string, n: number): SplitAttribute => ({
      attributeId,
      name,
      dataType: AttributeDataType.EnumSingle,
      unitKind: null,
      options: Array.from({ length: n }, (_, at) => ({
        id: `${attributeId}-${String(at)}`,
        value: '',
        swatchColor: null,
        swatchImage: null,
      })),
    });
    let splits: SplitAttribute[] = form.splits;
    if (sizeAttribute)
      splits = withSplit(
        splits,
        counted(sizeAttribute.id, sizeAttribute.name, sizes),
        colourAttribute?.id ?? null,
      );
    if (colourAttribute)
      splits = withSplit(splits, counted(colourAttribute.id, colourAttribute.name, colours));
    const sum = itemFactors({ splits }, splitIds, grouped);
    if (sum.factors.length === 0) return { text: '', over: false };
    const words = factorsText(sum.factors, sum.items, 'pfwMatrix');
    return {
      text: video ? `${words} ${t('pfwVideoNot')}` : words,
      over: sum.items > MAX_VARIANTS_PER_PRODUCT,
    };
  };
  const newStock = newStockSummary(form);
  const stockSub =
    product === null
      ? form.settings.serialTracked
        ? t('oeSerialAfter')
        : newStock.kind === 'one'
          ? t('pfwStockOne', { n: newStock.count, unit: formUnit })
          : newStock.kind === 'items'
            ? t('pfwStockPerItem')
            : t('pfwStockNotSet')
      : savedCounted
        ? stock.data
          ? t('pfwStockOne', { n: stockTotal(stock.data), unit: unitWord })
          : t('pfwStockSaved')
        : t('pfwStockNotSet');
  const sku = skuSummary(form);
  const oneBox =
    form.splits.length === 0 ? form.openingStock : (form.variants[0]?.openingStock ?? '');
  const singleRead = quickAdditions({ one: oneBox }, form.settings.stockUnit).problems;
  const running = (product?.offers ?? []).filter(
    (offer) => offer.state === OfferState.Running,
  ).length;
  const menuKey = menuPhoto === null ? null : (form.photoDesigns[menuPhoto] ?? null);
  const menuSiblings =
    menuKey === null
      ? []
      : photosOf(form, menuKey).map((id) => ({
          id,
          thumbnail: media.items.get(id)?.thumbnail,
          number: form.imageIds.indexOf(id) + 1,
        }));
  const optionInitial = ((): { name: string; values: string[]; pictures: boolean } | null => {
    const split = form.splits.find((each) => each.attributeId === optionOpen?.attributeId);
    return split
      ? {
          name: split.name,
          values: split.options.map((option) => option.value),
          pictures: split.options.some((option) => option.swatchImage !== null),
        }
      : null;
  })();
  const picturesSplit = form.splits.find((each) => each.attributeId === picturesFor);
  const picturesKnown = attributes.data?.find((each) => each.id === picturesFor);

  const v2Page = itemsOpen ? (
    <Card className="flex max-w-[760px] flex-col px-5 py-4">
      <p className="mb-2.5 text-[15px] text-fg-muted">
        {t('pfwItemsIntro', {
          count: form.variants.length,
          price: form.price.trim() === '' ? '৳—' : formatTaka(Number(form.price) || 0),
        })}
      </p>
      <ItemsTable
        rows={items}
        mainPrice={form.price}
        unitWord={product === null ? formUnit : unitWord}
        covers={coverOf}
        readOnly={!mayManage}
        priceProblems={(item) =>
          tableProblems[`variants.${String(rowAt(item.row.optionIds))}.price`]
        }
        onPrice={(item, value) => {
          const at = rowAt(item.row.optionIds);
          update({
            variants: form.variants.map((row, index) =>
              index === at ? { ...row, price: typedItemPrice(value, form.price) } : row,
            ),
          });
        }}
        stock={
          product === null
            ? {
                head: t('pfwStock'),
                added: false,
                value: (item) => item.row.openingStock,
                problem: (item) =>
                  tableProblems[`variants.${String(rowAt(item.row.optionIds))}.openingStock`],
                onChange: (item, value) => {
                  update(
                    withCount({
                      variants: withRowStock(form.variants, item.row.optionIds, value),
                    }),
                  );
                },
                onSame: (value) => {
                  update(withCount({ variants: sameForAll(form.variants, value) }));
                },
              }
            : quickOn
              ? {
                  head: t('addStockCol'),
                  added: true,
                  value: (item) => quick[item.row.id ?? ''] ?? '',
                  problem: (item) => quickProblems[item.row.id ?? ''],
                  onChange: (item, value) => {
                    const id = item.row.id;
                    if (id) setQuick((current) => ({ ...current, [id]: value }));
                    setQuickRefused({});
                    addStocks.reset();
                  },
                  onSame: null,
                }
              : null
        }
      />
    </Card>
  ) : (
    <div className="flex flex-col gap-section lg:grid lg:grid-cols-[1fr_340px] lg:items-start lg:gap-columns">
      <div className="flex flex-col gap-section">
        <QuickCard>
          <StripV2
            tiles={tiles}
            grouped={grouped}
            designs={form.designs.length}
            items={media.items}
            video={video}
            uploads={media.uploads}
            storage={media.storage}
            readOnly={!mayManage}
            numberOf={(id) => form.imageIds.indexOf(id) + 1}
            onOpen={() => {
              setMediaOpen(true);
            }}
            onMenu={setMenuPhoto}
            onNames={() => {
              setNamesOpen(true);
            }}
            onAddPhotos={media.addPhotos}
            onAddVideo={media.addVideo}
            onDismiss={media.dismiss}
            error={problems.photo}
          />
          <Gap />
          <NamePrice
            form={form}
            problems={problems}
            readOnly={!mayManage}
            priceLocked={(product?.offers ?? []).some(
              (offer) => offer.state === OfferState.Running && offer.designIds === null,
            )}
            priceHelp={optionsChosen ? t('pfwPriceAll') : null}
            onChange={update}
          />
          <DescriptionBox
            value={form.description}
            error={problems.description}
            readOnly={!mayManage}
            onOpen={() => {
              setDescOpen(true);
            }}
          />
          <Gap />
          <span className="text-[14px] font-medium text-fg-muted">
            {preset ? t('pfwSizeColour') : t('pfwOptions')}
          </span>
          {colourSplit ? (
            <SplitChips
              label={t('pfwColourRow')}
              split={colourSplit}
              readOnly={!mayManage}
              onRemove={(optionId) => {
                removeOption(colourSplit, optionId);
              }}
              onMore={() => {
                setOptionError(null);
                setSizeColourOpen(true);
              }}
            />
          ) : null}
          {sizeSplit ? (
            <SplitChips
              label={t('qaSize')}
              split={sizeSplit}
              readOnly={!mayManage}
              onRemove={(optionId) => {
                removeOption(sizeSplit, optionId);
              }}
              onMore={() => {
                setOptionError(null);
                setSizeColourOpen(true);
              }}
            />
          ) : null}
          {customSplits.map((split) => (
            <SplitChips
              key={split.attributeId}
              label={split.name}
              split={split}
              readOnly={!mayManage}
              onRemove={(optionId) => {
                removeOption(split, optionId);
              }}
              onMore={() => {
                setOptionError(null);
                setOptionOpen({ attributeId: split.attributeId });
              }}
            />
          ))}
          {mayManage && optionsRoom > 0 ? (
            <div className="flex flex-wrap gap-2">
              {preset && sizeAttribute && !sizeSplit ? (
                <DashButton
                  label={t('pfwAddSize')}
                  onOpen={() => {
                    setOptionError(null);
                    setSizeColourOpen(true);
                  }}
                />
              ) : null}
              {preset && sizeAttribute && colourAttribute && !colourSplit ? (
                <DashButton
                  label={t('pfwAddColour')}
                  onOpen={() => {
                    setOptionError(null);
                    setSizeColourOpen(true);
                  }}
                />
              ) : null}
              <DashButton
                label={t('pfwAddOther')}
                onOpen={() => {
                  setOptionError(null);
                  setOptionOpen({ attributeId: null });
                }}
              />
            </div>
          ) : null}
          {problems.variants && overLimit(form.splits) ? (
            <p className="text-[13px] font-medium text-danger">
              {t('pfwTooMany', { max: MAX_VARIANTS_PER_PRODUCT })}
            </p>
          ) : null}
          {optionsChosen ? (
            <ItemsLink
              sum={factorsText(itemSum.factors, itemSum.items)}
              differing={differingPrices(form)}
              onOpen={() => {
                setItemsOpen(true);
              }}
            />
          ) : null}
          <Gap />
          <PickField
            label={`${t('category')} ${t('qaOptional')}`}
            value={categoryWords}
            error={problems.category}
            disabled={!mayManage}
            onPick={() => {
              setPicking(true);
            }}
          />
          <PolicyField
            settings={form.settings}
            shopDefault={defaults.data?.shopPaymentPolicy ?? null}
            readOnly={!mayManage}
            error={problems.policy}
            onSettings={updateSettings}
          />
          {/* QUANTITY-DISCOUNT-DESIGN §2: the rule's line, right under the payment policy (`qd-form-*`). */}
          {/* QD-27: a combo is its own product and can have its own rule. */}
          <QuantityRuleField
            draft={form.quantityRule}
            price={Number(form.price) || 0}
            stockUnit={form.settings.stockUnit}
            readOnly={!mayManage}
            onChange={(quantityRule) => {
              update({ quantityRule });
            }}
          />
        </QuickCard>
      </div>
      <div className="flex flex-col gap-section">
        {addOnsOpen ? (
          <AddOnsPanel
            list={addOns}
            others={otherGroups}
            photos={productPhotos}
            readOnly={!mayManage}
            onChange={(list) => {
              update({ addOns: withAddOnsList(form.addOns, list, t('pfwAddOnGroup')) });
            }}
          />
        ) : null}
        <MoreCardV2
          active={form.active}
          readOnly={!mayManage}
          onActive={(active) => {
            update({ active });
          }}
          onFull={() => {
            // Decision D: today's long editor, with everything typed so far; a count typed comes along as v2 counts it,
            // none leaves the type's own stock settings for the long form to ask (as the built short form did).
            const counted = product === null ? v2Body(form) : null;
            if (counted?.settings.stockTracking === StockTracking.Tracked) update(counted);
            setFullOpen(true);
          }}
        >
          <MoreRowV2
            title={t('pfwStock')}
            sub={stockSub}
            onOpen={() => {
              if (product === null && several) setItemsOpen(true);
              else setMoreSheet('stock');
            }}
          />
          {addOnsOpen ? null : (
            <MoreRowV2
              title={t('pfwAddOns')}
              sub={
                addOns.length > 0
                  ? addOns
                      .map((each) => `${each.name} +${formatTaka(Number(each.price) || 0)}`)
                      .join(' · ')
                  : t('pfwAddOnsNotSet')
              }
              onOpen={() => {
                setAddOnsOpen(true);
              }}
            />
          )}
          <MoreRowV2
            title={t('pfwZones')}
            sub={deliversTo}
            onOpen={() => {
              setQuickZones(true);
            }}
          />
          <MoreRowV2
            title={t('pfwChart')}
            sub={form.chart.own ? t('pfwChartOwn') : t('pfwChartNotSet')}
            onOpen={() => {
              setChartOpen(true);
            }}
          />
          <MoreRowV2
            title={t('pfwUnit')}
            sub={t(`unitName_${form.settings.stockUnit}`)}
            onOpen={() => {
              setMoreSheet('unit');
            }}
          />
          {product === null ? (
            <MoreRowV2
              title={t('pfwCost')}
              sub={
                form.unitCost.trim() === ''
                  ? t('pfwCostNotSet')
                  : t('pfwCostEach', {
                      price: formatTaka(Number(form.unitCost) || 0),
                      unit: t(`unitName_${form.settings.stockUnit}`),
                    })
              }
              onOpen={() => {
                setMoreSheet('cost');
              }}
            />
          ) : null}
          <MoreRowV2
            title={t('pfwSku')}
            sub={
              sku.kind === 'one'
                ? sku.sku
                : sku.kind === 'items'
                  ? t('pfwSkuItems', { count: sku.count })
                  : t('pfwSkuAuto')
            }
            onOpen={() => {
              setMoreSheet('sku');
            }}
          />
          <MoreRowV2
            title={t('pfwWeight')}
            sub={
              form.settings.weightKg.trim() === ''
                ? t('pfwWeightNotSet')
                : t('pfwWeightKg', { n: form.settings.weightKg.trim() })
            }
            onOpen={() => {
              setMoreSheet('weight');
            }}
          />
          {product ? (
            <MoreRowV2
              title={t('oeOffers')}
              sub={running > 0 ? t('oeRunningN', { count: running }) : t('oeNone')}
              onOpen={() => {
                setEditSheet('offers');
              }}
            />
          ) : null}
          {holdingCombos.length > 0 ? (
            <MoreRowV2
              title={t('oeInCombos')}
              sub={t('oeInCombosN', { count: holdingCombos.length })}
              onOpen={() => {
                setEditSheet('combos');
              }}
            />
          ) : null}
        </MoreCardV2>
        {mayManage && product === null ? (
          <ComboLink
            onOpen={() => {
              update({ kind: ProductKind.Combo });
            }}
          />
        ) : null}
      </div>
      <DescriptionSheet
        open={descOpen}
        value={form.description}
        readOnly={!mayManage}
        onDone={(description) => {
          setDescOpen(false);
          update({ description });
        }}
        onClose={() => {
          setDescOpen(false);
        }}
      />
      <NamesSheet
        open={namesOpen}
        designs={form.designs.map((design) => {
          const first = photosOf(form, design.key)[0] ?? '';
          return {
            key: design.key,
            name: shownDesignName(design.name),
            cover: media.items.get(first)?.thumbnail,
            photo: form.imageIds.indexOf(first) + 1,
          };
        })}
        onDone={(names) => {
          setNamesOpen(false);
          for (const design of withTypedNames(form.designs, names)) {
            const before = form.designs.find((each) => each.key === design.key);
            if (before && before.name !== design.name)
              designs.sheet?.onRename(design.key, design.name);
          }
        }}
        onClose={() => {
          setNamesOpen(false);
        }}
      />
      {preset || sizeSplit || colourSplit ? (
        <SizeColourSheet
          open={sizeColourOpen}
          preset={preset ?? 'clothing'}
          sizes={sizeSplit?.options.map((option) => option.value) ?? []}
          colours={colourChoices(
            language,
            colourAttribute?.options ?? [],
            colourSplit?.options ?? [],
          )}
          chosenColours={colourSplit?.options.map((option) => option.value) ?? []}
          added={addedColours}
          busy={writer.busy}
          error={optionError}
          sum={sheetSum}
          onOtherColour={() => {
            setColourOpen(true);
          }}
          onDone={(sizes, colours) => {
            void applySizeColour(sizes, colours);
          }}
          onClose={() => {
            setSizeColourOpen(false);
            setAddedColours([]);
          }}
        />
      ) : null}
      <ColourSheet
        open={colourOpen}
        language={language}
        photos={productPhotos}
        onAdd={(colour) => {
          setColourOpen(false);
          setAddedColours((current) => [...current, colour]);
        }}
        onClose={() => {
          setColourOpen(false);
        }}
      />
      <OptionSheet
        open={optionOpen !== null}
        initial={optionInitial}
        busy={writer.busy}
        error={optionError}
        onDone={(option) => {
          void applyOption(option);
        }}
        onClose={() => {
          setOptionOpen(null);
        }}
      />
      <PicturesSheet
        open={picturesFor !== null}
        title={picturesSplit?.name ?? ''}
        values={(picturesSplit?.options ?? []).map((option) => {
          const known = picturesKnown?.options.find((each) => each.id === option.id);
          return {
            id: option.id,
            value: option.value,
            swatch: { swatchColor: option.swatchColor, swatchImage: option.swatchImage },
            own: known === undefined || known.scope === 'shop',
          };
        })}
        photos={productPhotos}
        busy={writer.busy}
        onDone={(on, pictures) => {
          void applyPictures(on, pictures);
        }}
        onClose={() => {
          setPicturesFor(null);
        }}
      />
      <StockBoxSheet
        open={moreSheet === 'stock'}
        value={oneBox}
        unitWord={formUnit}
        measured={isMeasured(form.settings.stockUnit)}
        error={
          singleRead.one === 'whole'
            ? t('errStockWhole', { unit: formUnit })
            : singleRead.one
              ? t('errStockNegative')
              : problems.opening
        }
        onDone={(openingStock) => {
          setMoreSheet(null);
          // One item: the product's own box, or its one variant's (one design, say).
          if (product === null)
            update(
              withCount(
                form.splits.length === 0
                  ? { openingStock }
                  : { variants: form.variants.map((row) => ({ ...row, openingStock })) },
              ),
            );
        }}
        onClose={() => {
          setMoreSheet(null);
        }}
      >
        {product === null ? (form.settings.serialTracked ? stockPart : undefined) : stockPart}
      </StockBoxSheet>
      <UnitSheet
        open={moreSheet === 'unit'}
        unit={form.settings.stockUnit}
        error={problems.unit}
        onDone={(stockUnit) => {
          setMoreSheet(null);
          updateSettings({ stockUnit });
        }}
        onClose={() => {
          setMoreSheet(null);
        }}
      />
      <AmountSheet
        open={moreSheet === 'cost'}
        title={t('pfwCost')}
        label={t('pfwCost')}
        value={form.unitCost}
        prefix="৳"
        help={t('pfwCostHelp')}
        onDone={(unitCost) => {
          setMoreSheet(null);
          update({ unitCost });
        }}
        onClose={() => {
          setMoreSheet(null);
        }}
      />
      <AmountSheet
        open={moreSheet === 'weight'}
        title={t('pfwWeight')}
        label={t('weightKg')}
        value={form.settings.weightKg}
        error={problems.weight}
        extra={
          form.settings.weightKg.trim() !== '' ? (
            <AdjustRow
              on={form.settings.adjustByWeight}
              readOnly={!mayManage}
              onChange={(adjustByWeight) => {
                updateSettings({ adjustByWeight });
              }}
            />
          ) : null
        }
        onDone={(weightKg) => {
          setMoreSheet(null);
          updateSettings({ weightKg });
        }}
        onClose={() => {
          setMoreSheet(null);
        }}
      />
      <SkuSheet
        open={moreSheet === 'sku'}
        rows={
          form.splits.length === 0
            ? [{ key: 'one', label: '', sku: form.single.sku, barcode: form.single.barcode }]
            : items.map((item, at) => ({
                key: keyOf(item.row.optionIds),
                label: item.label || t('pfwItemN', { n: at + 1 }),
                sku: item.row.sku,
                barcode: item.row.barcode,
              }))
        }
        errors={{}}
        onDone={(typed) => {
          setMoreSheet(null);
          if (form.splits.length === 0) {
            const one = typed.get('one');
            if (one) update({ single: one });
            return;
          }
          update({
            variants: form.variants.map((row) => {
              const each = typed.get(keyOf(row.optionIds));
              return each ? { ...row, sku: each.sku, barcode: each.barcode } : row;
            }),
          });
        }}
        onClose={() => {
          setMoreSheet(null);
        }}
      />
      {product ? (
        <Sheet open={editSheet === 'offers'} title={t('oeOffers')} onClose={closeSheet}>
          <div className="flex flex-col gap-3">
            {(product.offers ?? []).length > 0 ? (
              <OfferCards product={product} />
            ) : (
              <p className="text-[15px] text-fg-muted">{t('oeNoOffers')}</p>
            )}
            {mayManage ? (
              <Link
                to="/$shop/offers/new"
                params={{ shop: slug }}
                className="self-start font-semibold text-primary"
              >
                {t('of.newOffer')}
              </Link>
            ) : null}
          </div>
        </Sheet>
      ) : null}
      {product ? (
        <StockChangeSheets
          product={product}
          stock={stock.data}
          change={stockChange}
          onClose={() => {
            setStockChange(null);
          }}
        />
      ) : null}
      <CategoryPicker
        open={picking}
        chosen={{ categoryIds: form.categoryIds, primaryCategoryId: form.primaryCategoryId }}
        onDone={(chosen) => {
          setPicking(false);
          update(chosen);
        }}
        onClose={() => {
          setPicking(false);
        }}
      />
      <ZonesSheet
        open={quickZones}
        chosen={form.deliveryZoneIds}
        onDone={(deliveryZoneIds) => {
          setQuickZones(false);
          update({ deliveryZoneIds });
        }}
        onClose={() => {
          setQuickZones(false);
        }}
      />
      <PhotoMenuSheet
        open={menuPhoto !== null}
        photo={photos.find((photo) => photo.id === menuPhoto) ?? null}
        number={photos.findIndex((photo) => photo.id === menuPhoto) + 1}
        current={menuKey}
        designs={(designs.sheet?.list ?? []).map((design) => {
          const first = photosOf(form, design.key)[0] ?? '';
          return {
            key: design.key,
            label: shownDesignName(design.name),
            cover: design.cover?.thumbnail,
            photo: form.imageIds.indexOf(first) + 1,
          };
        })}
        mayBePlain={menuPhoto !== null && (designs.sheet?.mayBePlain(menuPhoto) ?? true)}
        siblings={grouped ? menuSiblings : []}
        onPhoto={setMenuPhoto}
        onRemove={
          mayManage
            ? () => {
                if (menuPhoto !== null) designs.removePhoto(menuPhoto);
                setMenuPhoto(null);
              }
            : null
        }
        onChoose={(choice) => {
          if (menuPhoto !== null) designs.sheet?.onChoose(menuPhoto, choice);
          setMenuPhoto(null);
        }}
        onClose={() => {
          setMenuPhoto(null);
        }}
      />
    </div>
  );

  return (
    <ShellPage
      title={title}
      actions={product && !quickAdd ? <StockTag state={product.stockState} /> : undefined}
      // §7.49: quick add's row for part 3 under the title -- on the first landing too (ONBOARDING-FLOW-DESIGN §7.9, the
      // owner 2026-12-03: the link card and install row there were redundant after the tour).
      tutorials={quickAdd && product === null && !itemsOpen ? TutorialScreen.QuickAdd : undefined}
      banner={
        faults.length > 0
          ? faults.map((each) => <ErrorBanner key={each.part} error={each.error} />)
          : undefined
      }
    >
      {product === null && !quickAdd ? (
        <KindCard
          value={form.kind}
          onChange={(kind) => {
            update({ kind });
          }}
        />
      ) : null}
      {isCombo ? <ComboOutBanners issues={canMake?.issues ?? []} /> : null}
      {defaults.data && !isCombo && !quickAdd ? (
        <DefaultsLine
          type={presetOf(defaults.data.presetKey)}
          onChange={
            product
              ? null
              : () => {
                  setPicking(true);
                }
          }
        />
      ) : null}
      {typeChange && !isCombo ? (
        <TypeBanner
          text={typeChange.text}
          onUndo={() => {
            const before = typeChange.before;
            setForm((current) => ({ ...current, settings: before }));
            setTypeChange(null);
          }}
        />
      ) : null}
      {stop?.kind === 'limit' && room.data ? (
        <ProductLimitBanner room={room.data} lead={stop.refused ? 'refused' : 'now'} />
      ) : null}
      {refusals.map((each) => (
        <Banner key={each.part} tone="bad">
          <b>{t(PART_WORDS[each.part] ?? 'partFields')}</b> {each.message} {t('partRest')}
        </Banner>
      ))}
      {count > 0 ? (
        <Banner tone="bad">{count === 1 ? t('fixOne') : t('fixMany', { n: count })}</Banner>
      ) : null}
      {media.storageFull && media.storage ? <StorageFullBanner storage={media.storage} /> : null}
      {balanceRefusal ? <ErrorBanner error={balanceRefusal} /> : null}
      {create.isError && !(create.error instanceof ApiClientError) ? (
        <ErrorBanner error={create.error} />
      ) : null}
      {/* The quick Add stock that failed with no row to mark: the server's sentence, above the page. */}
      {addStocks.isError && Object.keys(quickRefused).length === 0 ? (
        <ErrorBanner error={addStocks.error} />
      ) : null}
      {/* On the short form the offers are a row of আরও সেটিংস (§7.50a). */}
      {product && !quickAdd ? <OfferCards product={product} /> : null}
      {quickAdd && fee && product === null && !itemsOpen ? (
        <QuickFee
          need={credits(fee.need, i18n.language)}
          have={credits(fee.have, i18n.language)}
          short={productShort !== null}
          onTopUp={
            allows(viewer, [Permission.BalanceManage])
              ? () => {
                  void navigate({
                    to: '/$shop/balance',
                    params: { shop: slug },
                    search: { topup: 1 },
                  });
                }
              : null
          }
        />
      ) : null}
      {v2 ? (
        v2Page
      ) : quickAdd ? (
        <div className="flex flex-col gap-section lg:grid lg:grid-cols-[1fr_340px] lg:items-start lg:gap-columns">
          <div className="flex flex-col gap-section">
            <QuickCard>
              <QuickPhotos
                form={form}
                photos={photos}
                video={video}
                uploads={media.uploads}
                storage={media.storage}
                labels={designs.labels}
                readOnly={!mayManage}
                onOpen={() => {
                  setMediaOpen(true);
                }}
                onMenu={setMenuPhoto}
                onAddPhotos={media.addPhotos}
                onAddVideo={media.addVideo}
                onDismiss={media.dismiss}
              />
              <NamePrice
                form={form}
                problems={problems}
                readOnly={!mayManage}
                priceLocked={(product?.offers ?? []).some(
                  (offer) => offer.state === OfferState.Running && offer.designIds === null,
                )}
                onChange={update}
              />
              {preset && sizeAttribute && !isCombo && sizesOnCard ? (
                sizeSplit ? (
                  <SplitChips
                    label={t('qaSize')}
                    split={sizeSplit}
                    readOnly={!mayManage}
                    onRemove={(optionId) => {
                      removeOption(sizeSplit, optionId);
                    }}
                    onMore={() => {
                      setSizesOpen(true);
                    }}
                  />
                ) : mayManage ? (
                  <AddSizesButton
                    onOpen={() => {
                      setSizesOpen(true);
                    }}
                  />
                ) : null
              ) : null}
              {cardSplits.map((split) => (
                <SplitChips
                  key={split.attributeId}
                  label={split.name}
                  split={split}
                  readOnly={!mayManage}
                  onRemove={(optionId) => {
                    removeOption(split, optionId);
                  }}
                  onMore={null}
                />
              ))}
              <QuickCategory
                text={categoryWords}
                error={problems.category}
                readOnly={!mayManage}
                onPick={() => {
                  setPicking(true);
                }}
              />
              <Description
                value={form.description}
                error={problems.description}
                readOnly={!mayManage}
                onChange={(description) => {
                  update({ description });
                }}
              />
            </QuickCard>
          </div>
          <div className="flex flex-col gap-section">
            <QuickMore
              form={form}
              open={moreOpen}
              clothing={preset !== null}
              combo={isCombo}
              deliversTo={deliversTo}
              chartText={chartText}
              shopDefault={defaults.data?.shopPaymentPolicy ?? null}
              presetName={defaults.data ? presetOf(defaults.data.presetKey) : ''}
              tax={
                taxes.data && taxes.data.classes.length > 0
                  ? {
                      classes: taxes.data.classes,
                      defaultId: taxes.data.defaultId,
                      value: form.taxClassId === undefined ? taxes.data.defaultId : form.taxClassId,
                      onChange: (taxClassId) => {
                        update({ taxClassId });
                      },
                    }
                  : null
              }
              readOnly={!mayManage}
              errors={problems}
              lead={
                product ? (
                  <EditLead
                    form={form}
                    product={product}
                    extraTypes={extraTypes}
                    onOptions={() => {
                      setEditSheet('options');
                    }}
                    onOffers={() => {
                      setEditSheet('offers');
                    }}
                    onAddOns={() => {
                      setEditSheet('addOns');
                    }}
                    onParts={() => {
                      setEditSheet('parts');
                    }}
                    combos={
                      holdingCombos.length > 0
                        ? {
                            count: holdingCombos.length,
                            onOpen: () => {
                              setEditSheet('combos');
                            },
                          }
                        : null
                    }
                  />
                ) : null
              }
              stock={stockPart}
              stockOptional={product === null || (firstCount && !madeLine)}
              colourLink={
                product === null && photos.length <= 1
                  ? () => {
                      setEditSheet('options');
                    }
                  : null
              }
              onOpen={setMoreOpen}
              onSettings={updateSettings}
              onChange={update}
              onCategory={() => {
                setPicking(true);
              }}
              onZones={() => {
                setQuickZones(true);
              }}
              onChart={() => {
                setChartOpen(true);
              }}
              onOptions={
                product === null
                  ? () => {
                      setEditSheet('options');
                    }
                  : null
              }
              onAddOns={
                product === null
                  ? () => {
                      setEditSheet('addOns');
                    }
                  : null
              }
              onFull={() => {
                // Decision D: today's long editor, with everything typed so far; a count typed comes along, none
                // leaves the type's own stock settings for the long form to ask.
                if (product === null && countsStock(form, quickMode))
                  update(quickBody(form, quickMode));
                setFullOpen(true);
              }}
            />
            {mayManage && product === null ? (
              <ComboLink
                onOpen={() => {
                  update({ kind: ProductKind.Combo });
                }}
              />
            ) : null}
          </div>
          {/* §7.50a: what the card can't hold, each part in the sheet the long editor showed it in. */}
          <Sheet
            open={editSheet === 'options'}
            title={t('qaPricesOptions')}
            onClose={closeSheet}
            footer={
              <Button wide onClick={closeSheet}>
                {t('qaOk')}
              </Button>
            }
          >
            <VariantsCard
              form={form}
              saved={saved}
              product={product}
              kind={kind}
              suggestedIds={defaults.data?.suggestedAttributeIds ?? []}
              stock={stock.data}
              readOnly={!mayManage}
              problems={tableProblems}
              onChange={update}
              designs={
                designAttributeId === null
                  ? null
                  : {
                      attributeId: designAttributeId,
                      coverOf: (key) => media.items.get(photosOf(form, key)[0] ?? '')?.thumbnail,
                      onPhotos: () => {
                        setMediaOpen(true);
                      },
                    }
              }
              onHeldSerials={
                mayReadStock
                  ? (variantId) => {
                      setStockSheet({ kind: 'serials', variantId });
                    }
                  : null
              }
              quick={null}
            />
          </Sheet>
          <Sheet
            open={editSheet === 'addOns'}
            title={t('oeAddOns')}
            onClose={closeSheet}
            footer={
              <Button wide onClick={closeSheet}>
                {t('qaOk')}
              </Button>
            }
          >
            <AddOnsCard
              groups={form.addOns}
              readOnly={!mayManage}
              onChange={(addOns) => {
                update({ addOns });
              }}
            />
          </Sheet>
          {product ? (
            <Sheet open={editSheet === 'offers'} title={t('oeOffers')} onClose={closeSheet}>
              <div className="flex flex-col gap-3">
                {(product.offers ?? []).length > 0 ? (
                  <OfferCards product={product} />
                ) : (
                  <p className="text-[15px] text-fg-muted">{t('oeNoOffers')}</p>
                )}
                {mayManage ? (
                  <Link
                    to="/$shop/offers/new"
                    params={{ shop: slug }}
                    className="self-start font-semibold text-primary"
                  >
                    {t('of.newOffer')}
                  </Link>
                ) : null}
              </div>
            </Sheet>
          ) : null}
          {isCombo ? (
            <Sheet
              open={editSheet === 'parts'}
              title={t('oeComboParts')}
              onClose={closeSheet}
              footer={
                <Button wide onClick={closeSheet}>
                  {t('qaOk')}
                </Button>
              }
            >
              <ComboPartsCard
                parts={form.parts}
                quote={quote}
                canMake={canMake}
                readOnly={!mayManage}
                needsPart={tried && own.parts !== undefined}
                refused={refusedParts}
                onChange={(parts) => {
                  update({ parts });
                }}
              />
            </Sheet>
          ) : null}
          {product ? (
            <StockChangeSheets
              product={product}
              stock={stock.data}
              change={stockChange}
              onClose={() => {
                setStockChange(null);
              }}
            />
          ) : null}
          <CategoryPicker
            open={picking}
            chosen={{ categoryIds: form.categoryIds, primaryCategoryId: form.primaryCategoryId }}
            onDone={(chosen) => {
              setPicking(false);
              update(chosen);
            }}
            onClose={() => {
              setPicking(false);
            }}
          />
          <ZonesSheet
            open={quickZones}
            chosen={form.deliveryZoneIds}
            onDone={(deliveryZoneIds) => {
              setQuickZones(false);
              update({ deliveryZoneIds });
            }}
            onClose={() => {
              setQuickZones(false);
            }}
          />
          {preset ? (
            <SizeSheet
              open={sizesOpen}
              preset={preset}
              picked={sizeSplit?.options.map((option) => option.value) ?? []}
              busy={addOptions.isPending}
              error={addOptions.isError ? errorText(addOptions.error) : null}
              onDone={addSizes}
              onClose={() => {
                setSizesOpen(false);
              }}
            />
          ) : null}
          <PhotoMenuSheet
            open={menuPhoto !== null}
            photo={photos.find((photo) => photo.id === menuPhoto) ?? null}
            number={photos.findIndex((photo) => photo.id === menuPhoto) + 1}
            current={menuPhoto === null ? null : (form.photoDesigns[menuPhoto] ?? null)}
            designs={(designs.sheet?.list ?? []).map((design) => ({
              key: design.key,
              label: design.label,
              cover: design.cover?.thumbnail,
            }))}
            mayBePlain={menuPhoto !== null && (designs.sheet?.mayBePlain(menuPhoto) ?? true)}
            onChoose={(choice) => {
              if (menuPhoto !== null) designs.sheet?.onChoose(menuPhoto, choice);
              setMenuPhoto(null);
            }}
            onClose={() => {
              setMenuPhoto(null);
            }}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-section lg:grid lg:grid-cols-[1fr_340px] lg:items-start lg:gap-columns">
          <div className="flex flex-col gap-section">
            <BasicsCard
              form={form}
              problems={problems}
              readOnly={!mayManage}
              priceLocked={(product?.offers ?? []).some(
                (offer) => offer.state === OfferState.Running && offer.designIds === null,
              )}
              picking={picking}
              onPicking={setPicking}
              onChange={update}
              strip={
                <PhotoStrip
                  photos={photos}
                  video={video}
                  uploads={media.uploads}
                  storage={media.storage}
                  readOnly={!mayManage}
                  onOpen={() => {
                    setMediaOpen(true);
                  }}
                  onAddPhotos={media.addPhotos}
                  onAddVideo={media.addVideo}
                  onDismiss={media.dismiss}
                  designs={form.designs.length}
                />
              }
            />
            {isCombo ? (
              <>
                <ComboPartsCard
                  parts={form.parts}
                  quote={quote}
                  canMake={canMake}
                  readOnly={!mayManage}
                  needsPart={tried && own.parts !== undefined}
                  refused={refusedParts}
                  onChange={(parts) => {
                    update({ parts });
                  }}
                />
                <ComboDeliveryCard
                  settings={form.settings}
                  weightKg={quote?.weightKg ?? null}
                  shopDefault={defaults.data?.shopPaymentPolicy ?? null}
                  readOnly={!mayManage}
                  errors={problems}
                  onSettings={updateSettings}
                />
              </>
            ) : null}
            {defaults.data && !isCombo ? (
              <UpfrontCard
                title={presetOf(defaults.data.presetKey)}
                fields={defaults.data.upFrontFields}
                settings={form.settings}
                chartText={chartText}
                readOnly={!mayManage}
                onSettings={updateSettings}
                onTracking={tracking.choose}
                onChart={() => {
                  setChartOpen(true);
                }}
              />
            ) : null}
            {/* CMB-01, MNU-01: a combo has its parts, no options of its own and no add-ons. */}
            {isCombo ? null : (
              <>
                <VariantsCard
                  form={form}
                  saved={saved}
                  product={product}
                  kind={kind}
                  suggestedIds={defaults.data?.suggestedAttributeIds ?? []}
                  stock={stock.data}
                  readOnly={!mayManage}
                  problems={tableProblems}
                  onChange={update}
                  designs={
                    designAttributeId === null
                      ? null
                      : {
                          attributeId: designAttributeId,
                          coverOf: (key) =>
                            media.items.get(photosOf(form, key)[0] ?? '')?.thumbnail,
                          onPhotos: () => {
                            setMediaOpen(true);
                          },
                        }
                  }
                  onHeldSerials={
                    mayReadStock
                      ? (variantId) => {
                          setStockSheet({ kind: 'serials', variantId });
                        }
                      : null
                  }
                  quick={
                    offersQuick
                      ? {
                          values: quick,
                          problems: quickProblems,
                          onChange: (variantId, value) => {
                            setQuick((current) => ({ ...current, [variantId]: value }));
                            setQuickRefused({});
                            addStocks.reset();
                          },
                        }
                      : null
                  }
                />
                <AddOnsCard
                  groups={form.addOns}
                  readOnly={!mayManage}
                  onChange={(addOns) => {
                    update({ addOns });
                  }}
                />
                <StockDeliveryCard
                  form={form}
                  product={product}
                  shopDefault={defaults.data?.shopPaymentPolicy ?? null}
                  readOnly={!mayManage}
                  errors={problems}
                  onTracking={tracking.choose}
                  onSettings={updateSettings}
                  onChange={update}
                />
              </>
            )}
            <MoreSettings
              combo={isCombo}
              active={form.active}
              tax={
                taxes.data && taxes.data.classes.length > 0
                  ? {
                      classes: taxes.data.classes,
                      defaultId: taxes.data.defaultId,
                      // A new product starts with the shop's default, as the server will give it.
                      value: form.taxClassId === undefined ? taxes.data.defaultId : form.taxClassId,
                      onChange: (taxClassId) => {
                        update({ taxClassId });
                      },
                    }
                  : null
              }
              upFront={defaults.data?.upFrontFields ?? []}
              settings={form.settings}
              single={form.splits.length === 0 && !isCombo ? form.single : null}
              chartText={chartText}
              readOnly={!mayManage}
              busy={duplicate.isPending}
              onActive={(active) => {
                update({ active });
              }}
              onSettings={updateSettings}
              onSingle={(patch) => {
                update({ single: { ...form.single, ...patch } });
              }}
              onChart={() => {
                setChartOpen(true);
              }}
              onDuplicate={
                product
                  ? () => {
                      copy();
                    }
                  : null
              }
              duplicateNote={
                productShort ? (
                  <BalanceNote short={productShort} what={shell('bgWhatCopy')} />
                ) : null
              }
              onRemove={product ? setRemoving : null}
            />
          </div>
          <div className="flex flex-col gap-section">
            {product && mayReadStock && kind.tracked && !isCombo ? (
              <StockCard
                product={product}
                stock={stock.data}
                kind={kind}
                mayManage={mayManageStock}
                onOpen={setStockSheet}
              />
            ) : null}
            {defaults.data && !isCombo ? (
              <WhyCard defaults={defaults.data} suggested={suggestedNames} />
            ) : null}
          </div>
        </div>
      )}
      {mayManage && product === null && productShort ? (
        <BalanceNote id="new-product-balance" short={productShort} what={shell('bgWhatProduct')} />
      ) : null}
      {mayManage ? (
        <ActionBar atEnd>
          {v2 && itemsOpen ? (
            <Button
              onClick={() => {
                setItemsOpen(false);
              }}
            >
              {t('qaOk')}
            </Button>
          ) : (
            <Button
              busy={busy}
              disabled={product === null && productShort !== null}
              aria-describedby={
                product === null && productShort ? 'new-product-balance' : undefined
              }
              onClick={() => {
                submit();
              }}
            >
              {count > 0 ? (count === 1 ? t('fixOne') : t('fixMany', { n: count })) : t('save')}
            </Button>
          )}
        </ActionBar>
      ) : null}
      {product ? (
        <RemoveDialog
          open={inCombos.length > 0 ? null : removing}
          busy={remove.isPending}
          onClose={() => {
            setRemoving(null);
          }}
          onRemove={(hard) => {
            remove.mutate(hard, {
              onSuccess: () => {
                if (hard) forget([], [...saved.imageIds, saved.videoId]);
                setRemoving(null);
                showToast(t(hard ? 'peDeletedToast' : 'peArchivedToast', { name: product.name }));
                leaveTo('/$shop/products');
              },
            });
          }}
          error={remove.isError ? errorText(remove.error) : null}
        />
      ) : null}
      {product && inCombos.length > 0 ? (
        <InCombosDialog
          name={product.name}
          combos={inCombos}
          onClose={() => {
            remove.reset();
            setRemoving(null);
          }}
        />
      ) : null}
      {product ? (
        <StockSheets
          sheet={stockSheet}
          product={product}
          stock={stock.data}
          kind={kind}
          mayManage={mayManageStock}
          onSheet={setStockSheet}
        />
      ) : null}
      <CombosSheet
        open={editSheet === 'combos'}
        combos={holdingCombos}
        onClose={() => {
          setEditSheet(null);
        }}
      />
      {limitAsk ? (
        <ProductLimitSheet
          ask={limitAsk.ask}
          busy={create.isPending || save.isPending || duplicate.isPending}
          failure={limitFailure}
          onYes={limitAsk.yes}
          onClose={() => {
            setLimitAsk(null);
          }}
        />
      ) : null}
      <SavedSheet
        product={justSaved}
        first={firstSaved}
        toast={charged.message}
        onAnother={onAnother}
        onProduct={() => {
          if (justSaved) leaveTo('/$shop/products/$productId', justSaved.id);
        }}
        onClose={() => {
          leaveTo('/$shop/products');
        }}
      />
      <SizeChartSheet
        open={chartOpen}
        chart={form.chart}
        category={categoryChart}
        readOnly={!mayManage}
        onDone={(chart) => {
          setChartOpen(false);
          update({ chart });
        }}
        onClose={() => {
          setChartOpen(false);
        }}
      />
      {tracking.question}
      {designs.dialog}
      <MediaSheet
        open={mediaOpen}
        photos={photos}
        video={video}
        uploads={media.uploads}
        storage={media.storage}
        storageFull={media.storageFull}
        readOnly={!mayManage}
        designs={
          // The product form v2 (PF-13): a design shows a name only once typed; until then its cover's number.
          v2 && designs.sheet
            ? {
                ...designs.sheet,
                list: designs.sheet.list.map((design) => ({
                  ...design,
                  label:
                    shownDesignName(design.name) ||
                    t('mmPhoto', {
                      n: form.imageIds.indexOf(photosOf(form, design.key)[0] ?? '') + 1,
                    }),
                })),
              }
            : designs.sheet
        }
        onReorder={designs.reorder}
        onRemove={(id) => {
          if (id === form.videoId) update({ videoId: null });
          else designs.removePhoto(id);
        }}
        onDismiss={media.dismiss}
        onAddPhotos={media.addPhotos}
        onAddVideo={media.addVideo}
        onClose={() => {
          setMediaOpen(false);
        }}
      />
      <Dialog
        open={blocker.status === 'blocked'}
        title={t('lvTitle')}
        onClose={() => {
          if (blocker.status === 'blocked') blocker.reset();
        }}
        actions={
          <>
            <Button
              tone="outline"
              onClick={() => {
                if (blocker.status === 'blocked') blocker.reset();
              }}
            >
              {t('lvStay')}
            </Button>
            <Button
              tone="danger"
              onClick={() => {
                leaving.current = true;
                forget([...saved.imageIds, saved.videoId], []);
                if (blocker.status === 'blocked') blocker.proceed();
              }}
            >
              {t('lvLeave')}
            </Button>
          </>
        }
      >
        {product ? t('lvEdit', { name: product.name }) : t('lvNew')}
      </Dialog>
    </ShellPage>
  );
}

/** A part the server refused, by name (Part 13's `product-partial`). */
const PART_WORDS: Record<string, string> = {
  fields: 'partFields',
  variants: 'partVariants',
  attributes: 'partAttributes',
  zones: 'partZones',
  chart: 'partChart',
  images: 'partImages',
  video: 'partVideo',
};

/** The server's problems with the options, variants and descriptions, out of all it found. */
function matrixOf(fields: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(fields).filter(
      ([field]) =>
        field.startsWith('variants') ||
        field.startsWith('variantAttributes') ||
        field.startsWith('attributes') ||
        field.startsWith('sharedOpeningStock'),
    ),
  );
}
