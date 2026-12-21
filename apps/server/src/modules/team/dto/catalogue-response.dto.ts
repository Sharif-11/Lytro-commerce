import { quantityRuleReadSchema } from '../../../common/quantity-rule-dto';
import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import {
  AttributeDataType,
  AttributeRole,
  DeliveryMode,
  ItemCondition,
  PaymentPolicy,
  ProductFormField,
  SerialFormat,
  StockState,
  StockTracking,
  ProductKind,
  OfferState,
  StockUnit,
  dateField,
} from '@lytronix/validators';
import {
  imageViewSchema,
  productImageViewSchema,
  productVideoViewSchema,
  videoViewSchema,
} from '../../../common/dto/media-views.dto';

export { imageViewSchema, videoViewSchema };

const scope = z.enum(['platform', 'shop']);

const productDefaultsFields = {
  stockUnit: z.enum(StockUnit),
  stockTracking: z.enum(StockTracking),
  batchTracked: z.boolean(),
  serialTracked: z.boolean(),
  serialFormat: z.enum(SerialFormat),
  lowStockThreshold: z.string(),
  suggestedAttributeIds: z.array(z.string()),
  suggestedCategories: z.array(z.string()),
  upFrontFields: z.array(z.enum(ProductFormField)),
};

export const productDefaultsSchema = z.object({
  businessType: z.string().nullable(),
  presetKey: z.string().nullable(),
  fromCategoryId: z.string().nullable(),
  ...productDefaultsFields,
});
export class ProductDefaultsDto extends createZodDto(productDefaultsSchema) {}

// PRD-08: the product form's defaults, with the shop's default payment policy.
export const productFormDefaultsSchema = productDefaultsSchema.extend({
  shopPaymentPolicy: z.object({
    defaultPaymentPolicy: z.enum(PaymentPolicy),
    defaultAdvanceAmount: z.string().nullable(),
  }),
  // ATR-19 (PD-13): the attribute a product's designs belong to, for the variants' save.
  designAttributeId: z.string(),
});
export class ProductFormDefaultsDto extends createZodDto(productFormDefaultsSchema) {}

export const presetViewSchema = z.object({
  key: z.string(),
  labelBn: z.string(),
  labelEn: z.string(),
  keepsBatches: z.boolean(),
  keepsSerials: z.boolean(),
  defaults: z.object(productDefaultsFields),
});
export class PresetViewDto extends createZodDto(presetViewSchema) {}

export const optionViewSchema = z.object({
  id: z.string(),
  value: z.string(),
  swatchColor: z.string().nullable(),
  swatchImage: imageViewSchema.nullable(),
  scope,
  retired: z.boolean(),
});
export class OptionViewDto extends createZodDto(optionViewSchema) {}

export const attributeViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  dataType: z.enum(AttributeDataType),
  unitKind: z.string().nullable(),
  scope,
  retired: z.boolean(),
  options: z.array(optionViewSchema),
});
export class AttributeViewDto extends createZodDto(attributeViewSchema) {}

export const categoryViewSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  name: z.string(),
  slug: z.string(),
  depth: z.number(),
  sortOrder: z.number(),
  visible: z.boolean(),
  productCount: z.number(),
  suggestedAttributeIds: z.array(z.string()),
  behavesLike: z.string().nullable(),
  image: imageViewSchema.nullable(),
  sizeChart: z.array(z.array(z.string())).nullable(),
  sizeChartImage: imageViewSchema.nullable(),
});
export class CategoryViewDto extends createZodDto(categoryViewSchema) {}

export const sizeChartRowsSchema = z.object({
  rows: z.array(z.array(z.string())).nullable(),
  image: imageViewSchema.nullable(),
});
export class SizeChartRowsDto extends createZodDto(sizeChartRowsSchema) {}

export const optionSetViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  options: z.array(z.string()),
  scope,
  presetKey: z.string().nullable(),
});
export class OptionSetViewDto extends createZodDto(optionSetViewSchema) {}

export const productPageSchema = z.object({
  products: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
      basePrice: z.string(),
      minPrice: z.string().nullable(),
      maxPrice: z.string().nullable(),
      // SB-10, SB-21: the regular price beside the lowest price (null when that is not on sale), and the best saving.
      minRegularPrice: z.string().nullable(),
      bestDiscount: z.number(),
      active: z.boolean(),
      stockState: z.enum(StockState),
      primaryCategoryId: z.string().nullable(),
      variantCount: z.number(),
      // The seller app's row (D-01): its designs, whether it counts stock, and what it can sell now (INV-01).
      designCount: z.number(),
      stockTracking: z.enum(StockTracking),
      available: z.string().nullable(),
      // UOM-01 (the owner, 2026-12-11): its unit, so the seller app's row says "12 পিস বিক্রি করা যাবে".
      stockUnit: z.enum(StockUnit),
      // CMB-01 (Slice 4.8a): an ordinary product or a combo.
      kind: z.enum(ProductKind),
      image: imageViewSchema.nullable(),
      // OFFERS-PLAN OF-23: the offer holding it, for the list's tag.
      offer: z.object({ id: z.string(), name: z.string(), state: z.enum(OfferState) }).nullable(),
      createdAt: dateField(),
    }),
  ),
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  pages: z.number(),
  counts: z.object({
    total: z.number(),
    active: z.number(),
    low: z.number(),
    out: z.number(),
    archived: z.number(),
  }),
  productLimit: z.number().nullable(),
});
export class ProductPageDto extends createZodDto(productPageSchema) {}

/**
 * ATR-11, ATR-18: a product's variant-defining attribute with the options its variants use, as the edit screen, the
 * Stock page and a stock check's lines name variants by it.
 */
export const variantAttributeViewSchema = z.object({
  attributeId: z.string(),
  name: z.string(),
  dataType: z.enum(AttributeDataType),
  unitKind: z.string().nullable(),
  options: z.array(
    z.object({
      id: z.string(),
      value: z.string(),
      swatchColor: z.string().nullable(),
      swatchImage: imageViewSchema.nullable(),
    }),
  ),
});

export const productDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  oldSlugs: z.array(z.string()),
  description: z.string().nullable(),
  basePrice: z.string(),
  // SB-21: the regular price it is on sale from; null for none.
  regularPrice: z.string().nullable(),
  stockUnit: z.enum(StockUnit),
  stockTracking: z.enum(StockTracking),
  batchTracked: z.boolean(),
  serialTracked: z.boolean(),
  serialFormat: z.enum(SerialFormat),
  sharedStock: z.boolean(),
  lowStockThreshold: z.string(),
  deliveryCharge: z.string().nullable(),
  weightKg: z.string().nullable(),
  deliveryMode: z.enum(DeliveryMode),
  effectiveDeliveryMode: z.enum(DeliveryMode),
  paymentPolicy: z.enum(PaymentPolicy).nullable(),
  advanceAmount: z.string().nullable(),
  effectivePaymentPolicy: z.enum(PaymentPolicy),
  effectiveAdvanceAmount: z.string().nullable(),
  // QUANTITY-DISCOUNT-DESIGN QD-1: its one rule, or null.
  quantityRule: quantityRuleReadSchema.nullable(),
  active: z.boolean(),
  archived: z.boolean(),
  condition: z.enum(ItemCondition),
  categoryIds: z.array(z.string()),
  primaryCategoryId: z.string().nullable(),
  minPrice: z.string().nullable(),
  maxPrice: z.string().nullable(),
  // SB-10, SB-21: the regular price beside the lowest price (null when that is not on sale), and the best saving.
  minRegularPrice: z.string().nullable(),
  bestDiscount: z.number(),
  stockState: z.enum(StockState),
  variantAttributes: z.array(variantAttributeViewSchema),
  attributes: z.array(
    z.object({
      attributeId: z.string(),
      name: z.string(),
      dataType: z.enum(AttributeDataType),
      unitKind: z.string().nullable(),
      role: z.enum([AttributeRole.Informational, AttributeRole.CapturedAtOrder]),
      optionIds: z.array(z.string()),
      optionValues: z.array(z.string()),
      textValue: z.string().nullable(),
      numberValue: z.string().nullable(),
      boolValue: z.boolean().nullable(),
    }),
  ),
  variants: z.array(
    z.object({
      id: z.string(),
      optionIds: z.array(z.string()),
      sku: z.string().nullable(),
      barcode: z.string().nullable(),
      price: z.string().nullable(),
      effectivePrice: z.string(),
      // SB-21: its own regular price, and the one it stands beside (its own or the product's).
      regularPrice: z.string().nullable(),
      effectiveRegularPrice: z.string().nullable(),
      weightKg: z.string().nullable(),
      deliveryCharge: z.string().nullable(),
      deliveryMode: z.enum(DeliveryMode).nullable(),
      effectiveDeliveryMode: z.enum(DeliveryMode),
      packAmount: z.string().nullable(),
      active: z.boolean(),
      stockState: z.enum(StockState),
    }),
  ),
  sizeChart: z
    .object({
      source: z.enum(['product', 'category']),
      categoryId: z.string().nullable(),
      rows: z.array(z.array(z.string())).nullable(),
      image: imageViewSchema.nullable(),
    })
    .nullable(),
  images: z.array(
    productImageViewSchema.extend({
      width: z.number().int().nullable(),
      height: z.number().int().nullable(),
      designId: z.string().nullable(),
    }),
  ),
  // ATR-19 (PD-2, PD-14): the live designs, each with its photos in order, the first its cover.
  designs: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      number: z.number().int(),
      photoIds: z.array(z.string()),
    }),
  ),
  // PD-14: the number the next new design takes; ATR-15 (PD-11): whether any order names the product.
  nextDesignNumber: z.number().int(),
  hasOrders: z.boolean(),
  video: productVideoViewSchema.nullable(),
  deliveryZoneIds: z.array(z.string()),
  // CMB-01: an ordinary product or a combo, and a combo's parts in order (empty for an ordinary product).
  taxClass: z.object({ id: z.string(), name: z.string(), rate: z.string() }).nullable(),
  modifierGroups: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      minSelect: z.number(),
      maxSelect: z.number(),
      options: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          priceChange: z.string(),
          isDefault: z.boolean(),
          // PF-08: the add-on's picture, or none.
          image: imageViewSchema.nullable(),
        }),
      ),
    }),
  ),
  kind: z.enum(ProductKind),
  parts: z.array(
    z.object({
      position: z.number(),
      quantity: z.string(),
      variants: z.array(
        z.object({
          variantId: z.string(),
          productId: z.string(),
          productName: z.string(),
          label: z.string(),
          available: z.boolean(),
          stockUnit: z.enum(StockUnit),
        }),
      ),
    }),
  ),
  // OFFERS-PLAN OF-17: the offers not ended that hold it, and the sizes a running one has priced (locked).
  offers: z.array(
    z.object({
      offerId: z.string(),
      name: z.string(),
      state: z.enum(OfferState),
      designIds: z.array(z.string()).nullable(),
      lockedVariantIds: z.array(z.string()),
    }),
  ),
  createdAt: dateField(),
  updatedAt: dateField(),
});
export class ProductDetailDto extends createZodDto(productDetailSchema) {}

// CMB-08 (§7.50a, §7.50b): the combos a product is a part of, by id and name.
export const productCombosSchema = z.object({
  combos: z.array(z.object({ id: z.string(), name: z.string() })),
});
export class ProductCombosDto extends createZodDto(productCombosSchema) {}

// Slice 4.8c: what a combo's parts come to as the editor has them.
export class ComboQuoteViewDto extends createZodDto(
  z.object({
    partsValue: z.string(),
    saving: z.string().nullable(),
    canMake: z.number().nullable(),
    limitedBy: z
      .object({ position: z.number(), productName: z.string(), available: z.string() })
      .nullable(),
    issues: z.array(
      z.object({ position: z.number(), productName: z.string(), reason: z.string() }),
    ),
    weightKg: z.string().nullable(),
    parts: z.array(
      z.object({
        position: z.number(),
        price: z.string(),
        // The part's photo as every screen shows it (ImageView): no bytes, which only a product's own editor reads.
        image: imageViewSchema.nullable(),
      }),
    ),
  }),
) {}
