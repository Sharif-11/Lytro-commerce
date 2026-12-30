import { z } from 'zod';
import { NAME_MAX_LENGTH, OPERATOR_REASON_MAX_LENGTH } from '../../common/limits';
import {
  SHOP_LINK_TYPED_MAX_LENGTH,
  type ShopLinkCheck,
  type ShopLinkOld,
} from '../../common/shop-link';

// SHOP-LINK-CHANGE-DESIGN §8 (approved by the owner 2026-12-29): the shop link's change. Every box takes a NAME, typed
// the seller's way; the server makes the link from it by the shared rule (readShopLinkName), so a pasted link, an
// email, Bangla and spaces all read alike on every screen.

/** A typed link name: a name, a link, or anything else a seller may paste. */
const typedLinkName = z.string().trim().min(1).max(SHOP_LINK_TYPED_MAX_LENGTH);

// GET /shop/link/check?address= (owner only), and the console's own check: the live verdict as the name is typed.
export const shopLinkCheckQuerySchema = z.object({ address: typedLinkName });
export type ShopLinkCheckQuery = z.infer<typeof shopLinkCheckQuerySchema>;

// PUT /shop/link (owner only): the shop's link becomes the one the typed name makes (or its own old link, taken back).
export const changeShopLinkSchema = z.object({ address: typedLinkName });
export type ChangeShopLinkInput = z.infer<typeof changeShopLinkSchema>;

// SLC-16: the console changes a shop's link by the same rules, with a reason; the seller's wait doesn't apply.
export const operatorShopLinkChangeSchema = z.object({
  address: typedLinkName,
  reason: z.string().trim().min(1).max(OPERATOR_REASON_MAX_LENGTH),
});
export type OperatorShopLinkChangeInput = z.infer<typeof operatorShopLinkChangeSchema>;

// SLC-16, SLC-19: the console renames a shop, the link made from the new name taken along unless `address` is null
// ("Keep the current link").
export const operatorShopRenameSchema = z.object({
  shopName: z.string().trim().min(1).max(NAME_MAX_LENGTH),
  address: typedLinkName.nullable(),
  reason: z.string().trim().min(1).max(OPERATOR_REASON_MAX_LENGTH),
});
export type OperatorShopRenameInput = z.infer<typeof operatorShopRenameSchema>;

/** SLC-16: the console's check also names the shop that holds a taken name. */
export interface OperatorShopLinkCheck extends ShopLinkCheck {
  holder: { shopName: string; slug: string } | null;
}

/** SLC-16: the console's account card: the name and link, the last change, and each old link still working. */
export interface OperatorShopLink {
  shopName: string;
  slug: string;
  /** The newest change: when, and who made it -- the shop's owner, or an operator by their email. */
  lastChange: { at: string; by: 'owner' | 'operator'; operatorEmail: string | null } | null;
  olds: ShopLinkOld[];
  holdDays: number;
  waitDays: number;
}
