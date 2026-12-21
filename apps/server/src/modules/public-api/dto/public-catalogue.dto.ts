import { quantityRuleReadSchema } from '../../../common/quantity-rule-dto';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  AttributeDataType,
  ItemCondition,
  PaymentPolicy,
  StockState,
  StockUnit,
  publicCatalogueVersionedSchema,
  publicProductListSchema,
} from '@lytronix/validators';
import { imageViewSchema, videoViewSchema } from '../../../common/dto/media-views.dto';

// DTO classes built from the shared schemas, so each request shape is written once (ENGINEERING §4).
export class PublicProductListQueryDto extends createZodDto(publicProductListSchema) {}
export class PublicCatalogueVersionedDto extends createZodDto(publicCatalogueVersionedSchema) {}

export class CatalogueVersionViewDto extends createZodDto(z.object({ version: z.string() })) {}

const optionValueSchema = z.object({
  id: z.string(),
  value: z.string(),
  swatchColor: z.string().nullable(),
  swatchImage: imageViewSchema.nullable(),
});

const productCardSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  minPrice: z.string().nullable(),
  maxPrice: z.string().nullable(),
  stockState: z.enum(StockState),
  image: imageViewSchema.nullable(),
  createdAt: z.string(),
  swatches: z.array(optionValueSchema),
  // SB-10, SB-21: the struck-through price, the saving and the badges' facts.
  minRegularPrice: z.string().nullable(),
  bestDiscount: z.number(),
  left: z.number().nullable(),
  ordered: z.number(),
  bestSeller: z.boolean(),
  // DC-1, DC-5: the design this card shows; null for a product's own card.
  designId: z.string().nullable(),
  // The owner, 2026-11-25: the product has a video (a play mark on its card).
  hasVideo: z.boolean(),
  // QUANTITY-DISCOUNT-DESIGN QD-40: the product's rule and unit, for the tag under the price.
  quantityRule: quantityRuleReadSchema.nullable(),
  stockUnit: z.string(),
});

// OFFERS-PLAN OF-8, OF-12: an offer by its link name.
export class PublicOfferDto extends createZodDto(
  z.object({
    name: z.string(),
    slug: z.string(),
    state: z.enum(['running', 'ended']),
    cut: z.object({
      kind: z.enum(['percent', 'taka', 'free_delivery']),
      amount: z.number().nullable(),
    }),
    products: z.number(),
    // QUANTITY-DISCOUNT-DESIGN OD-1, OD-8, OD-9: its end, a free delivery offer's least order and reach.
    endsAt: z.string().nullable(),
    minOrder: z.string().nullable(),
    wholeShop: z.boolean(),
  }),
) {}

const productPageSchema = z.object({
  products: z.array(productCardSchema),
  nextCursor: z.string().nullable(),
});

export class PublicProductPageDto extends createZodDto(productPageSchema) {}

// Load fix 3: the storefront's own lists, in the order asked; null for one whose category isn't shown (not found).
export class StorefrontProductListsDto extends createZodDto(
  z.object({ lists: z.array(z.object({ page: productPageSchema.nullable() })) }),
) {}

export class PublicProductDetailDto extends createZodDto(
  z.object({
    id: z.string(),
    slug: z.string(),
    name: z.string(),
    description: z.string().nullable(),
    minPrice: z.string().nullable(),
    maxPrice: z.string().nullable(),
    minRegularPrice: z.string().nullable(),
    bestDiscount: z.number(),
    stockState: z.enum(StockState),
    stockUnit: z.enum(StockUnit),
    sharedStock: z.boolean(),
    condition: z.enum(ItemCondition),
    primaryCategoryId: z.string().nullable(),
    categoryIds: z.array(z.string()),
    images: z.array(
      imageViewSchema.extend({
        width: z.number().int().nullable(),
        height: z.number().int().nullable(),
        designId: z.string().nullable(),
      }),
    ),
    video: videoViewSchema.nullable(),
    // STO-09: its first photo, else its video's poster; null with neither.
    cover: imageViewSchema.nullable(),
    options: z.array(
      z.object({
        attributeId: z.string(),
        name: z.string(),
        dataType: z.enum(AttributeDataType),
        unitKind: z.string().nullable(),
        values: z.array(optionValueSchema),
        designs: z.boolean(),
      }),
    ),
    attributes: z.array(
      z.object({
        name: z.string(),
        dataType: z.enum(AttributeDataType),
        unitKind: z.string().nullable(),
        values: z.array(z.string()),
        text: z.string().nullable(),
        number: z.string().nullable(),
        yes: z.boolean().nullable(),
      }),
    ),
    variants: z.array(
      z.object({
        id: z.string(),
        optionIds: z.array(z.string()),
        price: z.string(),
        regularPrice: z.string().nullable(),
        stockState: z.enum(StockState),
        available: z.boolean(),
      }),
    ),
    sizeChart: z
      .object({ rows: z.array(z.array(z.string())).nullable(), image: imageViewSchema.nullable() })
      .nullable(),
    paymentPolicy: z.enum(PaymentPolicy),
    advanceAmount: z.string().nullable(),
    quantityRule: quantityRuleReadSchema.nullable(),
    deliveryZoneIds: z.array(z.string()),
    // MNU-01 (Slice 4.6b): the modifier groups a shopper chooses from.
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
    // ATR-08 (Slice 4.8e): what the shop asks when it is ordered.
    asked: z.array(
      z.object({
        attributeId: z.string(),
        name: z.string(),
        dataType: z.enum(AttributeDataType),
      }),
    ),
    // CMB-06, CMB-09: a combo's saving and "What's inside"; null for an ordinary product.
    combo: z
      .object({
        saving: z.string().nullable(),
        parts: z.array(
          z.object({
            position: z.number(),
            quantity: z.string(),
            productName: z.string(),
            image: imageViewSchema.nullable(),
            choice: z.boolean(),
            variants: z.array(
              z.object({
                variantId: z.string(),
                productName: z.string(),
                label: z.string(),
                image: imageViewSchema.nullable(),
                available: z.boolean(),
              }),
            ),
          }),
        ),
      })
      .nullable(),
  }),
) {}

interface CategoryShape {
  id: string;
  slug: string;
  name: string;
  image: z.infer<typeof imageViewSchema> | null;
  cover: z.infer<typeof imageViewSchema> | null;
  productCount: number;
  children: CategoryShape[];
}

const categorySchema: z.ZodType<CategoryShape> = z.lazy(() =>
  z.object({
    id: z.string(),
    slug: z.string(),
    name: z.string(),
    image: imageViewSchema.nullable(),
    cover: imageViewSchema.nullable(),
    productCount: z.number().int(),
    children: z.array(categorySchema),
  }),
);

export class PublicCategoriesDto extends createZodDto(
  z.object({ categories: z.array(categorySchema) }),
) {}
