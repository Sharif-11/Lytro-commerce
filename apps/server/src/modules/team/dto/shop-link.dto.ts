import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  calendarDayField,
  changeShopLinkSchema,
  operatorShopLinkChangeSchema,
  operatorShopRenameSchema,
  SHOP_LINK_STATES,
  shopLinkCheckQuerySchema,
  SLUG_MAX_LENGTH,
} from '@lytronix/validators';

// SHOP-LINK-CHANGE-DESIGN §8: the link's routes, each request shape written once in @lytronix/validators, each answer
// here (ShopLinkView, ShopLinkCheck and the console's own).
export class ShopLinkCheckQueryDto extends createZodDto(shopLinkCheckQuerySchema) {}
export class ChangeShopLinkDto extends createZodDto(changeShopLinkSchema) {}
export class OperatorShopLinkChangeDto extends createZodDto(operatorShopLinkChangeSchema) {}
export class OperatorShopRenameDto extends createZodDto(operatorShopRenameSchema) {}

const oldLinkSchema = z.object({
  slug: z.string().max(SLUG_MAX_LENGTH),
  lastDay: calendarDayField,
});

const shopLinkCheckSchema = z.object({
  state: z.enum(SHOP_LINK_STATES),
  slug: z.string().max(SLUG_MAX_LENGTH).nullable(),
  suggestion: z.string().max(SLUG_MAX_LENGTH).nullable(),
});

export class ShopLinkCheckDto extends createZodDto(shopLinkCheckSchema) {}

export class ShopLinkViewDto extends createZodDto(
  z.object({
    slug: z.string().max(SLUG_MAX_LENGTH),
    owner: z.boolean(),
    nextChangeOn: calendarDayField.nullable(),
    olds: z.array(oldLinkSchema),
    holdDays: z.number().int(),
    waitDays: z.number().int(),
  }),
) {}

export class OperatorShopLinkCheckDto extends createZodDto(
  shopLinkCheckSchema.extend({
    holder: z.object({ shopName: z.string(), slug: z.string() }).nullable(),
  }),
) {}

export class OperatorShopLinkDto extends createZodDto(
  z.object({
    shopName: z.string(),
    slug: z.string().max(SLUG_MAX_LENGTH),
    lastChange: z
      .object({
        at: z.string(),
        by: z.enum(['owner', 'operator']),
        operatorEmail: z.string().nullable(),
      })
      .nullable(),
    olds: z.array(oldLinkSchema),
    holdDays: z.number().int(),
    waitDays: z.number().int(),
  }),
) {}
