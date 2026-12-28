import { Inject, Injectable } from '@nestjs/common';
import { EdgePurges } from '../../shared/edge-cache/services/edge-purges';
import type {
  ProductExportRow,
  ModifierGroupRow,
  NewModifierGroup,
  ProductStateCounts,
  SizeChartContent,
  Transaction,
} from '@lytronix/db';
import {
  AttributeDataType,
  creditsOf,
  AttributeRole,
  AuditAction,
  CAPTURED_DATA_TYPES,
  DeliveryMode,
  FieldProblemCode,
  MAX_VARIANTS_PER_PRODUCT,
  MEASURED_STOCK_UNITS,
  PRODUCT_NAME_MAX_LENGTH,
  ProductKind,
  normalizeSerial,
  SerialFormat,
  ServerFieldProblemCode,
  AUTO_SKU_LAST_SUFFIX,
  autoSkuChoices,
  autoSkuDesignPart,
  autoSkuOf,
  ItemCondition,
  StockState,
  StockTracking,
  StockUnit,
  TenantState,
  VARIANT_DATA_TYPES,
  STOCK_HOLDER_KEY,
  type CreateProductInput,
  type OverLimitAccept,
  type ListProductsQuery,
  type ProductDeliveryZonesInput,
  type ProductImagesInput,
  type ProductVideoInput,
  type SaveProductAttributesInput,
  type SaveVariantsInput,
  type SplitSharedStockInput,
  type UpdateProductInput,
  limitOf,
  OfferState,
  quantityRuleFromColumns,
  quantityRuleOf,
  QuantityRuleKind,
  quantityRuleTooLarge,
  type QuantityRule,
} from '@lytronix/validators';
import { ApiError, FieldsError, type InvalidField } from '../../../common/api-error';
import { UsageWarnings } from '../../usage-warnings/services/usage-warnings';
import { MissingReference } from '../../../common/errors/missing-reference';
import { StockRefused } from '../../../common/errors/stock-refused';
import { UniqueViolation } from '../../../common/errors/unique-violation';
import { coverOf as productCoverOf, type ImageView } from '../../../common/media-links';
import { readSerials } from '../../../common/serial-entry';
import { dhakaDate } from '../../../common/time';
import { PayAsYouGoBillingService } from '../../balance/services/payg-billing.service';
import type {
  AttributeStore,
  CatalogueImageStore,
  CatalogueTransactions,
  CategoryStore,
  ProductChange,
  ProductStockHooks,
  ProductStore,
  SizeChartStore,
  VariantChange,
} from '../ports/catalogue-stores';
import {
  ATTRIBUTE_STORE,
  CATALOGUE_IMAGE_STORE,
  CATALOGUE_TRANSACTIONS,
  CATEGORY_STORE,
  PRODUCT_STORE,
  SIZE_CHART_STORE,
  OFFER_STORE,
} from '../tokens';
import type {
  AttributeRecord,
  CatalogueActor,
  CatalogueShop,
  OptionRecord,
  OrderableVariant,
  ProductAttributeValueRecord,
  ProductAttributeView,
  ProductDefaults,
  ExportedProduct,
  ProductDetail,
  ProductListItem,
  ProductPage,
  ProductRecord,
  SizeChartRecord,
  SizeChartView,
  VariantAttributeView,
  VariantRecord,
  VariantValueRecord,
  VariantView,
  ModifierGroupView,
  ProductOfferView,
} from '../types/catalogue';
import { TaxClasses } from './tax-classes';
import { ProductDesigns, refuseDesign } from './product-designs';
import { ProductOverLimit } from './product-over-limit';
import { CatalogueActivity, type ResolvedActor } from './catalogue-activity';
import { CatalogueImages, refuseUnattachable } from './catalogue-images';
import { ComboParts, comboZones, type ComboPartValues } from './combo-parts';
import { effectiveMode, effectiveVariant } from './effective-variant';
import { settlePaymentPolicy } from './payment-policy';
import { PresetService } from './preset.service';
import { ShopPaymentPolicyService } from './shop-payment-policy.service';
import { SizeChartService } from './size-chart.service';
import { nextFreeSlug, slugOf } from './slug';
import { variantAttributesOf } from './variant-attributes';
import { planVariants, type MatrixProblem, type PlannedVariant } from './variant-matrix';
import { CatalogueWrites } from './catalogue-writes';
import { OfferPrices } from './offer-prices';
import type { OfferStore } from '../ports/offer-store';

type VariantSpec = NonNullable<CreateProductInput['variants']>[number];
type DescriptionInput = SaveProductAttributesInput['attributes'][number];
type MatrixInput = SaveVariantsInput['variantAttributes'];

/** A variant-defining attribute after its ids have been checked: the attribute and its listed options, in order. */
interface ResolvedMatrix {
  attributes: { attribute: AttributeRecord; optionIds: string[] }[];
  planned: PlannedVariant<VariantSpec>[];
}

/** An informational or captured-at-order attribute after checking it fits its type (ATL-02, ATR-08). */
interface ResolvedDescription {
  attribute: AttributeRecord;
  role: AttributeRole.Informational | AttributeRole.CapturedAtOrder;
  optionIds: string[];
  textValue: string | null;
  numberValue: string | null;
  boolValue: boolean | null;
}

function money(value: number | null | undefined): string | null | undefined {
  return value === undefined ? undefined : value === null ? null : String(value);
}

// PRD-18: what a copy's name ends with.
const COPY_SUFFIX = ' (copy)';
// PD-10: an automatic SKU is looked for among itself and -2 to -9 first; further suffixes only when all are taken.
const AUTO_SKU_FIRST_CHOICES = 9;

/** PRD-18: "<name> (copy)", the name shortened if it would not fit otherwise. */
function copyName(name: string): string {
  const room = PRODUCT_NAME_MAX_LENGTH - COPY_SUFFIX.length;
  return `${name.length > room ? name.slice(0, room).trimEnd() : name}${COPY_SUFFIX}`;
}

/** PRD-17: what a stored chart shows, to copy it: its table or its image. */
function chartContent(chart: SizeChartRecord): SizeChartContent | null {
  if (chart.imageId !== null) return { imageId: chart.imageId };
  return chart.tableRows !== null ? { rows: chart.tableRows } : null;
}

/** SB-21: refuses a regular price below the price it stands beside. */
/** QD-25: a ৳ cut more than x pieces cost at the price could never be taken whole; refused, naming what they cost. */
function refuseRuleAbovePrice(rule: QuantityRule | null, price: string): void {
  if (!quantityRuleTooLarge(rule, Number(price)) || rule === null) return;
  throw new FieldsError([
    {
      field: 'quantityRule.amount',
      problem: FieldProblemCode.TooLarge,
      messageKey: 'QuantityRuleAbovePrice',
      params: { max: String(rule.minQuantity * Number(price)) },
    },
  ]);
}

/** QD-1 (§7.1): a rule as the product's three columns; null clears all three. */
function ruleColumns(rule: QuantityRule | null): {
  qtyRuleMin: number | null;
  qtyRuleKind: QuantityRuleKind | null;
  qtyRuleAmount: number | null;
} {
  return rule === null
    ? { qtyRuleMin: null, qtyRuleKind: null, qtyRuleAmount: null }
    : { qtyRuleMin: rule.minQuantity, qtyRuleKind: rule.kind, qtyRuleAmount: rule.amount };
}

function refuseRegularBelow(regular: string | null, price: string, field: string): void {
  if (regular === null || Number(regular) >= Number(price)) return;
  throw new FieldsError([
    {
      field,
      problem: FieldProblemCode.TooSmall,
      messageKey: 'RegularPriceBelowPrice',
      params: { min: price },
    },
  ]);
}

/** SB-21: each variant's own regular price is at least its price (its own, else the product's). */
function checkVariantRegularPrices(variants: VariantSpec[] | undefined, basePrice: string): void {
  (variants ?? []).forEach((spec, index) => {
    if (spec.regularPrice === undefined || spec.regularPrice === null) return;
    const price = spec.price === undefined || spec.price === null ? basePrice : String(spec.price);
    refuseRegularBelow(String(spec.regularPrice), price, `variants.${String(index)}.regularPrice`);
  });
}

function variantChangeOf(spec: VariantSpec | null): VariantChange {
  if (!spec) return {};
  const change: VariantChange = {};
  const price = money(spec.price);
  if (price !== undefined) change.price = price;
  const regular = money(spec.regularPrice);
  if (regular !== undefined) change.regularPrice = regular;
  const weight = money(spec.weightKg);
  if (weight !== undefined) change.weightKg = weight;
  const charge = money(spec.deliveryCharge);
  if (charge !== undefined) change.deliveryCharge = charge;
  if (spec.sku !== undefined) change.sku = spec.sku;
  if (spec.barcode !== undefined) change.barcode = spec.barcode;
  if (spec.deliveryMode !== undefined) change.deliveryMode = spec.deliveryMode;
  if (spec.active !== undefined) change.active = spec.active;
  return change;
}

/**
 * PRD-01 to PRD-05, PRD-13 to PRD-18, ATR-03 to ATR-15, ATL-02 to ATL-04, PST-02, PST-06, PYG-16, LND-04: a shop's
 * products.
 * A product saves with its attributes and variants in one transaction, counts once against the plan's product
 * limit however many variants it has, is charged the pay-as-you-go fee once at creation, keeps its link slug
 * through renames, and moves the catalogue version with every change (CCH-02).
 */
/**
 * INV-15: the database refused to let go of a variant or product while units are held for orders -- retiring it,
 * deleting it for good. Those orders ship or are cancelled first.
 */
function refuseHeld(error: unknown): never {
  if (error instanceof StockRefused && error.kind === 'held') {
    throw new ApiError('conflict', 'UnitsHeldForOrders', {});
  }
  throw error;
}

/** MNU-01: the groups as a product's request gives them, in order, as they are saved. */
function modifierGroupsOf(
  groups: NonNullable<CreateProductInput['modifierGroups']>,
): NewModifierGroup[] {
  return groups.map((group) => ({
    name: group.name,
    minSelect: group.minSelect,
    maxSelect: group.maxSelect,
    options: group.options.map((option) => ({
      name: option.name,
      priceChange: option.priceChange.toFixed(2),
      isDefault: option.isDefault === true,
      // PF-08: the add-on's picture; the database takes only a ready image of the shop's.
      imageId: option.imageId ?? null,
    })),
  }));
}

/**
 * MNU-01: a saved group as the product and an order read it; PF-08: each option with its picture's links, none when it
 * has none or its image is not a ready one of the shop's.
 */
function modifierGroupView(
  group: ModifierGroupRow,
  pictures: ReadonlyMap<string, ImageView>,
): ModifierGroupView {
  return {
    id: group.id,
    name: group.name,
    minSelect: group.minSelect,
    maxSelect: group.maxSelect,
    options: group.options.map((option) => ({
      id: option.id,
      name: option.name,
      priceChange: option.priceChange,
      isDefault: option.isDefault,
      image: option.imageId === null ? null : (pictures.get(option.imageId) ?? null),
    })),
  };
}

const EXPORT_BATCH = 500;

@Injectable()
export class ProductService {
  constructor(
    @Inject(CATALOGUE_TRANSACTIONS) private readonly transactions: CatalogueTransactions,
    @Inject(CatalogueWrites) private readonly writes: CatalogueWrites,
    @Inject(PRODUCT_STORE) private readonly products: ProductStore,
    @Inject(ProductOverLimit) private readonly overLimit: ProductOverLimit,
    @Inject(CATEGORY_STORE) private readonly categories: CategoryStore,
    @Inject(ATTRIBUTE_STORE) private readonly attributes: AttributeStore,
    @Inject(SIZE_CHART_STORE) private readonly charts: SizeChartStore,
    @Inject(PresetService) private readonly presets: PresetService,
    @Inject(ShopPaymentPolicyService) private readonly shopPolicy: ShopPaymentPolicyService,
    @Inject(PayAsYouGoBillingService) private readonly payAsYouGo: PayAsYouGoBillingService,
    @Inject(CatalogueActivity) private readonly activity: CatalogueActivity,
    @Inject(CATALOGUE_IMAGE_STORE) private readonly photos: CatalogueImageStore,
    @Inject(CatalogueImages) private readonly images: CatalogueImages,
    @Inject(UsageWarnings) private readonly warnings: UsageWarnings,
    @Inject(SizeChartService) private readonly sizeCharts: SizeChartService,
    @Inject(ComboParts) private readonly combos: ComboParts,
    @Inject(TaxClasses) private readonly taxes: TaxClasses,
    @Inject(ProductDesigns) private readonly designs: ProductDesigns,
    @Inject(EdgePurges) private readonly edge: EdgePurges,
    @Inject(OFFER_STORE) private readonly offers: OfferStore,
    @Inject(OfferPrices) private readonly offerPrices: OfferPrices,
  ) {}

  /** LIM-02, PRD-04, OQ-P11: the products the shop's limit counts, archived ones too. */
  liveCount(tenantId: string): Promise<number> {
    return this.transactions.run((tx) => this.products.countHeldProducts(tx, tenantId));
  }

  /**
   * PRD-12, INV-08: Home's product figures -- the products not archived, the active ones, and the active ones low or
   * out of stock.
   */
  stateCounts(tenantId: string): Promise<ProductStateCounts> {
    return this.transactions.run((tx) => this.products.countByState(tx, tenantId));
  }

  /**
   * PRD-12: the dashboard's list, 20 to a page by default, archived products left out; with the shop's product limit,
   * so the list can say a new one will not fit before it is typed (PRD-04).
   */
  list(shop: CatalogueShop, query: ListProductsQuery): Promise<ProductPage> {
    const tenantId = shop.id;
    return this.transactions.run(async (tx) => {
      const { rows, total, counts } = await this.products.listProducts(tx, tenantId, {
        search: query.search,
        categoryId: query.categoryId,
        archived: query.archived,
        active: query.active,
        stockState: query.stock,
        offset: (query.page - 1) * query.limit,
        limit: query.limit,
      });
      // PRD-11: each product's first photo, for the list.
      const photos = await this.images.ofProducts(
        tx,
        tenantId,
        rows.map(({ product }) => product.id),
      );
      // OF-23: the offer holding each, a running one before one not started.
      const holders = await this.offers.holders(
        tx,
        tenantId,
        rows.map(({ product }) => product.id),
        null,
      );
      const offerOf = (productId: string): ProductListItem['offer'] => {
        const mine = holders.filter((row) => row.productId === productId);
        const found = mine.find((row) => row.offerState === OfferState.Running) ?? mine[0];
        return found ? { id: found.offerId, name: found.offerName, state: found.offerState } : null;
      };
      const products: ProductListItem[] = rows.map(
        ({ product, variantCount, designCount, available }) => ({
          id: product.id,
          name: product.name,
          slug: product.slug,
          basePrice: product.basePrice,
          minPrice: product.minPrice,
          maxPrice: product.maxPrice,
          minRegularPrice: product.minRegularPrice,
          bestDiscount: product.bestDiscount,
          active: product.active,
          stockState: product.stockState,
          primaryCategoryId: product.primaryCategoryId,
          variantCount,
          designCount,
          stockTracking: product.stockTracking,
          available,
          stockUnit: product.stockUnit,
          kind: product.kind,
          image: photos.get(product.id)?.[0] ?? null,
          offer: offerOf(product.id),
          createdAt: product.createdAt,
        }),
      );
      return {
        products,
        page: query.page,
        limit: query.limit,
        total,
        pages: Math.ceil(total / query.limit),
        counts,
        productLimit: limitOf(shop.planLimits, 'products'),
      };
    });
  }

  get(tenantId: string, productId: string): Promise<ProductDetail> {
    return this.transactions.run((tx) => this.detail(tx, tenantId, productId));
  }

  /**
   * CMB-08 (TENANT-DASHBOARD-DESIGN §7.50a, §7.50b): the combos any of the product's variants is a part of, named, for
   * its page's কম্বোতে আছে row and its edit's যে কম্বোতে আছে. None for a product in no combo; a product that isn't the
   * shop's, or never was, is not found, as its own read is.
   */
  combosHolding(tenantId: string, productId: string): Promise<{ id: string; name: string }[]> {
    return this.transactions.run(async (tx) => {
      const product = await this.products.findProduct(tx, tenantId, productId, true);
      if (!product) throw new ApiError('not_found', 'ProductNotFound', {});
      const variants = await this.products.listVariants(tx, tenantId, productId, true);
      const combos = await this.combos.usedBy(
        tx,
        tenantId,
        variants.map((variant) => variant.id),
      );
      return combos.map((combo) => ({ id: combo.id, name: combo.name }));
    });
  }

  /** LIF-16: every product of the shop and its variants, for its data export. */
  listForExport(tenantId: string): Promise<ExportedProduct[]> {
    return this.transactions.run(async (tx) => {
      const all: ExportedProduct[] = [];
      let after: string | null = null;
      for (;;) {
        const batch: ProductExportRow[] = await this.products.listForExport(
          tx,
          tenantId,
          after,
          EXPORT_BATCH,
        );
        const variants = await this.products.listVariantsForExport(
          tx,
          tenantId,
          batch.map((row) => row.id),
        );
        const labels = await this.combos.labelsOf(
          tx,
          tenantId,
          variants.map((row) => row.id),
        );
        for (const product of batch) {
          all.push({
            ...product,
            variants: variants
              .filter((row) => row.productId === product.id)
              .map((row) => ({ ...row, label: labels.get(row.id) ?? '' })),
          });
        }
        const last = batch.at(-1);
        if (!last || batch.length < EXPORT_BATCH) return all;
        after = last.id;
      }
    });
  }

  /** PRD-01, ATR-03, ATR-11: a product, its attributes and its variants, saved together or not at all. */
  async create(
    shop: CatalogueShop,
    input: CreateProductInput,
    actor: CatalogueActor,
    stock?: ProductStockHooks,
  ): Promise<ProductDetail> {
    return (await this.createPaying(shop, input, actor, stock)).product;
  }

  /**
   * The same, with the whole credits its save took past the plan (OQ-P2, OQ-P8) -- for the Facebook import, which keeps
   * its products to the one total the seller said yes to (OQ-P3).
   */
  async createPaying(
    shop: CatalogueShop,
    input: CreateProductInput,
    actor: CatalogueActor,
    stock?: ProductStockHooks,
  ): Promise<{ product: ProductDetail; credits: number }> {
    const who = await this.activity.resolve(shop.id, actor);
    return this.writes.run(shop.id, async (tx) => {
      // PRD-04: product creations count against the limit one after the other.
      await this.products.lockCatalogue(tx, shop.id);
      // OQ-P1, OQ-P8: past the plan's products or storage, with the seller's yes on the sheet.
      const overLimit = await this.overLimit.dueWithin(tx, shop, true, mediaOf(input));
      await this.overLimit.requireWithin(tx, shop, overLimit, input.overLimit);

      const categoryIds = await this.checkCategories(
        tx,
        shop.id,
        input.categoryIds ?? (input.primaryCategoryId ? [input.primaryCategoryId] : []),
      );
      const primaryCategoryId = input.primaryCategoryId ?? categoryIds[0] ?? null;
      // PST-06: the primary category, or the nearest one above it, may make it behave like another shop type.
      const defaults =
        (await this.presets.defaultsWithin(tx, shop, primaryCategoryId)) ??
        (await this.presets.defaultsFor(shop.businessType));
      const fields = this.newProductFields(input, defaults);
      // CMB-01: a combo's parts, checked before anything is written; it counts no stock of its own.
      const combo = input.kind === ProductKind.Combo;
      const parts: ComboPartValues[] = combo
        ? await this.combos.check(tx, shop.id, input.parts ?? [])
        : [];
      this.checkOpeningStock(input, fields);
      this.checkSerialUnits(fields);
      const shared = fields.sharedStock === true;
      this.checkPacks(input.variants, shared, fields.stockUnit);
      checkVariantRegularPrices(input.variants, fields.basePrice);
      await this.refuseTakenSerials(tx, shop.id, input, fields, stock);

      // TAX-01 (agreed 2026-10-30): the class given, or the shop's default one.
      const taxClassId = await this.taxes.resolveWithin(tx, shop.id, input.taxClassId, true);
      const base = slugOf(input.name, 'product');
      const slug = nextFreeSlug(base, await this.products.slugsLike(tx, shop.id, base));
      const product = await this.products.insertProduct(tx, {
        tenantId: shop.id,
        slug,
        ...fields,
        primaryCategoryId,
        taxClassId: taxClassId ?? null,
        ...(combo ? { kind: ProductKind.Combo } : {}),
      });
      await this.products.replaceCategoryLinks(tx, shop.id, product.id, categoryIds);
      if (input.modifierGroups && input.modifierGroups.length > 0) {
        // PF-08: an add-on's picture that is not a ready image of the shop's is refused by its field.
        await this.products
          .replaceModifierGroups(tx, shop.id, product.id, modifierGroupsOf(input.modifierGroups))
          .catch((error: unknown) => refuseUnattachable(error, 'modifierGroups'));
      }
      // ATR-19 (PD-16): its designs come with its photos, so its variants are read once the designs exist; a variant
      // names a new design by the request's key, which becomes the design's id here.
      const designIds = await this.attachMedia(tx, shop.id, product.id, input);
      const designOf = (optionId: string): string => designIds.get(optionId) ?? optionId;
      const variants = input.variants?.map((variant) => ({
        ...variant,
        optionIds: variant.optionIds.map(designOf),
      }));
      const matrix = await this.resolveMatrix(
        tx,
        shop.id,
        (input.variantAttributes ?? []).map((entry) => ({
          ...entry,
          optionIds: entry.optionIds.map(designOf),
        })),
        variants,
        product.id,
      );
      const described = await this.resolveDescriptions(
        tx,
        shop.id,
        input.attributes ?? [],
        new Set(matrix.attributes.map((entry) => entry.attribute.id)),
      );
      if (input.deliveryZoneIds && input.deliveryZoneIds.length > 0) {
        await this.limitDeliveryZones(
          tx,
          shop.id,
          product.id,
          input.deliveryZoneIds,
          'deliveryZoneIds',
        );
      }
      if (input.sizeChart) {
        await this.sizeCharts.putOnProductWithin(
          tx,
          shop.id,
          product.id,
          input.sizeChart,
          'sizeChart.imageId',
        );
      }
      await this.writeMatrixAttributes(tx, shop.id, product.id, matrix, new Set());
      await this.writeDescriptions(tx, shop.id, product.id, described, matrix.attributes.length);
      await this.writeVariants(tx, shop.id, product.id, matrix.planned, [], variants, shared);
      // PD-10: a new product's variants without a SKU get one.
      await this.fillSkus(tx, shop.id, product.id);
      await this.refreshPrices(tx, shop.id, product.id);
      if (combo) {
        await this.combos.write(tx, shop.id, product.id, parts);
        // CMB-02: what its parts can make sets its state now.
        await stock?.refreshStockState(tx, shop.id, product.id);
      }
      const holderId = shared ? await this.ensureStockHolder(tx, shop.id, product.id) : null;
      const opening = await this.openingLines(
        tx,
        shop.id,
        product.id,
        matrix.planned,
        product.serialFormat,
      );
      // INV-24: stock already on the shelf loose, in the product's unit, on top of any given as packs.
      if (holderId !== null && (input.sharedOpeningStock ?? 0) > 0) {
        opening.push({
          variantId: holderId,
          quantity: String(input.sharedOpeningStock),
          ...(input.sharedOpeningBatch ? { batch: input.sharedOpeningBatch } : {}),
          ...(input.sharedOpeningUnitCost !== undefined
            ? { unitCost: String(input.sharedOpeningUnitCost) }
            : {}),
        });
      }
      if (opening.length > 0) {
        if (!stock) throw new Error('opening stock is recorded through the inventory hooks');
        await stock.recordOpeningStock(tx, shop.id, product.id, opening, who);
      }

      // PYG-16: once, at creation, whatever the number of variants; part of this transaction, so a creation that
      // fails takes its charge with it.
      if (shop.state === TenantState.PayAsYouGo || shop.usageFees === true) {
        await this.payAsYouGo.chargeProductCreationFee(tx, shop.id, product.id);
      }
      await this.overLimit.chargeWithin(tx, shop, overLimit, product.id);
      await this.record(tx, shop.id, who, AuditAction.ProductCreated, product.id, {
        name: product.name,
        price: product.basePrice,
        variants: matrix.planned.length,
        ...(shared ? { sharedStock: true } : {}),
        ...(combo ? { comboParts: parts.length } : {}),
        ...(opening.length > 0 ? { openingStock: opening.length } : {}),
      });
      await this.products.bumpVersion(tx, shop.id);
      await this.edge.listing(tx, shop.id, [product.id]);
      return {
        product: await this.detail(tx, shop.id, product.id),
        credits: creditsOf(overLimit.total),
      };
    });
  }

  /**
   * PRD-18: a copy of the product in one action: its fields, categories, attributes, live variants (with their
   * prices, weights and delivery overrides, but no SKU or barcode, which stay the original's) and its own size
   * chart. The copy is inactive, named "<name> (copy)" with a new slug, holds no stock, and counts toward the
   * product limit and the pay-as-you-go fee like any new product.
   */
  async duplicate(
    shop: CatalogueShop,
    productId: string,
    actor: CatalogueActor,
    stock?: ProductStockHooks,
    accept?: OverLimitAccept,
  ): Promise<ProductDetail> {
    const who = await this.activity.resolve(shop.id, actor);
    return this.writes.run(shop.id, async (tx) => {
      await this.products.lockCatalogue(tx, shop.id);
      // OQ-P3: a copy counts as adding one.
      const overLimit = await this.overLimit.dueWithin(tx, shop, true, []);
      await this.overLimit.requireWithin(tx, shop, overLimit, accept);
      const source = await this.findLive(tx, shop.id, productId);

      const name = copyName(source.name);
      const base = slugOf(name, 'product');
      const slug = nextFreeSlug(base, await this.products.slugsLike(tx, shop.id, base));
      const copy = await this.products.insertProduct(tx, {
        tenantId: shop.id,
        slug,
        name,
        description: source.description,
        basePrice: source.basePrice,
        stockUnit: source.stockUnit,
        stockTracking: source.stockTracking,
        batchTracked: source.batchTracked,
        serialTracked: source.serialTracked,
        serialFormat: source.serialFormat,
        sharedStock: source.sharedStock,
        lowStockThreshold: source.lowStockThreshold,
        deliveryCharge: source.deliveryCharge,
        weightKg: source.weightKg,
        deliveryMode: source.deliveryMode,
        paymentPolicy: source.paymentPolicy,
        advanceAmount: source.advanceAmount,
        // QD-36: the copy takes the rule too.
        qtyRuleMin: source.qtyRuleMin,
        qtyRuleKind: source.qtyRuleKind,
        qtyRuleAmount: source.qtyRuleAmount,
        primaryCategoryId: source.primaryCategoryId,
        taxClassId: source.taxClassId,
        // PRD-11, PRD-18: the copy shows the same video, one item in the library.
        videoId: source.videoId,
        sortOrder: source.sortOrder,
        active: false,
        itemCondition: source.itemCondition,
        stockState:
          source.stockTracking === StockTracking.NotTracked && source.kind !== ProductKind.Combo
            ? StockState.In
            : StockState.Out,
        kind: source.kind,
      });
      // MNU-01 (Slice 4.6b): the copy has the same modifier groups.
      const groups = await this.products.listModifierGroups(tx, shop.id, [source.id]);
      if (groups.length > 0) {
        await this.products.replaceModifierGroups(
          tx,
          shop.id,
          copy.id,
          groups.map((group) => ({
            name: group.name,
            minSelect: group.minSelect,
            maxSelect: group.maxSelect,
            options: group.options.map((option) => ({
              name: option.name,
              priceChange: option.priceChange,
              isDefault: option.isDefault,
              imageId: option.imageId,
            })),
          })),
        );
      }

      const links = await this.products.listCategoryLinks(tx, shop.id, [productId]);
      await this.products.replaceCategoryLinks(
        tx,
        shop.id,
        copy.id,
        links.map((link) => link.categoryId),
      );
      const attributeRows = await this.products.listProductAttributes(tx, shop.id, productId);
      await this.products.insertProductAttributes(
        tx,
        attributeRows.map((row) => ({ ...row, productId: copy.id })),
      );
      const values = await this.products.listAttributeValues(tx, shop.id, productId);
      await this.products.insertAttributeValues(
        tx,
        values.map((value) => ({
          tenantId: shop.id,
          productId: copy.id,
          attributeId: value.attributeId,
          optionId: value.optionId,
          textValue: value.textValue,
          numberValue: value.numberValue,
          boolValue: value.boolValue,
        })),
      );

      // ATR-19 (PD-13): the copy's own designs, which its variants and photos then show.
      const designCopies = await this.designs.copy(tx, shop.id, productId, copy.id);
      const ownDesign = (optionId: string | null): string | null =>
        optionId === null ? null : (designCopies.get(optionId) ?? optionId);
      const variants = await this.products.listVariants(tx, shop.id, productId, false);
      const variantValues = await this.products.listVariantValues(
        tx,
        shop.id,
        variants.map((variant) => variant.id),
      );
      const copiedValues: VariantValueRecord[] = [];
      // OFFERS-PLAN: a size a running offer has priced is copied at its own price from before the offer.
      const beforeOffer = new Map(
        (await this.offers.pricesOfProducts(tx, shop.id, [productId])).map((row) => [
          row.variantId,
          row.priceBefore,
        ]),
      );
      for (const variant of variants) {
        const row = await this.products.insertVariant(tx, {
          tenantId: shop.id,
          productId: copy.id,
          combinationKey: variant.combinationKey
            .split('&')
            .map((pair) => {
              const [attributeId, optionId] = pair.split('=');
              return optionId === undefined
                ? pair
                : `${String(attributeId)}=${String(ownDesign(optionId))}`;
            })
            .join('&'),
          price: beforeOffer.has(variant.id)
            ? (beforeOffer.get(variant.id) ?? null)
            : variant.price,
          weightKg: variant.weightKg,
          deliveryCharge: variant.deliveryCharge,
          deliveryMode: variant.deliveryMode,
          packAmount: variant.packAmount,
          active: variant.active,
        });
        for (const value of variantValues) {
          if (value.variantId === variant.id) {
            copiedValues.push({
              ...value,
              productId: copy.id,
              variantId: row.id,
              optionId: ownDesign(value.optionId) ?? value.optionId,
            });
          }
        }
      }
      await this.products.insertVariantValues(tx, copiedValues);
      // INV-24: the copy shares its stock the same way, with a stock holder of its own, empty.
      if (source.sharedStock) await this.ensureStockHolder(tx, shop.id, copy.id);
      // PRD-18, PD-10: a SKU is one variant's alone, so the copy's variants get SKUs of their own.
      await this.fillSkus(tx, shop.id, copy.id);

      const chart = await this.charts.findChart(tx, shop.id, { productId });
      const content = chart ? chartContent(chart) : null;
      if (content) await this.charts.putChart(tx, shop.id, { productId: copy.id }, content);
      // PRD-11, PRD-18: the copy shows the same photos, in the same order; each stays one item in the library.
      const photos = await this.photos.listProductImages(tx, shop.id, [productId]);
      if (photos.length > 0) {
        await this.photos.setProductImages(
          tx,
          shop.id,
          copy.id,
          photos.map((photo) => ({
            mediaId: photo.mediaId,
            designOptionId: ownDesign(photo.designOptionId),
          })),
        );
      }
      // DLV-07: the copy goes where the original goes.
      await this.products.replaceDeliveryZones(
        tx,
        shop.id,
        copy.id,
        await this.products.listDeliveryZoneIds(tx, shop.id, productId),
      );
      await this.refreshPrices(tx, shop.id, copy.id);
      // CMB-10: a duplicated combo has the same parts.
      if (source.kind === ProductKind.Combo) {
        await this.combos.copy(tx, shop.id, productId, copy.id);
        await stock?.refreshStockState(tx, shop.id, copy.id);
      }

      if (shop.state === TenantState.PayAsYouGo || shop.usageFees === true) {
        await this.payAsYouGo.chargeProductCreationFee(tx, shop.id, copy.id);
      }
      await this.overLimit.chargeWithin(tx, shop, overLimit, copy.id);
      await this.record(tx, shop.id, who, AuditAction.ProductCreated, copy.id, {
        name: copy.name,
        price: copy.basePrice,
        variants: variants.length,
        duplicateOf: productId,
      });
      await this.products.bumpVersion(tx, shop.id);
      await this.edge.listing(tx, shop.id, [copy.id]);
      return this.detail(tx, shop.id, copy.id);
    });
  }

  /**
   * PRD-11: the product's photos become these, in the order shown -- each a ready image of the shop's; an empty list
   * removes them all. Removing a photo keeps it in the library.
   */
  async setImages(
    shop: CatalogueShop,
    productId: string,
    input: ProductImagesInput,
    actor: CatalogueActor,
    stock?: ProductStockHooks,
  ): Promise<ProductDetail> {
    const who = await this.activity.resolve(shop.id, actor);
    return this.writes.run(shop.id, async (tx) => {
      await this.findLive(tx, shop.id, productId);
      // OQ-P9: new photos past the plan's storage, paid for with this save.
      const overLimit = await this.overLimit.dueWithin(tx, shop, false, imagesOf(input));
      await this.overLimit.requireWithin(tx, shop, overLimit, input.overLimit);
      await this.overLimit.chargeWithin(tx, shop, overLimit, productId);
      // ATR-19 (PD-16): the designs as this save names them, then the photos showing them.
      const saved = await this.designs.save(tx, shop.id, productId, input);
      const field = input.photos === undefined ? 'mediaIds' : 'photos';
      try {
        await this.photos.setProductImages(tx, shop.id, productId, saved.photos);
      } catch (error) {
        refuseDesign(error, field);
        refuseUnattachable(error, field);
      }
      if (saved.retired.length > 0) {
        // A design no photo shows stops being offered, and its variants with it, unless units are held for orders.
        await this.designs.retire(tx, shop.id, saved.retired);
        const variants = await this.products.listVariants(tx, shop.id, productId, true);
        const going = variants.filter(
          (row) =>
            row.deletedAt === null &&
            saved.retired.some((id) =>
              row.combinationKey.split('&').some((pair) => pair.endsWith(`=${id}`)),
            ),
        );
        await this.products
          .retireVariants(
            tx,
            shop.id,
            going.map((row) => row.id),
          )
          .catch(refuseHeld);
        await this.refreshPrices(tx, shop.id, productId);
        await stock?.refreshStockState(tx, shop.id, productId);
      }
      await this.record(tx, shop.id, who, AuditAction.ProductImagesSaved, productId, {
        mediaIds: saved.photos.map((photo) => photo.mediaId),
        ...(input.photos === undefined
          ? {}
          : {
              designs: saved.photos.filter((photo) => photo.designOptionId !== null).length,
              retiredDesigns: saved.retired.length,
            }),
      });
      await this.products.bumpVersion(tx, shop.id);
      await this.edge.products(tx, shop.id, [productId]);
      return this.detail(tx, shop.id, productId);
    });
  }

  /** PRD-11: the product's one video, a ready video of the shop's, or none. Removing it keeps it in the library. */
  async setVideo(
    shop: CatalogueShop,
    productId: string,
    input: ProductVideoInput,
    actor: CatalogueActor,
  ): Promise<ProductDetail> {
    const who = await this.activity.resolve(shop.id, actor);
    return this.writes.run(shop.id, async (tx) => {
      await this.findLive(tx, shop.id, productId);
      // OQ-P9: a new video past the plan's storage, paid for with this save.
      const overLimit = await this.overLimit.dueWithin(
        tx,
        shop,
        false,
        input.mediaId === null ? [] : [input.mediaId],
      );
      await this.overLimit.requireWithin(tx, shop, overLimit, input.overLimit);
      await this.overLimit.chargeWithin(tx, shop, overLimit, productId);
      try {
        await this.products.updateProduct(tx, shop.id, productId, { videoId: input.mediaId });
      } catch (error) {
        refuseUnattachable(error, 'mediaId');
      }
      await this.record(tx, shop.id, who, AuditAction.ProductVideoSaved, productId, {
        mediaId: input.mediaId,
      });
      await this.products.bumpVersion(tx, shop.id);
      await this.edge.products(tx, shop.id, [productId]);
      return this.detail(tx, shop.id, productId);
    });
  }

  /** DLV-07: limits where the product may be delivered; an empty list lifts the limit. */
  async setDeliveryZones(
    shop: CatalogueShop,
    productId: string,
    input: ProductDeliveryZonesInput,
    actor: CatalogueActor,
  ): Promise<ProductDetail> {
    const who = await this.activity.resolve(shop.id, actor);
    return this.writes.run(shop.id, async (tx) => {
      await this.findLive(tx, shop.id, productId);
      const zoneIds = await this.limitDeliveryZones(
        tx,
        shop.id,
        productId,
        input.zoneIds,
        'zoneIds',
      );
      await this.record(tx, shop.id, who, AuditAction.ProductUpdated, productId, {
        deliveryZoneIds: zoneIds,
      });
      await this.products.bumpVersion(tx, shop.id);
      await this.edge.products(tx, shop.id, [productId]);
      return this.detail(tx, shop.id, productId);
    });
  }

  /**
   * CCH-11: the product's price range again. The owner, 2026-11-25: the storefront's অফার link shows only while
   * something is on sale, on every page's header, so a product going on sale or coming off it drops the shop's kept
   * pages too (an offer starting or ending already does, through the catalogue version).
   */
  private async refreshPrices(tx: Transaction, tenantId: string, productId: string): Promise<void> {
    if (await this.products.refreshPriceRange(tx, tenantId, productId)) {
      await this.edge.shop(tx, tenantId);
    }
  }

  /** DLV-07: the zones a product may be delivered to, each once; one the shop does not have is refused by `field`. */
  private async limitDeliveryZones(
    tx: Transaction,
    tenantId: string,
    productId: string,
    requested: readonly string[],
    field: string,
  ): Promise<string[]> {
    const zoneIds = [...new Set(requested)];
    try {
      await this.products.replaceDeliveryZones(tx, tenantId, productId, zoneIds);
    } catch (error) {
      if (error instanceof MissingReference) {
        throw new FieldsError([
          { field, problem: ServerFieldProblemCode.NotFound, messageKey: 'DeliveryZoneNotFound' },
        ]);
      }
      throw error;
    }
    return zoneIds;
  }

  /** PRD-01, PRD-05: the product's own fields. The slug stays (LND-04); a price change records old and new. */
  async update(
    shop: CatalogueShop,
    productId: string,
    input: UpdateProductInput,
    actor: CatalogueActor,
    stock?: ProductStockHooks,
  ): Promise<ProductDetail> {
    const who = await this.activity.resolve(shop.id, actor);
    return this.writes.run(shop.id, async (tx) => {
      const current = await this.findLive(tx, shop.id, productId);
      this.refuseComboStock(current, input);
      const change = this.changedFields(current, input);
      await this.refuseProductPriceInOffer(tx, shop.id, current, change);
      // TAX-01 (Slice 4.6a): a new class, or null for untaxed; orders already made keep theirs (TAX-02).
      const taxClassId = await this.taxes.resolveWithin(tx, shop.id, input.taxClassId, false);
      if (taxClassId !== undefined) change.taxClassId = taxClassId;
      // MNU-01 (Slice 4.6b): the groups, replaced whole; never on a combo (agreed 2026-10-30). Orders keep their copy.
      if (input.modifierGroups !== undefined) {
        if (current.kind === ProductKind.Combo && input.modifierGroups.length > 0) {
          throw new FieldsError([
            {
              field: 'modifierGroups',
              problem: FieldProblemCode.NotAllowed,
              messageKey: 'ComboTakesNoModifiers',
            },
          ]);
        }
        await this.products
          .replaceModifierGroups(tx, shop.id, productId, modifierGroupsOf(input.modifierGroups))
          .catch((error: unknown) => refuseUnattachable(error, 'modifierGroups'));
      }
      // CMB-01: a combo's parts, replaced whole; open orders keep what they reserved (agreed 2026-10-30).
      if (input.parts !== undefined) {
        if (current.kind !== ProductKind.Combo) {
          throw new FieldsError([
            {
              field: 'parts',
              problem: FieldProblemCode.NotAllowed,
              messageKey: 'ComboOnlyHasParts',
            },
          ]);
        }
        const parts = await this.combos.check(tx, shop.id, input.parts);
        await this.combos.write(tx, shop.id, productId, parts);
      }

      if (input.categoryIds !== undefined || input.primaryCategoryId !== undefined) {
        const linked = (await this.products.listCategoryLinks(tx, shop.id, [productId])).map(
          (link) => link.categoryId,
        );
        const wanted = input.categoryIds ?? linked;
        const primary =
          input.primaryCategoryId !== undefined
            ? input.primaryCategoryId
            : current.primaryCategoryId !== null && wanted.includes(current.primaryCategoryId)
              ? current.primaryCategoryId
              : (wanted[0] ?? null);
        const filed = primary !== null && !wanted.includes(primary) ? [...wanted, primary] : wanted;
        const categoryIds = await this.checkCategories(tx, shop.id, filed);
        await this.products.replaceCategoryLinks(tx, shop.id, productId, categoryIds);
        change.primaryCategoryId = primary;
      }

      // INV-24: a product sharing its stock is never serial-numbered.
      if (current.sharedStock && change.serialTracked === true) {
        throw new FieldsError([{ field: 'serialTracked', problem: FieldProblemCode.NotAllowed }]);
      }
      this.checkSerialUnits({
        serialTracked: change.serialTracked ?? current.serialTracked,
        stockUnit: change.stockUnit ?? current.stockUnit,
      });
      // INV-02: a product going made to order first writes off what it holds, so the ledger stays true. One sharing
      // its stock stops sharing it with that (INV-24): a made-to-order product holds no stock to share.
      const untracking =
        change.stockTracking === StockTracking.NotTracked &&
        current.stockTracking === StockTracking.Tracked;
      if (untracking) {
        if (!stock) throw new Error('a tracking change goes through the inventory hooks');
        await stock.beforeUntracking(tx, shop.id, productId, who);
        if (current.sharedStock) change.sharedStock = false;
      }
      let updated: ProductRecord | null;
      try {
        updated = await this.products.updateProduct(tx, shop.id, productId, change);
      } catch (error) {
        if (error instanceof StockRefused && error.kind === 'serials_held') {
          throw new FieldsError(
            [
              {
                field: 'serialTracked',
                problem: FieldProblemCode.NotAllowed,
                messageKey: 'SerialsStillHeld',
              },
            ],
            'conflict',
          );
        }
        if (error instanceof StockRefused && error.kind === 'expired_waiting') {
          throw new FieldsError(
            [
              {
                field: 'batchTracked',
                problem: FieldProblemCode.NotAllowed,
                messageKey: 'ExpiredStockAwaitsWriteOff',
              },
            ],
            'conflict',
          );
        }
        if (error instanceof StockRefused && error.kind === 'held') {
          throw new ApiError('conflict', 'UnitsHeldForOrders', {});
        }
        if (error instanceof StockRefused) {
          throw new FieldsError([
            {
              field: 'stockUnit',
              problem: FieldProblemCode.NotAllowed,
              messageKey: 'WholeUnitsOnly',
            },
          ]);
        }
        throw error;
      }
      if (!updated) throw new ApiError('not_found', 'ProductNotFound', {});
      if (change.sharedStock === false) await this.retireStockHolder(tx, shop.id, productId);
      if (
        change.stockTracking !== undefined ||
        change.lowStockThreshold !== undefined ||
        change.active !== undefined ||
        input.parts !== undefined
      ) {
        // CMB-02, CMB-08: a part going off sale, or a combo's parts or threshold changing, moves the combos too.
        await stock?.refreshStockState(tx, shop.id, productId);
      }
      const priceChanged = updated.basePrice !== current.basePrice;
      // SB-21: the regular price moves the struck-through price and the saving the lists show.
      if (priceChanged || updated.regularPrice !== current.regularPrice) {
        await this.refreshPrices(tx, shop.id, productId);
      }

      await this.record(tx, shop.id, who, AuditAction.ProductUpdated, productId, {
        fields: Object.keys(input),
        ...(priceChanged ? { oldPrice: current.basePrice, newPrice: updated.basePrice } : {}),
        // QD-39: the product's rule set, changed or removed, as it was and as it is.
        ...(input.quantityRule !== undefined
          ? { oldRule: quantityRuleFromColumns(current), newRule: quantityRuleFromColumns(updated) }
          : {}),
      });
      await this.products.bumpVersion(tx, shop.id);
      // D9-32: shown or hidden, or moved between categories, changes the lists; any other field, its own pages.
      if (
        input.active !== undefined ||
        input.categoryIds !== undefined ||
        input.primaryCategoryId !== undefined
      ) {
        await this.edge.listing(tx, shop.id, [productId]);
      } else {
        await this.edge.products(tx, shop.id, [productId]);
      }
      return this.detail(tx, shop.id, productId);
    });
  }

  /**
   * ATR-11: replaces the variant-defining attributes and the variants. A combination no longer listed is retired
   * (its stock history keeps its subject); one listed again comes back; an attribute that described the product
   * and now splits it moves over, while the product has no orders (ATR-15).
   */
  async saveVariants(
    shop: CatalogueShop,
    productId: string,
    input: SaveVariantsInput,
    actor: CatalogueActor,
    stock?: ProductStockHooks,
  ): Promise<ProductDetail> {
    const who = await this.activity.resolve(shop.id, actor);
    return this.writes.run(shop.id, async (tx) => {
      const product = await this.findLive(tx, shop.id, productId);
      this.refuseComboVariants(product);
      // INV-24: left out, sharing stays as it is; switching it needs a counted product without serials, holding nothing.
      const shared = input.sharedStock ?? product.sharedStock;
      const switching = shared !== product.sharedStock;
      if (switching) await this.checkSwitch(tx, shop.id, product, shared, stock);
      this.checkPacks(input.variants, shared, product.stockUnit);
      checkVariantRegularPrices(input.variants, product.basePrice);
      const current = await this.products.listProductAttributes(tx, shop.id, productId);
      const splitting = new Set(
        current
          .filter((row) => row.role === AttributeRole.VariantDefining)
          .map((row) => row.attributeId),
      );
      const matrix = await this.resolveMatrix(
        tx,
        shop.id,
        input.variantAttributes,
        input.variants,
        productId,
      );
      const wanted = new Set(matrix.attributes.map((entry) => entry.attribute.id));
      // ATR-15: once ordered, an attribute neither starts nor stops splitting the product.
      const moving = current.some(
        (row) => (row.role === AttributeRole.VariantDefining) !== wanted.has(row.attributeId),
      );
      if (moving && (await this.products.hasOrders(tx, shop.id, productId))) {
        throw new ApiError('conflict', 'VariantSplitFixed', {});
      }

      const existing = await this.products.listVariants(tx, shop.id, productId, true);
      await this.refuseSizePricesInOffer(
        tx,
        shop.id,
        productId,
        matrix.planned,
        existing,
        input.variants,
      );
      const keep = new Set(matrix.planned.map((plan) => plan.key));
      const retiring = existing.filter(
        (row) => row.deletedAt === null && !keep.has(row.combinationKey),
      );
      await this.products
        .retireVariants(
          tx,
          shop.id,
          retiring.map((row) => row.id),
        )
        .catch(refuseHeld);

      // Attributes that no longer split it, and descriptive ones that now do, leave their old rows.
      const leaving = current
        .filter((row) =>
          row.role === AttributeRole.VariantDefining
            ? !wanted.has(row.attributeId)
            : wanted.has(row.attributeId),
        )
        .map((row) => row.attributeId);
      await this.products.deleteProductAttributes(tx, shop.id, productId, leaving);
      const stillSplitting = new Set([...splitting].filter((id) => wanted.has(id)));
      await this.writeMatrixAttributes(tx, shop.id, productId, matrix, stillSplitting);

      await this.writeVariants(
        tx,
        shop.id,
        productId,
        matrix.planned,
        existing,
        input.variants,
        shared,
      );
      await this.fillSkus(tx, shop.id, productId);
      // OF-19: a size added to a design (or product) in a running offer joins it at its cut.
      await this.offerPrices.joinNewSizes(tx, shop.id, productId);
      if (switching) {
        if (shared) await this.ensureStockHolder(tx, shop.id, productId);
        else await this.retireStockHolder(tx, shop.id, productId);
        await this.switchSharing(tx, shop.id, productId, shared);
      }
      await this.refreshPrices(tx, shop.id, productId);
      // CCH-08: a retired variant no longer sells, whatever it still holds (its stock stays, visible to the shop).
      await stock?.refreshStockState(tx, shop.id, productId);
      await this.record(tx, shop.id, who, AuditAction.ProductVariantsSaved, productId, {
        variants: matrix.planned.length,
        retired: retiring.length,
        ...(switching ? { sharedStock: shared } : {}),
      });
      await this.products.bumpVersion(tx, shop.id);
      await this.edge.products(tx, shop.id, [productId]);
      return this.detail(tx, shop.id, productId);
    });
  }

  /** ATL-02, ATR-08: replaces the attributes that describe the product or are asked when ordering. */
  async saveAttributes(
    shop: CatalogueShop,
    productId: string,
    input: SaveProductAttributesInput,
    actor: CatalogueActor,
  ): Promise<ProductDetail> {
    const who = await this.activity.resolve(shop.id, actor);
    return this.writes.run(shop.id, async (tx) => {
      await this.findLive(tx, shop.id, productId);
      const current = await this.products.listProductAttributes(tx, shop.id, productId);
      const splitting = current.filter((row) => row.role === AttributeRole.VariantDefining);
      const described = await this.resolveDescriptions(
        tx,
        shop.id,
        input.attributes,
        new Set(splitting.map((row) => row.attributeId)),
      );
      await this.products.deleteProductAttributes(
        tx,
        shop.id,
        productId,
        current
          .filter((row) => row.role !== AttributeRole.VariantDefining)
          .map((row) => row.attributeId),
      );
      await this.writeDescriptions(tx, shop.id, productId, described, splitting.length);
      await this.record(tx, shop.id, who, AuditAction.ProductUpdated, productId, {
        attributes: described.map((entry) => entry.attribute.id),
      });
      await this.products.bumpVersion(tx, shop.id);
      await this.edge.products(tx, shop.id, [productId]);
      return this.detail(tx, shop.id, productId);
    });
  }

  /**
   * LND-04: a deliberate change of the product's link. The old slug keeps leading here; a slug another product holds,
   * now or as one of its old links, is taken; one of this product's own old links can be taken back.
   */
  async changeSlug(
    shop: CatalogueShop,
    productId: string,
    slug: string,
    actor: CatalogueActor,
  ): Promise<ProductDetail> {
    const who = await this.activity.resolve(shop.id, actor);
    return this.writes.run(shop.id, async (tx) => {
      await this.products.lockCatalogue(tx, shop.id);
      const product = await this.findLive(tx, shop.id, productId);
      if (slug !== product.slug) {
        const holder = await this.products.slugHolder(tx, shop.id, slug);
        if (holder && holder.productId !== productId) this.refuseTakenSlug();
        if (holder && !holder.current) await this.products.deleteRedirect(tx, shop.id, slug);
        await this.products.insertRedirect(tx, shop.id, product.slug, productId);
        try {
          await this.products.updateProduct(tx, shop.id, productId, { slug });
        } catch (error) {
          if (error instanceof UniqueViolation) this.refuseTakenSlug();
          throw error;
        }
        await this.record(tx, shop.id, who, AuditAction.ProductSlugChanged, productId, {
          from: product.slug,
          to: slug,
        });
        await this.products.bumpVersion(tx, shop.id);
        await this.edge.products(tx, shop.id, [productId]);
      }
      return this.detail(tx, shop.id, productId);
    });
  }

  /**
   * PRD-13: archives the product (hidden from lists and the shop, no longer counted against the limit), or with
   * `hard` removes it for good with its variants, attributes and old links.
   */
  async delete(
    shop: CatalogueShop,
    productId: string,
    hard: boolean,
    actor: CatalogueActor,
    stock?: ProductStockHooks,
  ): Promise<void> {
    const who = await this.activity.resolve(shop.id, actor);
    await this.writes.run(shop.id, async (tx) => {
      const product = await this.products.findProduct(tx, shop.id, productId, true);
      if (!product) throw new ApiError('not_found', 'ProductNotFound', {});
      if (hard) {
        await this.refuseInCombos(tx, shop.id, productId);
        await this.products.deleteProduct(tx, shop.id, productId).catch(refuseHeld);
      } else if (product.deletedAt === null) {
        await this.products.updateProduct(tx, shop.id, productId, { deletedAt: new Date() });
        // CMB-08: a combo using it is out of stock now, saying why.
        await stock?.refreshStockState(tx, shop.id, productId);
      }
      await this.record(tx, shop.id, who, AuditAction.ProductDeleted, productId, {
        name: product.name,
        hard,
      });
      await this.products.bumpVersion(tx, shop.id);
      await this.edge.listing(tx, shop.id, [productId]);
    });
  }

  /**
   * PRD-13: an archived product back in the list and on sale as it was, counted against the plan's limit again
   * (PRD-04); one not archived is left as it is.
   */
  async restore(
    shop: CatalogueShop,
    productId: string,
    actor: CatalogueActor,
    stock?: ProductStockHooks,
  ): Promise<ProductDetail> {
    const who = await this.activity.resolve(shop.id, actor);
    return this.writes.run(shop.id, async (tx) => {
      await this.products.lockCatalogue(tx, shop.id);
      const product = await this.products.findProduct(tx, shop.id, productId, true);
      if (!product) throw new ApiError('not_found', 'ProductNotFound', {});
      if (product.deletedAt !== null) {
        // OQ-P11: an archived product never left the count, so bringing it back charges nothing.
        await this.products.updateProduct(tx, shop.id, productId, { deletedAt: null });
        // CMB-02: a combo using it may be made again.
        await stock?.refreshStockState(tx, shop.id, productId);
        await this.record(tx, shop.id, who, AuditAction.ProductRestored, productId, {
          name: product.name,
        });
        await this.products.bumpVersion(tx, shop.id);
        await this.edge.listing(tx, shop.id, [productId]);
      }
      return this.detail(tx, shop.id, productId);
    });
  }

  // --- Building blocks ---

  /**
   * PRD-11: a new product's photos and video, in its own transaction, so it is saved with them or not at all (agreed for
   * Slice 11.7a); an id that is not a ready image, or video, of the shop's is refused by its field. ATR-19 (PD-16): photos
   * with their designs make the designs first; returns each design's id by the request's key.
   */
  private async attachMedia(
    tx: Transaction,
    tenantId: string,
    productId: string,
    input: Pick<CreateProductInput, 'imageIds' | 'videoId' | 'photos' | 'designs'>,
  ): Promise<Map<string, string>> {
    let designIds = new Map<string, string>();
    if (input.photos !== undefined) {
      const saved = await this.designs.save(tx, tenantId, productId, {
        photos: input.photos,
        designs: input.designs ?? [],
      });
      try {
        await this.photos.setProductImages(tx, tenantId, productId, saved.photos);
      } catch (error) {
        refuseDesign(error, 'photos');
        refuseUnattachable(error, 'photos');
      }
      designIds = saved.ids;
    } else if (input.imageIds && input.imageIds.length > 0) {
      try {
        await this.photos.setProductImages(
          tx,
          tenantId,
          productId,
          input.imageIds.map((mediaId) => ({ mediaId, designOptionId: null })),
        );
      } catch (error) {
        refuseUnattachable(error, 'imageIds');
      }
    }
    if (input.videoId) {
      try {
        await this.products.updateProduct(tx, tenantId, productId, { videoId: input.videoId });
      } catch (error) {
        refuseUnattachable(error, 'videoId');
      }
    }
    return designIds;
  }

  /** Slice 4.8c: each product's option names, one list per attribute, as a picker's row says them. */
  optionNames(tenantId: string, productIds: string[]): Promise<Map<string, string[][]>> {
    return this.transactions.run((tx) => this.combos.optionNames(tx, tenantId, productIds));
  }

  /** CMB-01: a combo counts no stock of its own -- no counting, batches or serials. */
  private refuseComboStock(product: ProductRecord, input: UpdateProductInput): void {
    if (product.kind !== ProductKind.Combo) return;
    const fields: InvalidField[] = [];
    if (input.stockTracking === StockTracking.Tracked) {
      fields.push({
        field: 'stockTracking',
        problem: FieldProblemCode.NotAllowed,
        messageKey: 'ComboHoldsNoStock',
      });
    }
    for (const field of ['batchTracked', 'serialTracked'] as const) {
      if (input[field] === true) {
        fields.push({
          field,
          problem: FieldProblemCode.NotAllowed,
          messageKey: 'ComboHoldsNoStock',
        });
      }
    }
    if (fields.length > 0) throw new FieldsError(fields);
  }

  /** CMB-01: a combo has its one variant; the choices are its parts'. */
  /**
   * Quick add (TENANT-DASHBOARD-DESIGN §7.4b, the owner 2026-11-25): a product sharing one stock (INV-24) split into each
   * variant's own, by the seller's counts -- every live variant once, whole units where the unit is counted in pieces.
   * In one transaction: the holder's stock is written off (refused while units are held for orders), sharing turns off
   * with the product empty, then each count arrives on its variant; a total that differs is recorded as it is.
   */
  async splitSharedStock(
    shop: CatalogueShop,
    productId: string,
    input: SplitSharedStockInput,
    actor: CatalogueActor,
    stock: ProductStockHooks,
  ): Promise<ProductDetail> {
    const who = await this.activity.resolve(shop.id, actor);
    return this.writes.run(shop.id, async (tx) => {
      const product = await this.findLive(tx, shop.id, productId);
      this.refuseComboVariants(product);
      if (!product.sharedStock) throw new ApiError('conflict', 'StockNotShared', {});
      if (product.stockTracking !== StockTracking.Tracked) {
        throw new ApiError('conflict', 'MadeToOrderHasNoStock', {});
      }
      if (product.batchTracked) throw new ApiError('conflict', 'SplitBatchedStock', {});
      const variants = (await this.products.listVariants(tx, shop.id, productId, false)).filter(
        (variant) => !variant.isStockHolder,
      );
      const live = new Set(variants.map((variant) => variant.id));
      const given = new Set(input.counts.map((row) => row.variantId));
      const problems: InvalidField[] = [];
      input.counts.forEach((row, index) => {
        if (!live.has(row.variantId)) {
          problems.push({
            field: `counts.${String(index)}.variantId`,
            problem: ServerFieldProblemCode.NotFound,
            messageKey: 'SplitVariantNotFound',
          });
        } else if (
          !MEASURED_STOCK_UNITS.includes(product.stockUnit) &&
          !Number.isInteger(row.quantity)
        ) {
          problems.push({
            field: `counts.${String(index)}.quantity`,
            problem: FieldProblemCode.NotAllowed,
            messageKey: 'WholeUnitsOnly',
          });
        }
      });
      if (problems.length > 0) throw new FieldsError(problems);
      if (variants.some((variant) => !given.has(variant.id))) {
        throw new FieldsError([
          {
            field: 'counts',
            problem: FieldProblemCode.Required,
            messageKey: 'SplitNeedsEveryVariant',
          },
        ]);
      }
      const shared = await stock.emptySharedStock(tx, shop.id, productId, who);
      await this.retireStockHolder(tx, shop.id, productId);
      await this.switchSharing(tx, shop.id, productId, false);
      await stock.recordSplitStock(
        tx,
        shop.id,
        productId,
        input.counts.map((row) => ({
          variantId: row.variantId,
          quantity: row.quantity.toFixed(3),
        })),
        shared,
        who,
      );
      await stock.refreshStockState(tx, shop.id, productId);
      await this.record(tx, shop.id, who, AuditAction.ProductVariantsSaved, productId, {
        variants: variants.length,
        sharedStock: false,
        split: true,
      });
      return this.detail(tx, shop.id, productId);
    });
  }

  /**
   * Small-fixes batch 4 (the owner, 2026-12-02: a stock number given means the stock is counted): an untracked product
   * given stock -- added, counted or received -- starts counting it inside the caller's transaction, as turning the count
   * on in its settings does. Orders it took while untracked stay as they are, so what it can sell may go short, as it
   * may after that switch. It keeps batches where its shop's type does; serial numbers stay off (IMEI is off by
   * default). A combo counts no stock of its own (CMB-01). True when the count was turned on here.
   */
  async startCountingWithin(
    tx: Transaction,
    tenantId: string,
    productId: string,
    who: ResolvedActor,
    stock: Pick<ProductStockHooks, 'refreshStockState'>,
  ): Promise<boolean> {
    const current = await this.findLive(tx, tenantId, productId);
    if (current.stockTracking === StockTracking.Tracked) return false;
    if (current.kind === ProductKind.Combo) {
      throw new ApiError('conflict', 'MadeToOrderHasNoStock', {});
    }
    const { batchTracked } = await this.presets.countingWithin(tx, tenantId);
    const change: ProductChange = {
      stockTracking: StockTracking.Tracked,
      batchTracked,
      serialTracked: false,
      stockState: StockState.Out,
    };
    if (!(await this.products.updateProduct(tx, tenantId, productId, change))) {
      throw new ApiError('not_found', 'ProductNotFound', {});
    }
    await stock.refreshStockState(tx, tenantId, productId);
    await this.record(tx, tenantId, who, AuditAction.ProductUpdated, productId, {
      fields: ['stockTracking'],
      countStarted: true,
    });
    await this.products.bumpVersion(tx, tenantId);
    await this.edge.products(tx, tenantId, [productId]);
    return true;
  }

  private refuseComboVariants(product: ProductRecord): void {
    if (product.kind === ProductKind.Combo) {
      throw new ApiError('validation_error', 'ComboHasOneVariant', {});
    }
  }

  /** CMB-08, PRD-13: a product whose variants are a combo's parts is not deleted for good; the combos are named. */
  private async refuseInCombos(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<void> {
    const variants = await this.products.listVariants(tx, tenantId, productId, true);
    const combos = await this.combos.usedBy(
      tx,
      tenantId,
      variants.map((variant) => variant.id),
    );
    if (combos.length > 0) {
      throw new ApiError(
        'conflict',
        'ProductInCombos',
        { combos: combos.map((combo) => ({ id: combo.id, name: combo.name })) },
        undefined,
        { combos: combos.map((combo) => combo.name).join(', ') },
      );
    }
  }

  /**
   * OF-17: a product in a running offer whole keeps its own price and regular price until the offer ends or it is
   * taken out (the sizes carry the offer's prices; this one would be put back over them at the end).
   */
  private async refuseProductPriceInOffer(
    tx: Transaction,
    tenantId: string,
    current: ProductRecord,
    change: ProductChange,
  ): Promise<void> {
    const moves = (['basePrice', 'regularPrice'] as const).filter(
      (field) =>
        change[field] !== undefined &&
        (change[field] === null ? null : Number(change[field])) !==
          (current[field] === null ? null : Number(current[field])),
    );
    if (moves.length === 0) return;
    const holder = (await this.offers.holders(tx, tenantId, [current.id], null)).find(
      (row) => row.offerState === OfferState.Running && row.designOptionId === null,
    );
    if (!holder) return;
    throw new FieldsError(
      moves.map((field) => ({
        field,
        problem: FieldProblemCode.NotAllowed,
        messageKey: 'ProductPriceInOffer' as const,
        params: { offer: holder.offerName },
      })),
      'conflict',
    );
  }

  /** OF-17: no size a running offer has priced changes its price or regular price while it runs. */
  private async refuseSizePricesInOffer(
    tx: Transaction,
    tenantId: string,
    productId: string,
    planned: readonly PlannedVariant<VariantSpec>[],
    existing: readonly VariantRecord[],
    requested: VariantSpec[] | undefined,
  ): Promise<void> {
    const held = await this.offers.pricesOfProducts(tx, tenantId, [productId]);
    if (held.length === 0) return;
    const offerOf = new Map(held.map((row) => [row.variantId, row.offerId]));
    const live = new Map(
      existing.filter((row) => row.deletedAt === null).map((row) => [row.combinationKey, row]),
    );
    const same = (sent: number | null | undefined, stored: string | null): boolean =>
      sent === undefined ||
      (sent === null ? stored === null : stored !== null && sent === Number(stored));
    for (const plan of planned) {
      const row = live.get(plan.key);
      const offerId = row ? offerOf.get(row.id) : undefined;
      if (!row || offerId === undefined || !plan.spec) continue;
      const fields = (
        [
          ['price', same(plan.spec.price, row.price)],
          ['regularPrice', same(plan.spec.regularPrice, row.regularPrice)],
        ] as const
      )
        .filter(([, kept]) => !kept)
        .map(([field]) => field);
      if (fields.length === 0) continue;
      const offer = await this.offers.find(tx, tenantId, offerId);
      const at = requested ? requested.indexOf(plan.spec) : -1;
      throw new FieldsError(
        fields.map((field) => ({
          field: at >= 0 ? `variants.${String(at)}.${field}` : 'variants',
          problem: FieldProblemCode.NotAllowed,
          messageKey: 'ProductPriceInOffer' as const,
          params: { offer: offer?.name ?? '' },
        })),
        'conflict',
      );
    }
  }

  private async findLive(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<ProductRecord> {
    const product = await this.products.findProduct(tx, tenantId, productId, false);
    if (!product) throw new ApiError('not_found', 'ProductNotFound', {});
    return product;
  }

  /** PRD-04, ATR-12, DWN-07, PLN-19, TRL-03: one more product only while the shop is under its limit. */
  private async checkCategories(
    tx: Transaction,
    tenantId: string,
    ids: string[],
  ): Promise<string[]> {
    const unique = [...new Set(ids)];
    const found = new Set(
      (await this.categories.findCategories(tx, tenantId, unique)).map((row) => row.id),
    );
    const problems: InvalidField[] = ids
      .map((id, index) => ({ id, index }))
      .filter((entry) => !found.has(entry.id))
      .map((entry) => ({
        field: `categoryIds.${String(entry.index)}`,
        problem: ServerFieldProblemCode.NotFound,
        messageKey: 'CategoryNotFound',
      }));
    if (problems.length > 0) throw new FieldsError(problems);
    return unique;
  }

  /**
   * INV-02, UOM-03: opening stock is for a tracked product only, and in whole numbers unless its unit is measured
   * (kg, g, liter, ml). The database refuses both too; this names the field. For a product sharing its stock (INV-24),
   * a variant's opening stock is a whole number of its packs, and the loose stock follows the unit.
   */
  private checkOpeningStock(
    input: CreateProductInput,
    fields: Pick<
      ProductChange,
      | 'stockTracking'
      | 'stockUnit'
      | 'sharedStock'
      | 'batchTracked'
      | 'serialTracked'
      | 'serialFormat'
    >,
  ): void {
    const measured =
      fields.stockUnit !== undefined && MEASURED_STOCK_UNITS.includes(fields.stockUnit);
    const shared = fields.sharedStock === true;
    const problems = (input.variants ?? []).flatMap((spec, index): InvalidField[] => {
      const quantity = spec.openingStock ?? 0;
      if (quantity === 0) return [];
      const field = `variants.${String(index)}.openingStock`;
      if (fields.stockTracking === StockTracking.NotTracked) {
        return [
          { field, problem: FieldProblemCode.NotAllowed, messageKey: 'MadeToOrderHasNoStock' },
        ];
      }
      if (!Number.isInteger(quantity) && (shared || !measured)) {
        return [
          {
            field,
            problem: FieldProblemCode.NotAllowed,
            messageKey: shared ? 'WholePacksOnly' : 'WholeUnitsOnly',
          },
        ];
      }
      return [];
    });
    const loose = input.sharedOpeningStock ?? 0;
    if (shared && !measured && !Number.isInteger(loose)) {
      problems.push({
        field: 'sharedOpeningStock',
        problem: FieldProblemCode.NotAllowed,
        messageKey: 'WholeUnitsOnly',
      });
    }
    // INV-12: an opening batch is for a batch-tracked product, and never expired already.
    const today = dhakaDate(new Date());
    const batches: [string, { expiresOn?: string } | undefined][] = [
      ...(input.variants ?? []).map((spec, index): [string, { expiresOn?: string } | undefined] => [
        `variants.${String(index)}.openingBatch`,
        spec.openingBatch,
      ]),
      ['sharedOpeningBatch', input.sharedOpeningBatch],
    ];
    // INV-14, INV-23: opening serials are a serial-numbered product's, at most one per unit, each once in the product.
    const seen = new Set<string>();
    (input.variants ?? []).forEach((spec, index) => {
      if (!spec.openingSerials) return;
      const field = `variants.${String(index)}.openingSerials`;
      if (fields.serialTracked !== true) {
        problems.push({
          field,
          problem: FieldProblemCode.NotAllowed,
          messageKey: 'SerialsNotTracked',
        });
        return;
      }
      const read = readSerials(spec.openingSerials, fields.serialFormat ?? SerialFormat.Any, field);
      problems.push(...read.problems);
      read.serials.forEach((serial) => {
        if (seen.has(serial)) {
          const at = spec.openingSerials?.findIndex(
            (raw) => normalizeSerial(raw, fields.serialFormat ?? SerialFormat.Any) === serial,
          );
          problems.push({
            field: `${field}.${String(at ?? 0)}`,
            problem: FieldProblemCode.NotAllowed,
            messageKey: 'SerialRepeated',
          });
        }
        seen.add(serial);
      });
      if (read.serials.length > (spec.openingStock ?? 0)) {
        problems.push({
          field,
          problem: FieldProblemCode.TooMany,
          max: spec.openingStock ?? 0,
          messageKey: 'TooManySerials',
        });
      }
    });
    for (const [field, batch] of batches) {
      if (!batch) continue;
      if (fields.batchTracked !== true) {
        problems.push({
          field,
          problem: FieldProblemCode.NotAllowed,
          messageKey: 'BatchesNotTracked',
        });
      } else if (batch.expiresOn !== undefined && batch.expiresOn < today) {
        problems.push({
          field: `${field}.expiresOn`,
          problem: FieldProblemCode.NotAllowed,
          messageKey: 'ExpiryInThePast',
        });
      }
    }
    if (problems.length > 0) throw new FieldsError(problems);
  }

  /**
   * INV-24, UOM-03: a product sharing its stock lists its variants, each with its pack amount, a whole number unless
   * the product is counted in a measured unit; one that does not share has none. The database refuses a fraction too;
   * this names the field.
   */
  private checkPacks(
    variants: VariantSpec[] | undefined,
    shared: boolean,
    stockUnit: ProductChange['stockUnit'],
  ): void {
    if (shared && (!variants || variants.length === 0)) {
      throw new FieldsError([{ field: 'variants', problem: FieldProblemCode.Required }]);
    }
    const measured = stockUnit !== undefined && MEASURED_STOCK_UNITS.includes(stockUnit);
    const problems = (variants ?? []).flatMap((spec, index): InvalidField[] => {
      const field = `variants.${String(index)}.packAmount`;
      if (!shared) {
        return spec.packAmount !== undefined
          ? [{ field, problem: FieldProblemCode.NotAllowed }]
          : [];
      }
      if (spec.packAmount === undefined) return [{ field, problem: FieldProblemCode.Required }];
      if (!measured && !Number.isInteger(spec.packAmount)) {
        return [{ field, problem: FieldProblemCode.NotAllowed, messageKey: 'WholeUnitsOnly' }];
      }
      return [];
    });
    if (problems.length > 0) throw new FieldsError(problems);
  }

  /**
   * INV-24: shared stock is turned on only for a counted product without serial numbers, and on or off only while the
   * product holds nothing, since its stock is never converted between the two.
   */
  private async checkSwitch(
    tx: Transaction,
    tenantId: string,
    product: ProductRecord,
    shared: boolean,
    stock: ProductStockHooks | undefined,
  ): Promise<void> {
    if (shared && product.stockTracking !== StockTracking.Tracked) {
      throw new FieldsError([
        {
          field: 'sharedStock',
          problem: FieldProblemCode.NotAllowed,
          messageKey: 'MadeToOrderHasNoStock',
        },
      ]);
    }
    if (shared && product.serialTracked) {
      throw new FieldsError([{ field: 'sharedStock', problem: FieldProblemCode.NotAllowed }]);
    }
    if (!stock) throw new Error('a shared stock switch goes through the inventory hooks');
    if (await stock.holdsStock(tx, tenantId, product.id)) {
      throw new ApiError('conflict', 'SharedStockNeedsEmpty', {});
    }
  }

  /** INV-24: the flag itself; the database refuses it too if stock arrived since the check. */
  private async switchSharing(
    tx: Transaction,
    tenantId: string,
    productId: string,
    shared: boolean,
  ): Promise<void> {
    try {
      await this.products.updateProduct(tx, tenantId, productId, { sharedStock: shared });
    } catch (error) {
      if (error instanceof StockRefused && error.kind === 'not_empty') {
        throw new ApiError('conflict', 'SharedStockNeedsEmpty', {});
      }
      throw error;
    }
  }

  /** INV-24: the product's stock holder, made, or brought back when the product shared its stock before. */
  private async ensureStockHolder(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<string> {
    const holder = await this.products.findStockHolder(tx, tenantId, productId);
    if (holder) {
      if (holder.deletedAt !== null) {
        await this.products.updateVariant(tx, tenantId, holder.id, { deletedAt: null });
      }
      return holder.id;
    }
    const made = await this.products.insertVariant(tx, {
      tenantId,
      productId,
      combinationKey: STOCK_HOLDER_KEY,
      isStockHolder: true,
    });
    return made.id;
  }

  /**
   * INV-24: a product that stops sharing its stock retires its holder, keeping it and its history for when the product
   * shares again, and keeps no pack amounts.
   */
  private async retireStockHolder(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<void> {
    const holder = await this.products.findStockHolder(tx, tenantId, productId);
    if (holder && holder.deletedAt === null) {
      await this.products.retireVariants(tx, tenantId, [holder.id]).catch(refuseHeld);
    }
    await this.products.clearPackAmounts(tx, tenantId, productId);
  }

  /** INV-14: a serial is one per unit, so serial numbers need a product counted in whole units. */
  private checkSerialUnits(fields: Pick<ProductChange, 'serialTracked' | 'stockUnit'>): void {
    if (
      fields.serialTracked === true &&
      fields.stockUnit !== undefined &&
      MEASURED_STOCK_UNITS.includes(fields.stockUnit)
    ) {
      throw new FieldsError([
        {
          field: 'serialTracked',
          problem: FieldProblemCode.NotAllowed,
          messageKey: 'SerialsNeedWholeUnits',
        },
      ]);
    }
  }

  /** INV-14, INV-23: no opening serial may be one a unit the shop holds already has. */
  private async refuseTakenSerials(
    tx: Transaction,
    tenantId: string,
    input: CreateProductInput,
    fields: Pick<ProductChange, 'serialFormat'>,
    stock: ProductStockHooks | undefined,
  ): Promise<void> {
    const format = fields.serialFormat ?? SerialFormat.Any;
    const entered = (input.variants ?? []).flatMap((spec, index) =>
      (spec.openingSerials ?? []).map((raw, at) => ({
        field: `variants.${String(index)}.openingSerials.${String(at)}`,
        serial: normalizeSerial(raw, format),
      })),
    );
    if (entered.length === 0) return;
    if (!stock) throw new Error('opening serials are checked through the inventory hooks');
    const taken = new Set(
      await stock.takenSerials(
        tx,
        tenantId,
        entered.map((entry) => entry.serial),
      ),
    );
    const problems: InvalidField[] = entered
      .filter((entry) => taken.has(entry.serial))
      .map((entry) => ({
        field: entry.field,
        problem: ServerFieldProblemCode.Taken,
        messageKey: 'SerialTaken',
      }));
    if (problems.length > 0) throw new FieldsError(problems, 'conflict');
  }

  /**
   * INV-03, INV-10, INV-12, INV-14: the opening stock each new variant was given, by the variant it became, with its
   * batch, the serials of its units, as stored, and what each unit cost.
   */
  private async openingLines(
    tx: Transaction,
    tenantId: string,
    productId: string,
    planned: PlannedVariant<VariantSpec>[],
    format: SerialFormat,
  ): Promise<Parameters<ProductStockHooks['recordOpeningStock']>[3]> {
    const stocked = planned.filter((plan) => (plan.spec?.openingStock ?? 0) > 0);
    if (stocked.length === 0) return [];
    const ids = new Map(
      (await this.products.listVariants(tx, tenantId, productId, false)).map((row) => [
        row.combinationKey,
        row.id,
      ]),
    );
    return stocked.flatMap((plan) => {
      const variantId = ids.get(plan.key);
      const batch = plan.spec?.openingBatch;
      const serials = plan.spec?.openingSerials?.map((raw) => normalizeSerial(raw, format));
      const cost = plan.spec?.openingUnitCost;
      return variantId
        ? [
            {
              variantId,
              quantity: String(plan.spec?.openingStock ?? 0),
              ...(batch ? { batch } : {}),
              ...(serials ? { serials } : {}),
              ...(cost !== undefined ? { unitCost: String(cost) } : {}),
            },
          ]
        : [];
    });
  }

  /** PST-02: a new product's settings, with the shop type's defaults for whatever the request leaves out. */
  private newProductFields(
    input: CreateProductInput,
    defaults: ProductDefaults,
  ): ProductChange & Pick<ProductRecord, 'name' | 'basePrice'> {
    // CMB-01: a combo counts no stock of its own; its parts are counted. Small-fixes batch 4 (the owner, 2026-12-02):
    // a product stays untracked unless the seller gives a count, so a request naming no tracking but carrying an
    // opening stock is counted. A shared stock (INV-24) is a pool to count, as batches and serials are.
    const givesCount =
      input.sharedStock === true ||
      input.sharedOpeningStock !== undefined ||
      (input.variants ?? []).some((spec) => spec.openingStock !== undefined);
    const stockTracking =
      input.kind === ProductKind.Combo
        ? StockTracking.NotTracked
        : (input.stockTracking ??
          (input.batchTracked || input.serialTracked || givesCount
            ? StockTracking.Tracked
            : defaults.stockTracking));
    const untracked = stockTracking === StockTracking.NotTracked;
    const serialTracked = untracked
      ? false
      : (input.serialTracked ?? (input.batchTracked ? false : defaults.serialTracked));
    const batchTracked = untracked
      ? false
      : (input.batchTracked ?? (serialTracked ? false : defaults.batchTracked));
    const weightKg = money(input.weightKg) ?? null;
    return {
      name: input.name,
      description: input.description ?? null,
      basePrice: String(input.basePrice),
      regularPrice: money(input.regularPrice) ?? null,
      // CMB-03: combos are ordered whole, so a combo is counted in pieces.
      stockUnit:
        input.kind === ProductKind.Combo
          ? StockUnit.Piece
          : (input.stockUnit ?? defaults.stockUnit),
      stockTracking,
      batchTracked,
      serialTracked,
      serialFormat: input.serialFormat ?? defaults.serialFormat,
      sharedStock: input.sharedStock ?? false,
      lowStockThreshold:
        input.lowStockThreshold !== undefined
          ? String(input.lowStockThreshold)
          : defaults.lowStockThreshold,
      deliveryCharge: money(input.deliveryCharge) ?? null,
      weightKg,
      // PRD-16: a product given a weight is charged by it unless the request says otherwise.
      deliveryMode:
        input.deliveryMode ?? (weightKg !== null ? DeliveryMode.Adjustable : DeliveryMode.Default),
      paymentPolicy: input.paymentPolicy ?? null,
      advanceAmount: money(input.advanceAmount) ?? null,
      // QD-1: its one rule, or none.
      ...ruleColumns(
        input.quantityRule === undefined || input.quantityRule === null
          ? null
          : quantityRuleOf(input.quantityRule),
      ),
      active: input.active ?? true,
      itemCondition: input.condition ?? ItemCondition.New,
      // Slice 2's stock ledger keeps this exact; until then a counted product holds nothing yet. A combo's comes from
      // its parts (CMB-02), set once they are written.
      stockState: untracked && input.kind !== ProductKind.Combo ? StockState.In : StockState.Out,
    };
  }

  /** The fields a PATCH changes, checked against the product they land on (INV-02/12/14, PRD-08). */
  private changedFields(current: ProductRecord, input: UpdateProductInput): ProductChange {
    const change: ProductChange = {};
    if (input.name !== undefined) change.name = input.name;
    if (input.description !== undefined) change.description = input.description;
    if (input.basePrice !== undefined) change.basePrice = String(input.basePrice);
    if (input.regularPrice !== undefined) {
      change.regularPrice = money(input.regularPrice) ?? null;
      // SB-21: a regular price set now is at least the price it will stand beside, the stored one when the edit
      // leaves the price (the schema checks the two sent together). A price raised past a stored regular price is
      // simply no longer on sale.
      refuseRegularBelow(
        change.regularPrice,
        change.basePrice ?? current.basePrice,
        'regularPrice',
      );
    }
    if (input.stockUnit !== undefined) change.stockUnit = input.stockUnit;
    if (input.serialFormat !== undefined) change.serialFormat = input.serialFormat;
    if (input.lowStockThreshold !== undefined)
      change.lowStockThreshold = String(input.lowStockThreshold);
    if (input.deliveryCharge !== undefined)
      change.deliveryCharge = money(input.deliveryCharge) ?? null;
    if (input.weightKg !== undefined) change.weightKg = money(input.weightKg) ?? null;
    if (input.deliveryMode !== undefined) change.deliveryMode = input.deliveryMode;
    if (input.active !== undefined) change.active = input.active;
    if (input.condition !== undefined) change.itemCondition = input.condition;
    if (input.quantityRule !== undefined) {
      // QD-25: checked against the price it will stand beside, the stored one when the edit leaves the price.
      const rule = input.quantityRule === null ? null : quantityRuleOf(input.quantityRule);
      refuseRuleAbovePrice(rule, change.basePrice ?? current.basePrice);
      Object.assign(change, ruleColumns(rule));
    }

    if (
      input.stockTracking !== undefined ||
      input.batchTracked !== undefined ||
      input.serialTracked !== undefined
    ) {
      const stockTracking =
        input.stockTracking ??
        (input.batchTracked || input.serialTracked ? StockTracking.Tracked : current.stockTracking);
      const untracked = stockTracking === StockTracking.NotTracked;
      const serialTracked = untracked
        ? false
        : (input.serialTracked ?? (input.batchTracked ? false : current.serialTracked));
      const batchTracked = untracked
        ? false
        : (input.batchTracked ?? (serialTracked ? false : current.batchTracked));
      Object.assign(change, { stockTracking, batchTracked, serialTracked });
      if (stockTracking !== current.stockTracking) {
        change.stockState = untracked ? StockState.In : StockState.Out;
      }
    }

    if (input.paymentPolicy !== undefined || input.advanceAmount !== undefined) {
      // PRD-08: null follows the shop's default policy.
      const settled = settlePaymentPolicy(
        { policy: current.paymentPolicy, advance: current.advanceAmount },
        { policy: input.paymentPolicy, advance: input.advanceAmount },
        'advanceAmount',
      );
      change.paymentPolicy = settled.policy;
      change.advanceAmount = settled.advance;
    }
    return change;
  }

  /** ATR-04, ATR-06, ATR-14, ATL-02, ATL-04: checks every id, then plans the combinations to store. */
  private async resolveMatrix(
    tx: Transaction,
    tenantId: string,
    input: MatrixInput,
    variants: VariantSpec[] | undefined,
    productId: string | null,
  ): Promise<ResolvedMatrix> {
    const problems: InvalidField[] = [];
    const attributes = new Map(
      (
        await this.attributes.findAttributes(
          tx,
          tenantId,
          input.map((entry) => entry.attributeId),
        )
      ).map((row) => [row.id, row]),
    );
    const listed = input.map((entry) => ({ ...entry, optionIds: [...new Set(entry.optionIds)] }));
    const options = new Map(
      (
        await this.attributes.findOptions(
          tx,
          tenantId,
          listed.flatMap((entry) => entry.optionIds),
        )
      ).map((row) => [row.id, row]),
    );

    const resolved: ResolvedMatrix['attributes'] = [];
    listed.forEach((entry, index) => {
      const attribute = attributes.get(entry.attributeId);
      if (!attribute) {
        problems.push({
          field: `variantAttributes.${String(index)}.attributeId`,
          problem: ServerFieldProblemCode.NotFound,
          messageKey: 'AttributeNotFound',
        });
        return;
      }
      if (!VARIANT_DATA_TYPES.includes(attribute.dataType)) {
        problems.push({
          field: `variantAttributes.${String(index)}.attributeId`,
          problem: FieldProblemCode.NotAllowed,
          messageKey: 'AttributeCannotSplitVariants',
        });
        return;
      }
      entry.optionIds.forEach((optionId, position) => {
        const option = options.get(optionId);
        if (option?.attributeId !== attribute.id) {
          problems.push({
            field: `variantAttributes.${String(index)}.optionIds.${String(position)}`,
            problem: ServerFieldProblemCode.NotFound,
            messageKey: 'OptionNotOfAttribute',
          });
        } else if (
          attribute.photoDesigns &&
          (productId === null || option.productId !== productId || option.retiredAt !== null)
        ) {
          // ATR-19 (PD-13): a variant's design is one of its own product's live designs.
          problems.push({
            field: `variantAttributes.${String(index)}.optionIds.${String(position)}`,
            problem: ServerFieldProblemCode.NotFound,
            messageKey: 'DesignNotOfProduct',
          });
        }
      });
      resolved.push({ attribute, optionIds: entry.optionIds });
    });
    if (problems.length > 0) throw new FieldsError(problems);

    const optionAttribute = new Map(
      [...options.values()].map((option) => [option.id, option.attributeId]),
    );
    const plan = planVariants(
      resolved.map((entry) => ({ attributeId: entry.attribute.id, optionIds: entry.optionIds })),
      optionAttribute,
      variants,
      MAX_VARIANTS_PER_PRODUCT,
    );
    if (plan.problems.length > 0) this.refuseMatrix(plan.problems);
    return { attributes: resolved, planned: plan.planned };
  }

  private refuseMatrix(problems: MatrixProblem[]): never {
    const repeated = problems.some((problem) => problem.kind === 'combination_repeated');
    throw new FieldsError(
      problems.map((problem): InvalidField => {
        switch (problem.kind) {
          case 'option_not_listed':
            return {
              field: problem.field,
              problem: ServerFieldProblemCode.NotFound,
              messageKey: 'OptionNotOfAttribute',
            };
          case 'attribute_twice':
            return {
              field: problem.field,
              problem: FieldProblemCode.NotAllowed,
              messageKey: 'OneOptionPerAttribute',
            };
          case 'combination_repeated':
            return {
              field: problem.field,
              problem: ServerFieldProblemCode.AlreadyUsed,
              messageKey: 'VariantCombinationRepeated',
            };
          case 'too_many':
            return {
              field: problem.field,
              problem: FieldProblemCode.TooMany,
              max: problem.max,
              messageKey: 'TooManyVariants',
              params: { max: problem.max },
            };
        }
      }),
      // ATR-06: a repeated combination is a conflict, not a malformed request.
      repeated ? 'conflict' : 'validation_error',
    );
  }

  /** ATL-02, ATR-08: each describing attribute fits its role and its type; values name the attribute's own options. */
  private async resolveDescriptions(
    tx: Transaction,
    tenantId: string,
    input: DescriptionInput[],
    splitting: ReadonlySet<string>,
  ): Promise<ResolvedDescription[]> {
    const attributes = new Map(
      (
        await this.attributes.findAttributes(
          tx,
          tenantId,
          input.map((entry) => entry.attributeId),
        )
      ).map((row) => [row.id, row]),
    );
    const options = new Map(
      (
        await this.attributes.findOptions(
          tx,
          tenantId,
          input.flatMap((entry) => entry.optionIds ?? []),
        )
      ).map((row): [string, OptionRecord] => [row.id, row]),
    );
    const problems: InvalidField[] = [];
    const resolved: ResolvedDescription[] = [];
    input.forEach((entry, index) => {
      const at = `attributes.${String(index)}`;
      const attribute = attributes.get(entry.attributeId);
      if (!attribute) {
        problems.push({
          field: `${at}.attributeId`,
          problem: ServerFieldProblemCode.NotFound,
          messageKey: 'AttributeNotFound',
        });
        return;
      }
      if (attribute.photoDesigns) {
        problems.push({
          field: `${at}.attributeId`,
          problem: FieldProblemCode.NotAllowed,
          messageKey: 'DesignsAddedByPhotos',
        });
        return;
      }
      if (splitting.has(attribute.id)) {
        problems.push({
          field: `${at}.attributeId`,
          problem: FieldProblemCode.NotAllowed,
          messageKey: 'AttributeAlreadyMakesVariants',
        });
        return;
      }
      const optionIds = [...new Set(entry.optionIds ?? [])];
      const given = [
        optionIds.length > 0,
        entry.textValue !== undefined,
        entry.numberValue !== undefined,
        entry.boolValue !== undefined,
      ].filter(Boolean).length;
      if (entry.role === AttributeRole.CapturedAtOrder) {
        if (!CAPTURED_DATA_TYPES.includes(attribute.dataType)) {
          problems.push({
            field: `${at}.role`,
            problem: FieldProblemCode.NotAllowed,
            messageKey: 'CapturedAttributeWrongType',
          });
        } else if (given > 0) {
          problems.push({
            field: at,
            problem: FieldProblemCode.NotAllowed,
            messageKey: 'AttributeValueWrongKind',
          });
        }
      } else if (!this.fitsType(attribute.dataType, entry, optionIds)) {
        problems.push({
          field: at,
          problem: FieldProblemCode.NotAllowed,
          messageKey: 'AttributeValueWrongKind',
        });
      }
      optionIds.forEach((optionId, position) => {
        if (options.get(optionId)?.attributeId !== attribute.id) {
          problems.push({
            field: `${at}.optionIds.${String(position)}`,
            problem: ServerFieldProblemCode.NotFound,
            messageKey: 'OptionNotOfAttribute',
          });
        }
      });
      resolved.push({
        attribute,
        role: entry.role,
        optionIds,
        textValue: entry.textValue ?? null,
        numberValue: entry.numberValue !== undefined ? String(entry.numberValue) : null,
        boolValue: entry.boolValue ?? null,
      });
    });
    if (problems.length > 0) throw new FieldsError(problems);
    return resolved;
  }

  /** An informational value matches its attribute's type; leaving it empty is always allowed (ATR-03). */
  private fitsType(type: AttributeDataType, entry: DescriptionInput, optionIds: string[]): boolean {
    const text = entry.textValue !== undefined;
    const number = entry.numberValue !== undefined;
    const bool = entry.boolValue !== undefined;
    switch (type) {
      case AttributeDataType.EnumSingle:
        return optionIds.length <= 1 && !text && !number && !bool;
      case AttributeDataType.EnumMulti:
        return !text && !number && !bool;
      case AttributeDataType.NumberWithUnit:
        return optionIds.length === 0 && !text && !bool;
      case AttributeDataType.Text:
        return optionIds.length === 0 && !number && !bool;
      case AttributeDataType.Boolean:
        return optionIds.length === 0 && !text && !number;
    }
  }

  /** The variant-defining attribute rows: new ones inserted, every one placed in the requested order. */
  private async writeMatrixAttributes(
    tx: Transaction,
    tenantId: string,
    productId: string,
    matrix: ResolvedMatrix,
    existing: ReadonlySet<string>,
  ): Promise<void> {
    await this.products.insertProductAttributes(
      tx,
      matrix.attributes
        .map((entry, sortOrder) => ({ entry, sortOrder }))
        .filter(({ entry }) => !existing.has(entry.attribute.id))
        .map(({ entry, sortOrder }) => ({
          tenantId,
          productId,
          attributeId: entry.attribute.id,
          role: AttributeRole.VariantDefining,
          sortOrder,
        })),
    );
    for (const [sortOrder, entry] of matrix.attributes.entries()) {
      if (existing.has(entry.attribute.id)) {
        await this.products.setAttributeOrder(
          tx,
          tenantId,
          productId,
          entry.attribute.id,
          sortOrder,
        );
      }
    }
  }

  private async writeDescriptions(
    tx: Transaction,
    tenantId: string,
    productId: string,
    described: ResolvedDescription[],
    offset: number,
  ): Promise<void> {
    await this.products.insertProductAttributes(
      tx,
      described.map((entry, index) => ({
        tenantId,
        productId,
        attributeId: entry.attribute.id,
        role: entry.role,
        sortOrder: offset + index,
      })),
    );
    await this.products.insertAttributeValues(
      tx,
      described.flatMap((entry): Omit<ProductAttributeValueRecord, 'id'>[] => {
        const base = { tenantId, productId, attributeId: entry.attribute.id };
        const empty = { optionId: null, textValue: null, numberValue: null, boolValue: null };
        if (entry.optionIds.length > 0) {
          return entry.optionIds.map((optionId) => ({ ...base, ...empty, optionId }));
        }
        if (entry.textValue !== null) return [{ ...base, ...empty, textValue: entry.textValue }];
        if (entry.numberValue !== null)
          return [{ ...base, ...empty, numberValue: entry.numberValue }];
        if (entry.boolValue !== null) return [{ ...base, ...empty, boolValue: entry.boolValue }];
        return [];
      }),
    );
  }

  /**
   * Writes the planned variants: a live one with the same combination keeps its row (and its overrides unless the
   * request changes them), a retired one comes back, anything else is new. On a product sharing its stock, each takes
   * the pack amount listed for it (INV-24).
   */
  private async writeVariants(
    tx: Transaction,
    tenantId: string,
    productId: string,
    planned: PlannedVariant<VariantSpec>[],
    existing: VariantRecord[],
    requested: VariantSpec[] | undefined,
    shared: boolean,
  ): Promise<void> {
    const byKey = new Map(existing.map((row) => [row.combinationKey, row]));
    const values: Parameters<ProductStore['insertVariantValues']>[1] = [];
    for (const plan of planned) {
      const change = variantChangeOf(plan.spec);
      if (shared && plan.spec?.packAmount !== undefined) {
        change.packAmount = String(plan.spec.packAmount);
      }
      const at = plan.spec && requested ? requested.indexOf(plan.spec) : -1;
      try {
        const found = byKey.get(plan.key);
        if (found && found.deletedAt === null) {
          if (Object.keys(change).length > 0)
            await this.products.updateVariant(tx, tenantId, found.id, change);
          continue;
        }
        const row = found
          ? await this.products.updateVariant(tx, tenantId, found.id, {
              ...change,
              ...(await this.lapsedSkuOf(tx, tenantId, found, change)),
              deletedAt: null,
            })
          : await this.products.insertVariant(tx, {
              tenantId,
              productId,
              combinationKey: plan.key,
              ...change,
            });
        if (!row) throw new ApiError('not_found', 'ProductNotFound', {});
        for (const pair of plan.pairs)
          values.push({ tenantId, productId, variantId: row.id, ...pair });
      } catch (error) {
        if (error instanceof StockRefused && error.kind === 'whole_units') {
          throw new FieldsError([
            {
              field: at >= 0 ? `variants.${String(at)}.packAmount` : 'variants',
              problem: FieldProblemCode.NotAllowed,
              messageKey: 'WholeUnitsOnly',
            },
          ]);
        }
        if (error instanceof UniqueViolation && error.target === 'sku') {
          throw new FieldsError(
            [
              {
                field: at >= 0 ? `variants.${String(at)}.sku` : 'variants',
                problem: ServerFieldProblemCode.Taken,
                messageKey: 'SkuTaken',
              },
            ],
            'conflict',
          );
        }
        throw error;
      }
    }
    await this.products.insertVariantValues(tx, values);
  }

  /**
   * PD-10, ATR-05 (amended 2026-11-14, the owner): a product's live variants without a SKU get one, whatever the product
   * -- its initials, its design's number when it has designs, then its other values, e.g. IB-D2-54 or PJ-S-WH (the one
   * rule, autoSkuOf), unique among the shop's live variants (-2, -3... when taken). A SKU the seller typed is never
   * touched, nor is the hidden holder of a shared stock given one.
   */
  private async fillSkus(tx: Transaction, tenantId: string, productId: string): Promise<void> {
    const variants = (await this.products.listVariants(tx, tenantId, productId, false)).filter(
      (row) => row.sku === null && !row.isStockHolder,
    );
    if (variants.length === 0) return;
    await this.products.holdSkus(tx, tenantId);
    const product = await this.findLive(tx, tenantId, productId);
    const designs = (await this.designs.of(tx, tenantId, [productId])).get(productId) ?? [];
    const numbers = new Map(designs.map((design) => [design.id, design.number]));
    const order = new Map(
      (await this.products.listProductAttributes(tx, tenantId, productId)).map((row) => [
        row.attributeId,
        row.sortOrder,
      ]),
    );
    const pairsOf = (key: string) =>
      key === ''
        ? []
        : key.split('&').map((pair) => {
            const [attributeId = '', optionId = ''] = pair.split('=');
            return { attributeId, optionId };
          });
    const optionIds = [
      ...new Set(
        variants.flatMap((row) => pairsOf(row.combinationKey).map((pair) => pair.optionId)),
      ),
    ];
    const values = new Map(
      (await this.attributes.findOptions(tx, tenantId, optionIds)).map((option) => [
        option.id,
        option.value,
      ]),
    );
    let waiting = variants.map((row) => {
      const pairs = pairsOf(row.combinationKey);
      const design = pairs.find((pair) => numbers.has(pair.optionId));
      const others = pairs
        .filter((pair) => pair !== design)
        .sort((a, b) => (order.get(a.attributeId) ?? 0) - (order.get(b.attributeId) ?? 0))
        .map((pair) => values.get(pair.optionId) ?? '');
      const designNumber = design ? numbers.get(design.optionId) : undefined;
      return {
        row,
        sku: autoSkuOf(product.slug, [
          ...(designNumber !== undefined ? [autoSkuDesignPart(designNumber)] : []),
          ...others,
        ]),
      };
    });
    // The SKU itself and -2 to -9 first, as nearly every shop needs no more; -10 to -99 only for what is still without.
    const taken = new Set<string>();
    for (const [from, to] of [
      [1, AUTO_SKU_FIRST_CHOICES],
      [AUTO_SKU_FIRST_CHOICES + 1, AUTO_SKU_LAST_SUFFIX],
    ] as const) {
      if (waiting.length === 0) break;
      const choices = waiting.flatMap(({ sku }) => autoSkuChoices(sku, from, to));
      for (const sku of await this.products.takenSkus(tx, tenantId, choices)) taken.add(sku);
      const without: typeof waiting = [];
      for (const each of waiting) {
        const free = autoSkuChoices(each.sku, from, to).find((choice) => !taken.has(choice));
        if (free === undefined) {
          without.push(each);
          continue;
        }
        taken.add(free);
        await this.products.updateVariant(tx, tenantId, each.row.id, { sku: free });
      }
      waiting = without;
    }
  }

  /**
   * PD-10: a variant coming back from retired keeps its SKU, unless a live variant took that SKU while it was away and
   * this save types none: then it comes back without one, and is given a free one (fillSkus), never refused for a SKU
   * nobody typed.
   */
  private async lapsedSkuOf(
    tx: Transaction,
    tenantId: string,
    retired: VariantRecord,
    change: VariantChange,
  ): Promise<{ sku: null } | Record<string, never>> {
    if (retired.sku === null || change.sku !== undefined) return {};
    const taken = await this.products.takenSkus(tx, tenantId, [retired.sku]);
    return taken.length > 0 ? { sku: null } : {};
  }

  private refuseTakenSlug(): never {
    throw new FieldsError(
      [{ field: 'slug', problem: ServerFieldProblemCode.Taken, messageKey: 'ProductSlugTaken' }],
      'conflict',
    );
  }

  private record(
    tx: Transaction,
    tenantId: string,
    who: ResolvedActor,
    action: AuditAction,
    productId: string,
    summary: Record<string, unknown>,
  ): Promise<void> {
    return this.activity.record(
      tx,
      tenantId,
      who,
      action,
      { type: 'product', id: productId },
      summary,
    );
  }

  /**
   * The Stock page and a stock check's lines (Slice 11.9): each product's variant-defining attributes, named as its
   * edit screen names them, with the options the given variants use -- a retired variant still holding stock among
   * them -- in one read for several products, inside the caller's transaction.
   */
  async variantAttributesWithin(
    tx: Transaction,
    tenantId: string,
    variantIdsByProduct: ReadonlyMap<string, readonly string[]>,
  ): Promise<Map<string, VariantAttributeView[]>> {
    const productIds = [...variantIdsByProduct.keys()];
    if (productIds.length === 0) return new Map();
    const productAttributes = await this.products.listProductAttributesOf(tx, tenantId, productIds);
    const variantValues = await this.products.listVariantValues(tx, tenantId, [
      ...new Set([...variantIdsByProduct.values()].flat()),
    ]);
    const attributes = new Map(
      (
        await this.attributes.findAttributes(tx, tenantId, [
          ...new Set(productAttributes.map((row) => row.attributeId)),
        ])
      ).map((row) => [row.id, row]),
    );
    const options = new Map(
      (
        await this.attributes.findOptions(tx, tenantId, [
          ...new Set(variantValues.map((row) => row.optionId)),
        ])
      ).map((row): [string, OptionRecord] => [row.id, row]),
    );
    const swatches = await this.images.viewsOf(
      tx,
      tenantId,
      [...options.values()].map((option) => option.swatchImageId),
    );
    return new Map(
      productIds.map((productId) => {
        const own = new Set(variantIdsByProduct.get(productId));
        return [
          productId,
          variantAttributesOf(
            productAttributes.filter((row) => row.productId === productId),
            attributes,
            variantValues.filter((row) => own.has(row.variantId)),
            options,
            swatches,
          ),
        ];
      }),
    );
  }

  /** DLV-07: where a product can go, as a shopper and an order see it. */
  deliveryZonesOf(tenantId: string, product: ProductDetail): Promise<string[]> {
    return this.transactions.run((tx) => this.zonesWithin(tx, tenantId, product));
  }

  /**
   * DLV-07: a product's own list; a combo goes only where every one of its parts may too. A part's choices can each be
   * another product's, and the part can go wherever one of them can.
   */
  private async zonesWithin(
    tx: Transaction,
    tenantId: string,
    product: ProductDetail,
  ): Promise<string[]> {
    if (product.kind !== ProductKind.Combo) return product.deliveryZoneIds;
    const parts: string[][] = [];
    for (const part of product.parts) {
      const reach: string[][] = [];
      const ids = new Set(
        part.variants.filter((each) => each.available).map((each) => each.productId),
      );
      for (const id of ids) reach.push(await this.products.listDeliveryZoneIds(tx, tenantId, id));
      parts.push(reach.some((zones) => zones.length === 0) ? [] : [...new Set(reach.flat())]);
    }
    return comboZones(product.deliveryZoneIds, parts);
  }

  /**
   * ORD-46, D4-9: what an order needs of these products' live variants, inside the order's own transaction, read from
   * the same detail the product editor shows, so an order and the editor never disagree on a price or a charge.
   */
  async orderableWithin(
    tx: Transaction,
    tenantId: string,
    productIds: readonly string[],
  ): Promise<OrderableVariant[]> {
    const found: OrderableVariant[] = [];
    for (const productId of new Set(productIds)) {
      const detail = await this.detail(tx, tenantId, productId);
      const described = detail.attributes.filter((row) => row.role === AttributeRole.Informational);
      // STO-09: the product's cover -- its first photo, else its video's poster.
      const photo = productCoverOf(detail.images, detail.video);
      // ATR-20 (PD-7): a design's variant shows its design's cover, the design's first photo, whichever the shopper
      // tapped; every other variant, the product's cover.
      const photoById = new Map(detail.images.map((image) => [image.id, image]));
      const coverOf = new Map(
        detail.designs.map((design) => [
          design.id,
          design.photoIds[0] === undefined ? undefined : photoById.get(design.photoIds[0]),
        ]),
      );
      const zones = await this.zonesWithin(tx, tenantId, detail);
      for (const variant of detail.variants) {
        const effective = effectiveVariant(detail, variant);
        const designId = variant.optionIds.find((id) => coverOf.has(id));
        const cover = (designId === undefined ? undefined : coverOf.get(designId)) ?? photo;
        found.push({
          productId,
          productName: detail.name,
          variantId: variant.id,
          sku: variant.sku,
          active: detail.active && !detail.archived && variant.active,
          archived: detail.archived,
          stockState: variant.stockState,
          stockUnit: detail.stockUnit,
          stockTracking: detail.stockTracking,
          kind: detail.kind,
          taxClass: detail.taxClass
            ? { name: detail.taxClass.name, rate: detail.taxClass.rate }
            : null,
          modifierGroups: detail.modifierGroups,
          packAmount: detail.sharedStock ? variant.packAmount : null,
          price: effective.price,
          weightKg: effective.weightKg,
          deliveryCharge: effective.deliveryCharge,
          deliveryMode: effective.deliveryMode,
          paymentPolicy: detail.effectivePaymentPolicy,
          advanceAmount: detail.effectiveAdvanceAmount,
          quantityRule: detail.quantityRule,
          attributes: [
            ...detail.variantAttributes.flatMap((attribute) => {
              const option = attribute.options.find((row) => variant.optionIds.includes(row.id));
              return option
                ? [
                    {
                      name: attribute.name,
                      value: option.value,
                      dataType: attribute.dataType,
                      unitKind: attribute.unitKind,
                      variantDefining: true,
                      ...(coverOf.has(option.id) ? { design: true as const } : {}),
                    },
                  ]
                : [];
            }),
            ...described.flatMap((row) => {
              const value =
                row.optionValues.length > 0
                  ? row.optionValues.join(', ')
                  : (row.textValue ??
                    row.numberValue ??
                    (row.boolValue === null ? null : String(row.boolValue)));
              return value === null
                ? []
                : [
                    {
                      name: row.name,
                      value,
                      dataType: row.dataType,
                      unitKind: row.unitKind,
                      variantDefining: false,
                    },
                  ];
            }),
          ],
          captured: detail.attributes
            .filter((row) => row.role === AttributeRole.CapturedAtOrder)
            .map((row) => ({
              attributeId: row.attributeId,
              name: row.name,
              dataType: row.dataType,
            })),
          deliveryZoneIds: zones,
          thumbnail: cover ? { mediaId: cover.id, url: cover.urls.thumbnail } : null,
        });
      }
    }
    return found;
  }

  /** Everything the product edit screen shows (ATR-11, ATR-17), in one read. */
  private async detail(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<ProductDetail> {
    const product = await this.products.findProduct(tx, tenantId, productId, true);
    if (!product) throw new ApiError('not_found', 'ProductNotFound', {});
    const [links, oldSlugs, productAttributes, values, variants] = [
      await this.products.listCategoryLinks(tx, tenantId, [productId]),
      await this.products.listRedirects(tx, tenantId, productId),
      await this.products.listProductAttributes(tx, tenantId, productId),
      await this.products.listAttributeValues(tx, tenantId, productId),
      await this.products.listVariants(tx, tenantId, productId, false),
    ];
    const variantValues = await this.products.listVariantValues(
      tx,
      tenantId,
      variants.map((row) => row.id),
    );
    const attributes = new Map(
      (
        await this.attributes.findAttributes(
          tx,
          tenantId,
          productAttributes.map((row) => row.attributeId),
        )
      ).map((row) => [row.id, row]),
    );
    const optionIds = [
      ...new Set([
        ...values.flatMap((row) => (row.optionId ? [row.optionId] : [])),
        ...variantValues.map((row) => row.optionId),
      ]),
    ];
    const options = new Map(
      (await this.attributes.findOptions(tx, tenantId, optionIds)).map(
        (row): [string, OptionRecord] => [row.id, row],
      ),
    );
    // ATR-18: the swatch images of the options its variants use.
    const swatches = await this.images.viewsOf(
      tx,
      tenantId,
      [...options.values()].map((option) => option.swatchImageId),
    );
    const splitting = productAttributes.filter((row) => row.role === AttributeRole.VariantDefining);
    const variantAttributes = variantAttributesOf(
      splitting,
      attributes,
      variantValues,
      options,
      swatches,
    );

    const described: ProductAttributeView[] = productAttributes
      .filter((row) => row.role !== AttributeRole.VariantDefining)
      .flatMap((row) => {
        const attribute = attributes.get(row.attributeId);
        if (!attribute || row.role === AttributeRole.VariantDefining) return [];
        const own = values.filter((value) => value.attributeId === row.attributeId);
        const chosen = own.flatMap((value) => (value.optionId ? [value.optionId] : []));
        return [
          {
            attributeId: attribute.id,
            name: attribute.name,
            dataType: attribute.dataType,
            unitKind: attribute.unitKind,
            role: row.role,
            optionIds: chosen,
            optionValues: chosen.flatMap((id) => {
              const option = options.get(id);
              return option ? [option.value] : [];
            }),
            textValue: own.find((value) => value.textValue !== null)?.textValue ?? null,
            numberValue: own.find((value) => value.numberValue !== null)?.numberValue ?? null,
            boolValue: own.find((value) => value.boolValue !== null)?.boolValue ?? null,
          },
        ];
      });

    const attributeOrder = new Map(splitting.map((row, index) => [row.attributeId, index]));
    const variantViews: VariantView[] = variants.map((variant) => {
      const effective = effectiveVariant(product, variant);
      return {
        id: variant.id,
        optionIds: variantValues
          .filter((value) => value.variantId === variant.id)
          .sort(
            (a, b) =>
              (attributeOrder.get(a.attributeId) ?? 0) - (attributeOrder.get(b.attributeId) ?? 0),
          )
          .map((value) => value.optionId),
        sku: variant.sku,
        barcode: variant.barcode,
        price: variant.price,
        effectivePrice: effective.price,
        regularPrice: variant.regularPrice,
        effectiveRegularPrice: variant.regularPrice ?? product.regularPrice,
        weightKg: variant.weightKg,
        deliveryCharge: variant.deliveryCharge,
        deliveryMode: variant.deliveryMode,
        effectiveDeliveryMode: effective.deliveryMode,
        packAmount: variant.packAmount,
        active: variant.active,
        stockState: variant.stockState,
      };
    });

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      oldSlugs,
      description: product.description,
      basePrice: product.basePrice,
      regularPrice: product.regularPrice,
      stockUnit: product.stockUnit,
      stockTracking: product.stockTracking,
      batchTracked: product.batchTracked,
      serialTracked: product.serialTracked,
      serialFormat: product.serialFormat,
      sharedStock: product.sharedStock,
      lowStockThreshold: product.lowStockThreshold,
      deliveryCharge: product.deliveryCharge,
      weightKg: product.weightKg,
      deliveryMode: product.deliveryMode,
      effectiveDeliveryMode: effectiveMode(product.weightKg, product.deliveryMode),
      paymentPolicy: product.paymentPolicy,
      advanceAmount: product.advanceAmount,
      ...(await this.effectivePolicy(tx, tenantId, product)),
      quantityRule: quantityRuleFromColumns(product),
      active: product.active,
      archived: product.deletedAt !== null,
      condition: product.itemCondition,
      categoryIds: links.map((link) => link.categoryId),
      primaryCategoryId: product.primaryCategoryId,
      minPrice: product.minPrice,
      maxPrice: product.maxPrice,
      minRegularPrice: product.minRegularPrice,
      bestDiscount: product.bestDiscount,
      stockState: product.stockState,
      variantAttributes,
      attributes: described,
      variants: variantViews,
      sizeChart: await this.sizeChartOf(tx, tenantId, product),
      ...(await this.images.ofProduct(tx, tenantId, productId, product.videoId)),
      designs: (await this.designs.of(tx, tenantId, [productId])).get(productId) ?? [],
      nextDesignNumber: await this.designs.nextNumber(tx, tenantId, productId),
      hasOrders: await this.products.hasOrders(tx, tenantId, productId),
      deliveryZoneIds: await this.products.listDeliveryZoneIds(tx, tenantId, productId),
      kind: product.kind,
      parts:
        product.kind === ProductKind.Combo
          ? await this.combos.viewsOf(tx, tenantId, productId)
          : [],
      taxClass: await this.taxes.ofWithin(tx, tenantId, product.taxClassId),
      modifierGroups: await this.modifierGroupsOf(tx, tenantId, productId),
      offers: await this.offersOf(tx, tenantId, productId),
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    };
  }

  /** MNU-01, PF-08: the product's modifier groups in order, each option with its picture's links. */
  private async modifierGroupsOf(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<ModifierGroupView[]> {
    const groups = await this.products.listModifierGroups(tx, tenantId, [productId]);
    const pictures = await this.images.viewsOf(
      tx,
      tenantId,
      groups.flatMap((group) => group.options.map((option) => option.imageId)),
    );
    return groups.map((group) => modifierGroupView(group, pictures));
  }

  /** OF-17: the offers not ended that hold the product, and the sizes each running one has priced. */
  private async offersOf(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<ProductOfferView[]> {
    const holders = await this.offers.holders(tx, tenantId, [productId], null);
    if (holders.length === 0) return [];
    const priced = await this.offers.pricesOfProducts(tx, tenantId, [productId]);
    return [...new Set(holders.map((row) => row.offerId))].map((offerId) => {
      const rows = holders.filter((row) => row.offerId === offerId);
      const first = rows[0];
      return {
        offerId,
        name: first?.offerName ?? '',
        state: first?.offerState ?? OfferState.Waiting,
        designIds: rows.some((row) => row.designOptionId === null)
          ? null
          : rows.flatMap((row) => (row.designOptionId === null ? [] : [row.designOptionId])),
        lockedVariantIds: priced
          .filter((row) => row.offerId === offerId)
          .map((row) => row.variantId),
      };
    });
  }

  /** PRD-08: the product's own policy and advance when it has a policy, else the shop's default pair. */
  private async effectivePolicy(
    tx: Transaction,
    tenantId: string,
    product: ProductRecord,
  ): Promise<Pick<ProductDetail, 'effectivePaymentPolicy' | 'effectiveAdvanceAmount'>> {
    if (product.paymentPolicy !== null) {
      return {
        effectivePaymentPolicy: product.paymentPolicy,
        effectiveAdvanceAmount: product.advanceAmount,
      };
    }
    const shop = await this.shopPolicy.within(tx, tenantId);
    return {
      effectivePaymentPolicy: shop.defaultPaymentPolicy,
      effectiveAdvanceAmount: shop.defaultAdvanceAmount,
    };
  }

  /** PRD-17: the product's own chart, else the one on its primary category or the nearest category above it. */
  private async sizeChartOf(
    tx: Transaction,
    tenantId: string,
    product: ProductRecord,
  ): Promise<SizeChartView | null> {
    const shown = async (
      chart: SizeChartRecord,
      categoryId: string | null,
    ): Promise<SizeChartView> => {
      const images = await this.images.viewsOf(tx, tenantId, [chart.imageId]);
      return {
        source: categoryId === null ? 'product' : 'category',
        categoryId,
        rows: chart.tableRows,
        image: chart.imageId === null ? null : (images.get(chart.imageId) ?? null),
      };
    };
    const own = await this.charts.findChart(tx, tenantId, { productId: product.id });
    if (own) return shown(own, null);
    if (product.primaryCategoryId === null) return null;
    const charts = new Map(
      (await this.charts.listCategoryCharts(tx, tenantId)).map((chart) => [
        chart.categoryId,
        chart,
      ]),
    );
    if (charts.size === 0) return null;
    for (const category of await this.categories.lineage(tx, tenantId, product.primaryCategoryId)) {
      const chart = charts.get(category.id);
      if (chart) return shown(chart, category.id);
    }
    return null;
  }
}

/** OQ-P8: the photos and video a new product is saved with, whose storage past the plan its save pays for. */
function mediaOf(input: CreateProductInput): string[] {
  const photos = input.photos?.map((photo) => photo.mediaId) ?? input.imageIds ?? [];
  return input.videoId ? [...photos, input.videoId] : photos;
}

/** OQ-P9: the photos a product's photos are saved as. */
function imagesOf(input: ProductImagesInput): string[] {
  return input.photos?.map((photo) => photo.mediaId) ?? input.mediaIds ?? [];
}
