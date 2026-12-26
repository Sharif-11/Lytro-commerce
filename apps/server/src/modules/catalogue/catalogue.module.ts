import { Module } from '@nestjs/common';
import { DrizzleTaxClassStore } from '../../database/adapters/tax-classes.adapter';
import {
  DrizzleAttributeStore,
  DrizzleCatalogueDataStore,
  DrizzleCatalogueImageStore,
  DrizzleDesignStore,
  DrizzleCatalogueTransactions,
  DrizzleCategoryStore,
  DrizzleOptionSetStore,
  DrizzlePlatformLibraryStore,
  DrizzlePresetStore,
  DrizzleProductStore,
  DrizzleShopPolicyStore,
  DrizzleSizeChartStore,
} from '../../database/adapters/catalogue.adapter';
import { MediaLinks } from '../../common/media-links';
import { AuditModule } from '../audit/audit.module';
import { EdgeCacheModule } from '../shared/edge-cache/edge-cache.module';
import { BalanceModule } from '../balance/balance.module';
import { ProductOverLimit } from './services/product-over-limit';
import { StaffModule } from '../staff/staff.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { UsageWarningsModule } from '../usage-warnings/usage-warnings.module';
import { TaxClasses } from './services/tax-classes';
import { AttributeService } from './services/attribute.service';
import { CatalogueActivity } from './services/catalogue-activity';
import { ProductDesigns } from './services/product-designs';
import { CatalogueEraser } from './services/catalogue-eraser';
import { CatalogueImages } from './services/catalogue-images';
import { CatalogueVersion } from './services/catalogue-version';
import { PlatformAdEventsModule } from '../platform-ads/platform-ad-events.module';
import { CATALOGUE_WRITE_DEFAULTS, CatalogueWrites } from './services/catalogue-writes';
import { CategoryService } from './services/category.service';
import { OptionSetService } from './services/option-set.service';
import { PlatformLibraryService } from './services/platform-library.service';
import { PresetService } from './services/preset.service';
import { ProductService } from './services/product.service';
import { ShopPaymentPolicyService } from './services/shop-payment-policy.service';
import { SizeChartService } from './services/size-chart.service';
import { ComboParts } from './services/combo-parts';
import { DrizzleComboStore } from '../../database/adapters/combo.adapter';
import { OffersRepository } from '@lytronix/db';
import { OfferPrices } from './services/offer-prices';
import { OfferService } from './services/offer.service';
import {
  ATTRIBUTE_STORE,
  CATALOGUE_DATA_STORE,
  CATALOGUE_IMAGE_STORE,
  DESIGN_STORE,
  CATALOGUE_TRANSACTIONS,
  CATALOGUE_WRITE_SETTINGS,
  CATEGORY_STORE,
  OPTION_SET_STORE,
  PLATFORM_LIBRARY_STORE,
  PRESET_STORE,
  PRODUCT_STORE,
  SHOP_POLICY_STORE,
  TAX_CLASS_STORE,
  SIZE_CHART_STORE,
  COMBO_STORE,
  OFFER_STORE,
} from './tokens';

// D3-7: the catalogue module -- categories, products, variants, attributes, size charts, option sets, the shop-type
// presets and the operator's curation of the platform's share of them. It depends on
// balance (the pay-as-you-go product fee joins the creation's transaction, PYG-16), audit, staff (naming the owner)
// and tenancy (the shop's business type); nothing in those depends back on it. Inventory (Slice 2) will.
@Module({
  imports: [
    AuditModule,
    BalanceModule,
    StaffModule,
    TenancyModule,
    UsageWarningsModule,
    // D9-32: a catalogue change drops the shop pages Cloudflare keeps.
    EdgeCacheModule,
    // MORE-ORDERS-PLAN: a shop's first orderable product is Lytro's own `ShopReady` ad event.
    PlatformAdEventsModule,
  ],
  providers: [
    { provide: CATALOGUE_TRANSACTIONS, useClass: DrizzleCatalogueTransactions },
    { provide: ATTRIBUTE_STORE, useClass: DrizzleAttributeStore },
    { provide: CATEGORY_STORE, useClass: DrizzleCategoryStore },
    { provide: PRODUCT_STORE, useClass: DrizzleProductStore },
    // OVER-QUOTA-ORDERS-DESIGN OQ-P: a product past the plan's products or storage, paid for with its save.
    ProductOverLimit,
    { provide: PRESET_STORE, useClass: DrizzlePresetStore },
    { provide: SIZE_CHART_STORE, useClass: DrizzleSizeChartStore },
    { provide: COMBO_STORE, useClass: DrizzleComboStore },
    // OFFERS-PLAN: the repository is the store as it is.
    { provide: OFFER_STORE, useExisting: OffersRepository },
    { provide: OPTION_SET_STORE, useClass: DrizzleOptionSetStore },
    { provide: PLATFORM_LIBRARY_STORE, useClass: DrizzlePlatformLibraryStore },
    { provide: SHOP_POLICY_STORE, useClass: DrizzleShopPolicyStore },
    { provide: TAX_CLASS_STORE, useClass: DrizzleTaxClassStore },
    TaxClasses,
    { provide: CATALOGUE_DATA_STORE, useClass: DrizzleCatalogueDataStore },
    { provide: CATALOGUE_IMAGE_STORE, useClass: DrizzleCatalogueImageStore },
    { provide: DESIGN_STORE, useClass: DrizzleDesignStore },
    ProductDesigns,
    MediaLinks,
    CatalogueImages,
    CatalogueActivity,
    CatalogueEraser,
    CatalogueVersion,
    { provide: CATALOGUE_WRITE_SETTINGS, useValue: CATALOGUE_WRITE_DEFAULTS },
    CatalogueWrites,
    ShopPaymentPolicyService,
    PresetService,
    AttributeService,
    CategoryService,
    ProductService,
    SizeChartService,
    ComboParts,
    OptionSetService,
    PlatformLibraryService,
    OfferPrices,
    OfferService,
  ],
  exports: [
    // For the delivery module (Slice 1c), whose writes log and version like the catalogue's own.
    CATALOGUE_TRANSACTIONS,
    CatalogueActivity,
    CatalogueVersion,
    // Slice 9.10: a shop's catalogue changes, one after another, for delivery's zones and media's photos too.
    CatalogueWrites,
    ShopPaymentPolicyService,
    // For the media module (Slice 6), whose screens show images the same way.
    MediaLinks,
    CatalogueImages,
    // ATR-19: a product's designs, for the public catalogue, the feed and the order picker.
    ProductDesigns,
    // For the day-60 deletion (LIF-19).
    CatalogueEraser,
    // TAX-01 (Slice 4.6a): the tax settings routes.
    TaxClasses,
    PresetService,
    AttributeService,
    CategoryService,
    ProductService,
    SizeChartService,
    ComboParts,
    OptionSetService,
    PlatformLibraryService,
    // OFFERS-PLAN: the offers routes, and the public offer read and list.
    OfferService,
    OFFER_STORE,
  ],
})
export class CatalogueModule {}
