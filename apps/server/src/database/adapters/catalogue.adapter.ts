import { Inject, Injectable } from '@nestjs/common';
import {
  AttributeRepository,
  CatalogueDataRepository,
  DesignRepository,
  CategoryRepository,
  MediaRepository,
  OptionSetRepository,
  PlatformLibraryRepository,
  PresetRepository,
  ProductRepository,
  ShopSettingsRepository,
  SizeChartRepository,
  StorefrontDesignRepository,
  TransactionRunner,
  VariantRepository,
  type PlatformOptionSetPatch,
  type PresetPatch,
  type DesignRow,
  type ProductImageRow,
  type ProductPhotoPlacement,
  type MediaSize,
  type ProductListFilter,
  type ProductExportRow,
  type ProductStateCounts,
  type ProductVariantExportRow,
  type SizeChartContent,
  type SizeChartOwner,
  type Transaction,
  ModifierRepository,
  type ModifierGroupRow,
  type NewModifierGroup,
} from '@lytronix/db';
import type { MediaKind, StockState } from '@lytronix/validators';
import { DesignNotOfProduct } from '../../common/errors/design-refused';
import { MediaNotAttachable } from '../../common/errors/media-refused';
import { MissingReference } from '../../common/errors/missing-reference';
import { StockRefused } from '../../common/errors/stock-refused';
import { UniqueViolation } from '../../common/errors/unique-violation';
import type {
  AttributeStore,
  CatalogueDataStore,
  CatalogueImageStore,
  DesignStore,
  CatalogueTransactions,
  CategoryStore,
  OptionPatch,
  OptionSetStore,
  PlatformLibraryStore,
  PresetStore,
  ProductChange,
  ProductStore,
  ShopOptionPatch,
  ShopPolicyStore,
  SizeChartStore,
  VariantChange,
} from '../../modules/catalogue/ports/catalogue-stores';
import type {
  AttributeRecord,
  CategoryRecord,
  OptionRecord,
  OptionSetRecord,
  PresetRecord,
  ProductAttributeRecord,
  ProductAttributeValueRecord,
  ProductRecord,
  ShopPaymentPolicy,
  SizeChartRecord,
  VariantRecord,
  VariantValueRecord,
} from '../../modules/catalogue/types/catalogue';
import { DatabaseService } from '../database.service';
import { MEDIA_READY_IMAGE, MEDIA_READY_VIDEO } from './media.adapter';

// The unique indexes a catalogue write can run into, by what they protect.
const ATTRIBUTE_NAME_INDEX = 'attributes_tenant_name_idx';
const OPTION_VALUE_INDEX = 'attribute_options_tenant_value_idx';
const CATEGORY_SLUG_KEY = 'categories_tenant_slug_key';
const PRODUCT_SLUG_KEY = 'products_tenant_slug_key';
const REDIRECT_KEY = 'product_slug_redirects_pkey';
const VARIANT_SKU_INDEX = 'product_variants_tenant_sku_idx';
const VARIANT_COMBINATION_KEY = 'product_variants_product_combination_key';
const PLATFORM_ATTRIBUTE_NAME_INDEX = 'attributes_platform_name_idx';
const PLATFORM_OPTION_VALUE_INDEX = 'attribute_options_platform_value_idx';
const OPTION_SET_NAME_INDEX = 'option_sets_tenant_name_idx';
const PLATFORM_OPTION_SET_NAME_INDEX = 'option_sets_platform_name_idx';
const PRODUCT_ZONE_KEY = 'product_delivery_zones_zone_fk';
// UOM-03: the trigger that keeps a product holding a fraction of stock in a measured unit.
const WHOLE_UNITS_CHECK = 'stock_whole_units';
// INV-24: a product switching to or from shared stock while it holds some (migration 0057).
const SHARED_SWITCH_CHECK = 'shared_stock_switch_needs_empty';
// INV-13: batch tracking turned off while an expired batch still holds stock (migration 0058).
const BATCHES_OFF_CHECK = 'batches_off_after_write_off';
// INV-14: serial tracking turned off while a unit holds a serial (migration 0059).
const SERIALS_OFF_CHECK = 'serials_off_needs_none';
// INV-15: a variant retired or deleted, or a product turned made to order, while units are held for orders (0062).
const HELD_FOR_ORDERS_CHECK = 'stock_held_for_orders';
// ATR-19 (0129): a design's name is unique within its product; a photo or variant shows its own product's design.
const DESIGN_NAME_INDEX = 'attribute_options_product_value_idx';
const DESIGN_PHOTO_CHECK = 'catalogue_design_photo';
const DESIGN_VARIANT_CHECK = 'catalogue_design_variant';

/** One transaction per unit of catalogue work. Each repository call sets the shop's tenant context itself. */
@Injectable()
export class DrizzleCatalogueTransactions implements CatalogueTransactions {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
  ) {}

  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.transactions.run(this.database.handle.db, work);
  }

  limitLockWait(tx: Transaction, milliseconds: number): Promise<void> {
    return this.transactions.limitLockWait(tx, milliseconds);
  }
}

@Injectable()
export class DrizzleAttributeStore implements AttributeStore {
  constructor(
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(AttributeRepository) private readonly attributes: AttributeRepository,
  ) {}

  listAttributes(
    tx: Transaction,
    tenantId: string,
    includeRetired: boolean,
  ): Promise<AttributeRecord[]> {
    return this.attributes.listAttributes(tx, tenantId, includeRetired);
  }

  findAttributes(tx: Transaction, tenantId: string, ids: string[]): Promise<AttributeRecord[]> {
    return this.attributes.findAttributes(tx, tenantId, ids);
  }

  findAttributeByName(
    tx: Transaction,
    tenantId: string,
    name: string,
  ): Promise<AttributeRecord | null> {
    return this.attributes.findAttributeByName(tx, tenantId, name);
  }

  async insertAttribute(
    tx: Transaction,
    values: Pick<AttributeRecord, 'name' | 'dataType' | 'unitKind'> & { tenantId: string },
  ): Promise<AttributeRecord> {
    try {
      return await this.attributes.insertAttribute(tx, values);
    } catch (error) {
      if (this.transactions.isUniqueViolation(error, ATTRIBUTE_NAME_INDEX))
        throw new UniqueViolation('name');
      throw error;
    }
  }

  async updateAttribute(
    tx: Transaction,
    tenantId: string,
    id: string,
    patch: { name?: string; retiredAt?: Date | null },
  ): Promise<AttributeRecord | null> {
    try {
      return await this.attributes.updateAttribute(tx, tenantId, id, patch);
    } catch (error) {
      if (this.transactions.isUniqueViolation(error, ATTRIBUTE_NAME_INDEX))
        throw new UniqueViolation('name');
      throw error;
    }
  }

  listOptions(
    tx: Transaction,
    tenantId: string,
    attributeIds: string[],
    includeRetired: boolean,
  ): Promise<OptionRecord[]> {
    return this.attributes.listOptions(tx, tenantId, attributeIds, includeRetired);
  }

  findOptions(tx: Transaction, tenantId: string, ids: string[]): Promise<OptionRecord[]> {
    return this.attributes.findOptions(tx, tenantId, ids);
  }

  findOptionByValue(
    tx: Transaction,
    tenantId: string,
    attributeId: string,
    value: string,
  ): Promise<OptionRecord | null> {
    return this.attributes.findOptionByValue(tx, tenantId, attributeId, value);
  }

  nextOptionPosition(tx: Transaction, tenantId: string, attributeId: string): Promise<number> {
    return this.attributes.nextOptionPosition(tx, tenantId, attributeId);
  }

  async insertOption(
    tx: Transaction,
    values: {
      tenantId: string;
      attributeId: string;
      value: string;
      swatchColor?: string | null;
      swatchImageId?: string | null;
      sortOrder: number;
    },
  ): Promise<OptionRecord> {
    try {
      return await this.attributes.insertOption(tx, values);
    } catch (error) {
      if (this.transactions.isUniqueViolation(error, OPTION_VALUE_INDEX))
        throw new UniqueViolation('value');
      if (this.transactions.isCheckViolation(error, MEDIA_READY_IMAGE))
        throw new MediaNotAttachable();
      throw error;
    }
  }

  async updateOption(
    tx: Transaction,
    tenantId: string,
    attributeId: string,
    id: string,
    patch: ShopOptionPatch,
  ): Promise<OptionRecord | null> {
    try {
      return await this.attributes.updateOption(tx, tenantId, attributeId, id, patch);
    } catch (error) {
      if (this.transactions.isUniqueViolation(error, OPTION_VALUE_INDEX))
        throw new UniqueViolation('value');
      if (this.transactions.isCheckViolation(error, MEDIA_READY_IMAGE))
        throw new MediaNotAttachable();
      throw error;
    }
  }

  listCategorySuggestions(
    tx: Transaction,
    tenantId: string,
    categoryIds: string[],
  ): Promise<{ categoryId: string; attributeId: string }[]> {
    return this.attributes.listCategorySuggestions(tx, tenantId, categoryIds);
  }

  replaceCategorySuggestions(
    tx: Transaction,
    tenantId: string,
    categoryId: string,
    attributeIds: string[],
  ): Promise<void> {
    return this.attributes.replaceCategorySuggestions(tx, tenantId, categoryId, attributeIds);
  }
}

@Injectable()
export class DrizzleCategoryStore implements CategoryStore {
  constructor(
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(CategoryRepository) private readonly categories: CategoryRepository,
  ) {}

  listCategories(tx: Transaction, tenantId: string): Promise<CategoryRecord[]> {
    return this.categories.listCategories(tx, tenantId);
  }

  lockCategories(tx: Transaction, tenantId: string): Promise<void> {
    return this.categories.lockCategories(tx, tenantId);
  }

  findCategories(tx: Transaction, tenantId: string, ids: string[]): Promise<CategoryRecord[]> {
    return this.categories.findCategories(tx, tenantId, ids);
  }

  slugsLike(tx: Transaction, tenantId: string, base: string): Promise<string[]> {
    return this.categories.slugsLike(tx, tenantId, base);
  }

  async insertCategory(
    tx: Transaction,
    values: Pick<
      CategoryRecord,
      'parentId' | 'name' | 'slug' | 'depth' | 'sortOrder' | 'visible' | 'behavesLike' | 'imageId'
    > & {
      tenantId: string;
    },
  ): Promise<CategoryRecord> {
    try {
      return await this.categories.insertCategory(tx, values);
    } catch (error) {
      if (this.transactions.isUniqueViolation(error, CATEGORY_SLUG_KEY))
        throw new UniqueViolation('slug');
      if (this.transactions.isCheckViolation(error, MEDIA_READY_IMAGE))
        throw new MediaNotAttachable();
      throw error;
    }
  }

  async updateCategory(
    tx: Transaction,
    tenantId: string,
    id: string,
    patch: Partial<
      Pick<
        CategoryRecord,
        'name' | 'parentId' | 'depth' | 'sortOrder' | 'visible' | 'behavesLike' | 'imageId'
      >
    >,
  ): Promise<CategoryRecord | null> {
    try {
      return await this.categories.updateCategory(tx, tenantId, id, patch);
    } catch (error) {
      if (this.transactions.isCheckViolation(error, MEDIA_READY_IMAGE))
        throw new MediaNotAttachable();
      throw error;
    }
  }

  lineage(tx: Transaction, tenantId: string, id: string): Promise<CategoryRecord[]> {
    return this.categories.lineage(tx, tenantId, id);
  }

  subtree(tx: Transaction, tenantId: string, id: string): Promise<{ id: string; level: number }[]> {
    return this.categories.subtree(tx, tenantId, id);
  }

  setSubtreeDepths(
    tx: Transaction,
    tenantId: string,
    subtree: { id: string; level: number }[],
    rootDepth: number,
  ): Promise<void> {
    return this.categories.setSubtreeDepths(tx, tenantId, subtree, rootDepth);
  }

  countChildren(tx: Transaction, tenantId: string, id: string): Promise<number> {
    return this.categories.countChildren(tx, tenantId, id);
  }

  countLiveProducts(tx: Transaction, tenantId: string, id: string): Promise<number> {
    return this.categories.countLiveProducts(tx, tenantId, id);
  }

  countLiveProductsByCategory(tx: Transaction, tenantId: string): Promise<Map<string, number>> {
    return this.categories.countLiveProductsByCategory(tx, tenantId);
  }

  unfileProducts(tx: Transaction, tenantId: string, id: string): Promise<string[]> {
    return this.categories.unfileProducts(tx, tenantId, id);
  }

  deleteCategory(tx: Transaction, tenantId: string, id: string): Promise<void> {
    return this.categories.deleteCategory(tx, tenantId, id);
  }
}

@Injectable()
export class DrizzleProductStore implements ProductStore {
  constructor(
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(ProductRepository) private readonly products: ProductRepository,
    @Inject(VariantRepository) private readonly variants: VariantRepository,
    @Inject(ModifierRepository) private readonly modifiers: ModifierRepository,
  ) {}

  lockCatalogue(tx: Transaction, tenantId: string): Promise<void> {
    return this.products.lockCatalogue(tx, tenantId);
  }

  /** PF-08: an option's picture the database refuses (not a ready image of the shop's) is MediaNotAttachable. */
  async replaceModifierGroups(
    tx: Transaction,
    tenantId: string,
    productId: string,
    groups: readonly NewModifierGroup[],
  ): Promise<void> {
    try {
      await this.modifiers.replaceGroups(tx, tenantId, productId, groups);
    } catch (error) {
      if (this.transactions.isCheckViolation(error, MEDIA_READY_IMAGE))
        throw new MediaNotAttachable();
      throw error;
    }
  }

  listModifierGroups(
    tx: Transaction,
    tenantId: string,
    productIds: readonly string[],
  ): Promise<ModifierGroupRow[]> {
    return this.modifiers.listForProducts(tx, tenantId, productIds);
  }

  hasOrders(tx: Transaction, tenantId: string, productId: string): Promise<boolean> {
    return this.products.hasOrders(tx, tenantId, productId);
  }

  listForExport(
    tx: Transaction,
    tenantId: string,
    afterId: string | null,
    limit: number,
  ): Promise<ProductExportRow[]> {
    return this.products.listForExport(tx, tenantId, afterId, limit);
  }

  listVariantsForExport(
    tx: Transaction,
    tenantId: string,
    productIds: string[],
  ): Promise<ProductVariantExportRow[]> {
    return this.products.listVariantsForExport(tx, tenantId, productIds);
  }

  listDeliveryZoneIds(tx: Transaction, tenantId: string, productId: string): Promise<string[]> {
    return this.products.listDeliveryZoneIds(tx, tenantId, productId);
  }

  async replaceDeliveryZones(
    tx: Transaction,
    tenantId: string,
    productId: string,
    zoneIds: string[],
  ): Promise<void> {
    try {
      await this.products.replaceDeliveryZones(tx, tenantId, productId, zoneIds);
    } catch (error) {
      if (this.transactions.isForeignKeyViolation(error, PRODUCT_ZONE_KEY)) {
        throw new MissingReference('zone');
      }
      throw error;
    }
  }

  bumpVersion(tx: Transaction, tenantId: string): Promise<number> {
    return this.products.bumpVersion(tx, tenantId);
  }

  setVariantStockStates(
    tx: Transaction,
    tenantId: string,
    states: readonly { variantId: string; state: StockState }[],
  ): Promise<void> {
    return this.variants.setStockStates(tx, tenantId, states);
  }

  countHeldProducts(tx: Transaction, tenantId: string): Promise<number> {
    return this.products.countHeldProducts(tx, tenantId);
  }

  storageDue(
    tx: Transaction,
    tenantId: string,
    mediaIds: readonly string[],
  ): Promise<{ ids: string[]; bytes: number }> {
    return this.products.storageDue(tx, tenantId, mediaIds);
  }

  markStoragePaid(tx: Transaction, tenantId: string, mediaIds: readonly string[]): Promise<void> {
    return this.products.markStoragePaid(tx, tenantId, mediaIds);
  }

  countByState(tx: Transaction, tenantId: string): Promise<ProductStateCounts> {
    return this.products.countByState(tx, tenantId);
  }

  slugsLike(tx: Transaction, tenantId: string, base: string): Promise<string[]> {
    return this.products.slugsLike(tx, tenantId, base);
  }

  slugHolder(
    tx: Transaction,
    tenantId: string,
    slug: string,
  ): Promise<{ productId: string; current: boolean } | null> {
    return this.products.slugHolder(tx, tenantId, slug);
  }

  async insertProduct(
    tx: Transaction,
    values: ProductChange &
      Pick<ProductRecord, 'name' | 'slug' | 'basePrice'> & { tenantId: string },
  ): Promise<ProductRecord> {
    try {
      return await this.products.insertProduct(tx, values);
    } catch (error) {
      if (this.transactions.isUniqueViolation(error, PRODUCT_SLUG_KEY))
        throw new UniqueViolation('slug');
      throw error;
    }
  }

  findProduct(
    tx: Transaction,
    tenantId: string,
    id: string,
    includeArchived: boolean,
  ): Promise<ProductRecord | null> {
    return this.products.findProduct(tx, tenantId, id, includeArchived);
  }

  async updateProduct(
    tx: Transaction,
    tenantId: string,
    id: string,
    patch: ProductChange & { slug?: string },
  ): Promise<ProductRecord | null> {
    try {
      return await this.products.updateProduct(tx, tenantId, id, patch);
    } catch (error) {
      if (this.transactions.isUniqueViolation(error, PRODUCT_SLUG_KEY))
        throw new UniqueViolation('slug');
      if (this.transactions.isCheckViolation(error, WHOLE_UNITS_CHECK))
        throw new StockRefused('whole_units');
      if (this.transactions.isCheckViolation(error, SHARED_SWITCH_CHECK))
        throw new StockRefused('not_empty');
      if (this.transactions.isCheckViolation(error, BATCHES_OFF_CHECK))
        throw new StockRefused('expired_waiting');
      if (this.transactions.isCheckViolation(error, SERIALS_OFF_CHECK))
        throw new StockRefused('serials_held');
      if (this.transactions.isCheckViolation(error, HELD_FOR_ORDERS_CHECK))
        throw new StockRefused('held');
      if (this.transactions.isCheckViolation(error, MEDIA_READY_VIDEO))
        throw new MediaNotAttachable();
      throw error;
    }
  }

  async deleteProduct(tx: Transaction, tenantId: string, id: string): Promise<void> {
    try {
      await this.products.deleteProduct(tx, tenantId, id);
    } catch (error) {
      if (this.transactions.isCheckViolation(error, HELD_FOR_ORDERS_CHECK)) {
        throw new StockRefused('held');
      }
      throw error;
    }
  }

  listProducts(
    tx: Transaction,
    tenantId: string,
    filter: ProductListFilter,
  ): Promise<{
    rows: {
      product: ProductRecord;
      variantCount: number;
      designCount: number;
      available: string | null;
    }[];
    total: number;
    counts: ProductStateCounts;
  }> {
    return this.products.listProducts(tx, tenantId, filter);
  }

  listCategoryLinks(
    tx: Transaction,
    tenantId: string,
    productIds: string[],
  ): Promise<{ productId: string; categoryId: string }[]> {
    return this.products.listCategoryLinks(tx, tenantId, productIds);
  }

  replaceCategoryLinks(
    tx: Transaction,
    tenantId: string,
    productId: string,
    categoryIds: string[],
  ): Promise<void> {
    return this.products.replaceCategoryLinks(tx, tenantId, productId, categoryIds);
  }

  listProductAttributes(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<ProductAttributeRecord[]> {
    return this.products.listProductAttributes(tx, tenantId, productId);
  }

  listProductAttributesOf(
    tx: Transaction,
    tenantId: string,
    productIds: string[],
  ): Promise<ProductAttributeRecord[]> {
    return this.products.listProductAttributesOf(tx, tenantId, productIds);
  }

  listAttributeValues(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<ProductAttributeValueRecord[]> {
    return this.products.listAttributeValues(tx, tenantId, productId);
  }

  insertProductAttributes(tx: Transaction, rows: ProductAttributeRecord[]): Promise<void> {
    return this.products.insertProductAttributes(tx, rows);
  }

  setAttributeOrder(
    tx: Transaction,
    tenantId: string,
    productId: string,
    attributeId: string,
    sortOrder: number,
  ): Promise<void> {
    return this.products.setAttributeOrder(tx, tenantId, productId, attributeId, sortOrder);
  }

  deleteProductAttributes(
    tx: Transaction,
    tenantId: string,
    productId: string,
    attributeIds: string[],
  ): Promise<void> {
    return this.products.deleteProductAttributes(tx, tenantId, productId, attributeIds);
  }

  insertAttributeValues(
    tx: Transaction,
    rows: Omit<ProductAttributeValueRecord, 'id'>[],
  ): Promise<void> {
    return this.products.insertAttributeValues(tx, rows);
  }

  async insertRedirect(
    tx: Transaction,
    tenantId: string,
    oldSlug: string,
    productId: string,
  ): Promise<void> {
    try {
      await this.products.insertRedirect(tx, tenantId, oldSlug, productId);
    } catch (error) {
      if (this.transactions.isUniqueViolation(error, REDIRECT_KEY))
        throw new UniqueViolation('slug');
      throw error;
    }
  }

  deleteRedirect(tx: Transaction, tenantId: string, oldSlug: string): Promise<void> {
    return this.products.deleteRedirect(tx, tenantId, oldSlug);
  }

  listRedirects(tx: Transaction, tenantId: string, productId: string): Promise<string[]> {
    return this.products.listRedirects(tx, tenantId, productId);
  }

  refreshPriceRange(tx: Transaction, tenantId: string, productId: string): Promise<boolean> {
    return this.products.refreshPriceRange(tx, tenantId, productId);
  }

  listVariants(
    tx: Transaction,
    tenantId: string,
    productId: string,
    includeRetired: boolean,
  ): Promise<VariantRecord[]> {
    return this.variants.listVariants(tx, tenantId, productId, includeRetired);
  }

  listVariantValues(
    tx: Transaction,
    tenantId: string,
    variantIds: string[],
  ): Promise<VariantValueRecord[]> {
    return this.variants.listVariantValues(tx, tenantId, variantIds);
  }

  async insertVariant(
    tx: Transaction,
    values: VariantChange & {
      tenantId: string;
      productId: string;
      combinationKey: string;
      isStockHolder?: boolean;
    },
  ): Promise<VariantRecord> {
    try {
      return await this.variants.insertVariant(tx, values);
    } catch (error) {
      this.rethrowVariantConflict(error);
    }
  }

  async updateVariant(
    tx: Transaction,
    tenantId: string,
    id: string,
    patch: VariantChange,
  ): Promise<VariantRecord | null> {
    try {
      return await this.variants.updateVariant(tx, tenantId, id, patch);
    } catch (error) {
      this.rethrowVariantConflict(error);
    }
  }

  holdSkus(tx: Transaction, tenantId: string): Promise<void> {
    return this.variants.holdSkus(tx, tenantId);
  }

  takenSkus(tx: Transaction, tenantId: string, skus: string[]): Promise<string[]> {
    return this.variants.takenSkus(tx, tenantId, skus);
  }

  async retireVariants(tx: Transaction, tenantId: string, ids: string[]): Promise<void> {
    try {
      await this.variants.retireVariants(tx, tenantId, ids);
    } catch (error) {
      if (this.transactions.isCheckViolation(error, HELD_FOR_ORDERS_CHECK)) {
        throw new StockRefused('held');
      }
      throw error;
    }
  }

  findStockHolder(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<VariantRecord | null> {
    return this.variants.findStockHolder(tx, tenantId, productId);
  }

  clearPackAmounts(tx: Transaction, tenantId: string, productId: string): Promise<void> {
    return this.variants.clearPackAmounts(tx, tenantId, productId);
  }

  insertVariantValues(tx: Transaction, rows: VariantValueRecord[]): Promise<void> {
    return this.variants.insertVariantValues(tx, rows);
  }

  private rethrowVariantConflict(error: unknown): never {
    if (this.transactions.isUniqueViolation(error, VARIANT_SKU_INDEX))
      throw new UniqueViolation('sku');
    if (this.transactions.isUniqueViolation(error, VARIANT_COMBINATION_KEY)) {
      throw new UniqueViolation('combination');
    }
    if (this.transactions.isCheckViolation(error, DESIGN_VARIANT_CHECK))
      throw new DesignNotOfProduct();
    if (this.transactions.isCheckViolation(error, WHOLE_UNITS_CHECK)) {
      throw new StockRefused('whole_units');
    }
    throw error;
  }
}

@Injectable()
export class DrizzlePresetStore implements PresetStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(PresetRepository) private readonly presets: PresetRepository,
    @Inject(StorefrontDesignRepository) private readonly designs: StorefrontDesignRepository,
  ) {}

  listPresets(): Promise<PresetRecord[]> {
    return this.presets.listPresets(this.database.handle.db);
  }

  findPreset(key: string): Promise<PresetRecord | null> {
    return this.presets.findPreset(this.database.handle.db, key);
  }

  updatePreset(tx: Transaction, key: string, patch: PresetPatch): Promise<PresetRecord | null> {
    return this.presets.updatePreset(tx, key, patch);
  }

  businessTypeOf(tx: Transaction, tenantId: string): Promise<string | null> {
    return this.designs.businessType(tx, tenantId);
  }
}

@Injectable()
export class DrizzleCatalogueDataStore implements CatalogueDataStore {
  constructor(
    @Inject(CatalogueDataRepository) private readonly catalogue: CatalogueDataRepository,
    @Inject(ShopSettingsRepository) private readonly settings: ShopSettingsRepository,
  ) {}

  async deleteAllForTenant(tx: Transaction, tenantId: string): Promise<void> {
    await this.catalogue.deleteAllForTenant(tx, tenantId);
    await this.settings.deleteForTenant(tx, tenantId);
  }
}

@Injectable()
export class DrizzleShopPolicyStore implements ShopPolicyStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(ShopSettingsRepository) private readonly settings: ShopSettingsRepository,
  ) {}

  get(tenantId: string): Promise<ShopPaymentPolicy | null> {
    return this.transactions.run(this.database.handle.db, (tx) => this.find(tx, tenantId));
  }

  async find(tx: Transaction, tenantId: string): Promise<ShopPaymentPolicy | null> {
    const row = await this.settings.get(tx, tenantId);
    return row
      ? {
          defaultPaymentPolicy: row.defaultPaymentPolicy,
          defaultAdvanceAmount: row.defaultAdvanceAmount,
        }
      : null;
  }

  set(tenantId: string, policy: ShopPaymentPolicy): Promise<void> {
    return this.transactions.run(this.database.handle.db, (tx) =>
      this.settings.setPaymentPolicy(tx, tenantId, policy),
    );
  }
}

@Injectable()
export class DrizzleSizeChartStore implements SizeChartStore {
  constructor(
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(SizeChartRepository) private readonly charts: SizeChartRepository,
  ) {}

  findChart(
    tx: Transaction,
    tenantId: string,
    owner: SizeChartOwner,
  ): Promise<SizeChartRecord | null> {
    return this.charts.findChart(tx, tenantId, owner);
  }

  listCategoryCharts(tx: Transaction, tenantId: string): Promise<SizeChartRecord[]> {
    return this.charts.listCategoryCharts(tx, tenantId);
  }

  async putChart(
    tx: Transaction,
    tenantId: string,
    owner: SizeChartOwner,
    content: SizeChartContent,
  ): Promise<SizeChartRecord> {
    try {
      return await this.charts.putChart(tx, tenantId, owner, content);
    } catch (error) {
      if (this.transactions.isCheckViolation(error, MEDIA_READY_IMAGE))
        throw new MediaNotAttachable();
      throw error;
    }
  }

  deleteChart(tx: Transaction, tenantId: string, owner: SizeChartOwner): Promise<boolean> {
    return this.charts.deleteChart(tx, tenantId, owner);
  }
}

@Injectable()
export class DrizzleOptionSetStore implements OptionSetStore {
  constructor(
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(OptionSetRepository) private readonly sets: OptionSetRepository,
  ) {}

  listOptionSets(tx: Transaction, tenantId: string): Promise<OptionSetRecord[]> {
    return this.sets.listOptionSets(tx, tenantId);
  }

  async insertOptionSet(
    tx: Transaction,
    values: { tenantId: string; name: string; options: string[] },
  ): Promise<OptionSetRecord> {
    try {
      return await this.sets.insertOptionSet(tx, values);
    } catch (error) {
      if (this.transactions.isUniqueViolation(error, OPTION_SET_NAME_INDEX))
        throw new UniqueViolation('name');
      throw error;
    }
  }

  deleteOptionSet(tx: Transaction, tenantId: string, id: string): Promise<boolean> {
    return this.sets.deleteOptionSet(tx, tenantId, id);
  }
}

@Injectable()
export class DrizzlePlatformLibraryStore implements PlatformLibraryStore {
  constructor(
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(PlatformLibraryRepository) private readonly library: PlatformLibraryRepository,
  ) {}

  /** Runs a write, turning a taken name or value into UniqueViolation. */
  private async guarded<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      if (
        this.transactions.isUniqueViolation(error, PLATFORM_ATTRIBUTE_NAME_INDEX) ||
        this.transactions.isUniqueViolation(error, PLATFORM_OPTION_SET_NAME_INDEX)
      ) {
        throw new UniqueViolation('name');
      }
      if (this.transactions.isUniqueViolation(error, PLATFORM_OPTION_VALUE_INDEX))
        throw new UniqueViolation('value');
      throw error;
    }
  }

  bumpVersion(tx: Transaction): Promise<void> {
    return this.library.bumpVersion(tx);
  }

  listAttributes(tx: Transaction): Promise<AttributeRecord[]> {
    return this.library.listAttributes(tx);
  }

  findAttribute(tx: Transaction, id: string): Promise<AttributeRecord | null> {
    return this.library.findAttribute(tx, id);
  }

  findAttributeByName(tx: Transaction, name: string): Promise<AttributeRecord | null> {
    return this.library.findAttributeByName(tx, name);
  }

  insertAttribute(
    tx: Transaction,
    values: Pick<AttributeRecord, 'name' | 'dataType' | 'unitKind'>,
  ): Promise<AttributeRecord> {
    return this.guarded(() => this.library.insertAttribute(tx, values));
  }

  updateAttribute(
    tx: Transaction,
    id: string,
    patch: { name?: string; retiredAt?: Date | null },
  ): Promise<AttributeRecord | null> {
    return this.guarded(() => this.library.updateAttribute(tx, id, patch));
  }

  listOptions(tx: Transaction, attributeIds: string[]): Promise<OptionRecord[]> {
    return this.library.listOptions(tx, attributeIds);
  }

  findOption(tx: Transaction, attributeId: string, id: string): Promise<OptionRecord | null> {
    return this.library.findOption(tx, attributeId, id);
  }

  findOptionByValue(
    tx: Transaction,
    attributeId: string,
    value: string,
  ): Promise<OptionRecord | null> {
    return this.library.findOptionByValue(tx, attributeId, value);
  }

  nextOptionPosition(tx: Transaction, attributeId: string): Promise<number> {
    return this.library.nextOptionPosition(tx, attributeId);
  }

  insertOption(
    tx: Transaction,
    values: { attributeId: string; value: string; swatchColor: string | null; sortOrder: number },
  ): Promise<OptionRecord> {
    return this.guarded(() => this.library.insertOption(tx, values));
  }

  updateOption(
    tx: Transaction,
    attributeId: string,
    id: string,
    patch: OptionPatch,
  ): Promise<OptionRecord | null> {
    return this.guarded(() => this.library.updateOption(tx, attributeId, id, patch));
  }

  listOptionSets(tx: Transaction): Promise<OptionSetRecord[]> {
    return this.library.listOptionSets(tx);
  }

  nextOptionSetPosition(tx: Transaction): Promise<number> {
    return this.library.nextOptionSetPosition(tx);
  }

  insertOptionSet(
    tx: Transaction,
    values: { name: string; presetKey: string | null; options: string[]; sortOrder: number },
  ): Promise<OptionSetRecord> {
    return this.guarded(() => this.library.insertOptionSet(tx, values));
  }

  updateOptionSet(
    tx: Transaction,
    id: string,
    patch: PlatformOptionSetPatch,
  ): Promise<OptionSetRecord | null> {
    return this.guarded(() => this.library.updateOptionSet(tx, id, patch));
  }

  deleteOptionSet(tx: Transaction, id: string): Promise<OptionSetRecord | null> {
    return this.library.deleteOptionSet(tx, id);
  }
}

/** MED-08, PRD-11: tenant.media read for what the catalogue shows, and tenant.product_images. */
@Injectable()
export class DrizzleCatalogueImageStore implements CatalogueImageStore {
  constructor(
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(MediaRepository) private readonly media: MediaRepository,
  ) {}

  readyMedia(
    tx: Transaction,
    tenantId: string,
    ids: string[],
    kind: MediaKind,
  ): Promise<{ id: string; hash: string }[]> {
    return this.media.readyMedia(tx, tenantId, ids, kind);
  }

  sizesOf(tx: Transaction, tenantId: string, ids: string[]): Promise<MediaSize[]> {
    return this.media.sizesOf(tx, tenantId, ids);
  }

  listProductImages(
    tx: Transaction,
    tenantId: string,
    productIds: string[],
  ): Promise<ProductImageRow[]> {
    return this.media.listProductImages(tx, tenantId, productIds);
  }

  async setProductImages(
    tx: Transaction,
    tenantId: string,
    productId: string,
    photos: ProductPhotoPlacement[],
  ): Promise<void> {
    try {
      await this.media.setProductImages(tx, tenantId, productId, photos);
    } catch (error) {
      if (this.transactions.isCheckViolation(error, MEDIA_READY_IMAGE))
        throw new MediaNotAttachable();
      if (this.transactions.isCheckViolation(error, DESIGN_PHOTO_CHECK))
        throw new DesignNotOfProduct();
      throw error;
    }
  }
}

/** ATR-19 (PD-13): tenant.attribute_options that belong to a product, its designs. */
@Injectable()
export class DrizzleDesignStore implements DesignStore {
  constructor(
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(DesignRepository) private readonly designs: DesignRepository,
  ) {}

  designAttributeId(tx: Transaction, tenantId: string): Promise<string> {
    return this.designs.designAttributeId(tx, tenantId);
  }

  listDesigns(
    tx: Transaction,
    tenantId: string,
    productIds: string[],
    withRetired: boolean,
  ): Promise<DesignRow[]> {
    return this.designs.listDesigns(tx, tenantId, productIds, withRetired);
  }

  async insertDesign(
    tx: Transaction,
    values: {
      tenantId: string;
      productId: string;
      attributeId: string;
      name: string;
      number: number;
    },
  ): Promise<string> {
    try {
      return await this.designs.insertDesign(tx, values);
    } catch (error) {
      if (this.transactions.isUniqueViolation(error, DESIGN_NAME_INDEX))
        throw new UniqueViolation('design');
      throw error;
    }
  }

  async renameDesign(tx: Transaction, tenantId: string, id: string, name: string): Promise<void> {
    try {
      await this.designs.renameDesign(tx, tenantId, id, name);
    } catch (error) {
      if (this.transactions.isUniqueViolation(error, DESIGN_NAME_INDEX))
        throw new UniqueViolation('design');
      throw error;
    }
  }

  retireDesigns(tx: Transaction, tenantId: string, ids: string[]): Promise<void> {
    return this.designs.retireDesigns(tx, tenantId, ids);
  }
}
