import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import { TenantState } from '@lytronix/validators';
import { liveBrandSchema } from '../../../common/dto/brand.dto';
import { imageViewSchema } from '../../../common/dto/media-views.dto';

export const meResponseSchema = z.object({
  subscriber: z.object({ id: z.string() }),
  isOwner: z.boolean(),
  permissions: z.array(z.string()),
  // The signed-in person's own name in the shop the call names; null when unnamed.
  name: z.string().nullable(),
  // TEN-31: how the person signed in -- `staff` on the staff page with the shop's password, else `own`.
  signIn: z.enum(['own', 'staff']),
  // The roles the person holds in the shop the call names; none for the owner.
  roles: z.array(z.string()),
  // TEN-31: the phone a staff sign-in was made with; null for the person's own sign-in.
  phone: z.string().nullable(),
  tenant: z
    .object({
      id: z.string(),
      slug: z.string(),
      shopName: z.string(),
      state: z.enum(TenantState),
      // LIF-24 (decided 2026-10-16): lets the dashboard shell show the narrow suspended-owner view instead
      // of the full nav, now that the owner can actually reach /me while suspended (suspendedOwner: true).
      suspended: z.boolean(),
      planName: z.string().nullable(),
      periodEnd: z.string().nullable(),
      // BIL-17: whether the plan renews itself from the balance.
      autoRenewEnabled: z.boolean(),
      // TEN-16: the shop's logo for the dashboard's navigation; null for its monogram.
      logo: imageViewSchema.nullable(),
      // SB-5: the shop's icon, which the dashboard's browser tab shows; null to make it from the logo.
      icon: imageViewSchema.nullable(),
      // BRN-07: the identity the dashboard applies; null for Lytro's default.
      brand: liveBrandSchema.nullable(),
      // Slice 13: the shop's own domain while it serves (its main address); null for its Lytro address.
      ownDomain: z.string().nullable(),
      // ONBOARDING-FLOW-DESIGN §7.2: whether the shop still shows its seller the sample products in its preview.
      sampleProducts: z.boolean(),
      // PREPAID-PLAN PP-15: the plan charges usage fees (Basic), so booking a courier takes the order fee in credits
      // (the seller app's G-14).
      usageFees: z.boolean(),
      // TRM-12: the term a paid plan runs on; null on a trial or pay-as-you-go.
      billingTerm: z
        .object({ id: z.string(), labelEn: z.string(), labelBn: z.string(), months: z.number() })
        .nullable(),
      // LIF-26: the days of each stage a lapse would take a paid plan through, the ones its lapse keeps once begun;
      // null on a trial, on pay-as-you-go and once locked.
      lapseStages: z
        .object({
          grace: z.number(),
          readOnly: z.number(),
          locked: z.number(),
          archived: z.number(),
        })
        .nullable(),
      // LIF-12, LIF-19: once lapsed, when the shop's business data would be deleted; null otherwise.
      deletesAt: z.string().nullable(),
      // PAYG-FAIR-USE-PLAN: whether fair use is on, the shop's storefront paused until its activation top-up, and the
      // prices the dashboard names (PF-2, PF-3, PF-11, PF-13).
      fairUse: z.object({
        on: z.boolean(),
        paused: z.boolean(),
        activationTopUp: z.number(),
        unlockPhone: z.string(),
        unlockConfirm: z.string(),
        bookingFee: z.string(),
      }),
    })
    .nullable(),
  // OPERATOR-CREATED-SHOPS-PLAN CS-4: a Lytro setup session, for the bar on every screen; null for a person's own.
  setup: z.object({ operator: z.string().nullable(), endsAt: z.string() }).nullable(),
  // TEN-31: every shop the signed-in person may open -- one opens directly, several show the picker.
  shops: z.array(
    z.object({ slug: z.string(), shopName: z.string(), role: z.enum(['owner', 'staff']) }),
  ),
  // LIF-21: no shop open yet, and a deleted one whose balance the next shop takes over (create-shop's note).
  hasDeletedShop: z.boolean(),
  // AUTH-28 (amended 2026-10-31): no shop to open and no verified phone, so a phone comes before create-shop.
  needsPhone: z.boolean(),
  // I18N-01 (Slice 7.3's read): the language the person chose in the shop the call names, which their email and push
  // are written in; null until they choose (then Bangla), and with no shop.
  language: z.enum(['bn', 'en']).nullable(),
  // NTF-06 (Slice 7.3's read): the owner's email bounced or marked Lytro's email as spam, so Lytro stopped emailing it --
  // the dashboard's banner asks them to fix it. Always false for staff, who are never emailed notices.
  emailBounced: z.boolean(),
  // SELLER-APP-PLAN SA-16: the oldest seller app version served, as 1.2.3; an older app shows only its Update screen.
  sellerApp: z.object({ minVersion: z.string() }),
});
export class MeResponseDto extends createZodDto(meResponseSchema) {}

// I18N-01 (Slice 7.3): the language as kept. `kept` is false with no shop open, where there is no row to keep it on;
// the dashboard sends it again once one is.
export const meLanguageResponseSchema = z.object({
  language: z.enum(['bn', 'en']),
  kept: z.boolean(),
});
export class MeLanguageResponseDto extends createZodDto(meLanguageResponseSchema) {}

// SELLER-APP-DESIGN F-36 (the seller app's polish): the name as kept, and how many other sessions ended.
export class MeNameResponseDto extends createZodDto(z.object({ name: z.string() })) {}
export class SignedOutEverywhereDto extends createZodDto(
  z.object({ ended: z.number().int().nonnegative() }),
) {}

// VISIT-COUNTER-PLAN §4: the one-time marker the dashboard's "open the shop" links carry.
export class OpenMarkerResponseDto extends createZodDto(z.object({ marker: z.string() })) {}
