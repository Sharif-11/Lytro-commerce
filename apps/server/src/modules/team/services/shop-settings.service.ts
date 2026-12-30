import { Inject, Injectable } from '@nestjs/common';
import { EdgePurges } from '../../shared/edge-cache/services/edge-purges';
import type { ContactDetailsRow } from '@lytronix/db';
import {
  ActorType,
  AuditAction,
  AuditResult,
  type ShopSettings,
  type UpdateShopSettingsInput,
} from '@lytronix/validators';
import type { ImageView } from '../../../common/media-links';
import { AuditService } from '../../audit/services/audit.service';
import { ShopDeliveryRateService } from '../../balance/services/shop-delivery-rate.service';
import { ShopStorefrontService } from '../../balance/services/shop-storefront.service';
import { ShopPaymentPolicyService } from '../../catalogue/services/shop-payment-policy.service';
import type { CatalogueActor } from '../../catalogue/types/catalogue';
import { MediaService } from '../../media/services/media.service';
import { StaffService } from '../../staff/services/staff.service';
import { TenantService } from '../../tenancy/services/tenant.service';
import { ApiError } from '../../../common/api-error';
import { ShopLinks } from '../../shop-link/services/shop-links';
import { WhatsAppOffer } from './whatsapp-offer';

/**
 * The shop's settings as shown, with its logo, or null for its monogram (TEN-16), and its icon, or null to make it from
 * the logo (SB-5).
 */
export type ShopSettingsView = ShopSettings & { logo: ImageView | null; icon: ImageView | null };

/** TEN-30/RAT-14/PRD-08/SFT-16: a tenant's own support/contact details, its one per-tenant rate, its default payment
    policy and its storefront switch, set from dashboard settings any time after onboarding -- two different tables
    (`control.tenants`, `tenant.shop_settings`) behind one combined "shop settings" shape. */
@Injectable()
export class ShopSettingsService {
  constructor(
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(ShopDeliveryRateService) private readonly deliveryRate: ShopDeliveryRateService,
    @Inject(ShopPaymentPolicyService) private readonly paymentPolicy: ShopPaymentPolicyService,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(ShopStorefrontService) private readonly storefront: ShopStorefrontService,
    @Inject(EdgePurges) private readonly edge: EdgePurges,
    @Inject(WhatsAppOffer) private readonly whatsappOffer: WhatsAppOffer,
    @Inject(ShopLinks) private readonly links: Pick<ShopLinks, 'change'>,
  ) {}

  async get(tenantId: string): Promise<ShopSettingsView> {
    const contact = await this.tenants.runStandalone(async (tx) => {
      const row = await this.tenants.findContactDetails(tx, tenantId);
      return (
        row ?? {
          shopName: '',
          contactPhone: null,
          contactEmail: null,
          businessAddress: null,
          whatsapp: null,
          messenger: null,
          facebookPage: null,
        }
      );
    });
    const extraDeliveryChargePerKg = await this.deliveryRate.get(tenantId);
    return {
      ...contact,
      whatsappOffer: (await this.whatsappOffer.of(tenantId, contact.whatsapp)).offer,
      extraDeliveryChargePerKg,
      ...(await this.paymentPolicy.get(tenantId)),
      storefrontEnabled: await this.storefront.isOn(tenantId),
      logo: await this.media.logoOf(tenantId),
      icon: await this.media.iconOf(tenantId),
    };
  }

  /** SB-5: the shop's icon becomes one of its ready images, or none to make it from the logo. */
  async setIcon(
    tenantId: string,
    mediaId: string | null,
    actor: CatalogueActor,
  ): Promise<ShopSettingsView> {
    await this.media.setIcon(tenantId, mediaId, actor);
    return this.get(tenantId);
  }

  /** TEN-16: the shop's logo becomes one of its ready images, or none for its monogram. */
  async setLogo(
    tenantId: string,
    mediaId: string | null,
    actor: CatalogueActor,
  ): Promise<ShopSettingsView> {
    await this.media.setLogo(tenantId, mediaId, actor);
    return this.get(tenantId);
  }

  async update(
    tenantId: string,
    actingUserId: string | null,
    input: UpdateShopSettingsInput,
    ip?: string | null,
    subscriberId?: string | null,
  ): Promise<ShopSettingsView> {
    // PRD-08 first: a policy the rule refuses must refuse the whole update, before anything is written.
    const policy =
      input.defaultPaymentPolicy !== undefined || input.defaultAdvanceAmount !== undefined
        ? await this.paymentPolicy.set(tenantId, {
            defaultPaymentPolicy: input.defaultPaymentPolicy,
            defaultAdvanceAmount: input.defaultAdvanceAmount,
          })
        : null;

    // SHOP-LINK-CHANGE-DESIGN SLC-19: a new name taking its link along saves both as one, under the link change's own
    // rules (the owner only, the wait, a free name); refused, nothing of the update is saved.
    let linked = false;
    if (input.address !== undefined) {
      if (actingUserId !== null) throw new ApiError('forbidden', 'ShopLinkOwnerOnly', {});
      await this.links.change(
        tenantId,
        input.address,
        { kind: 'owner', subscriberId: subscriberId ?? null, ip: ip ?? null },
        input.shopName ?? null,
      );
      linked = true;
    }

    const values: Partial<ContactDetailsRow> = {};
    if (input.shopName !== undefined && !linked) values.shopName = input.shopName;
    if ('contactPhone' in input) values.contactPhone = input.contactPhone ?? null;
    if ('contactEmail' in input) values.contactEmail = input.contactEmail ?? null;
    if ('businessAddress' in input) values.businessAddress = input.businessAddress ?? null;
    if ('whatsapp' in input) values.whatsapp = input.whatsapp ?? null;
    if ('messenger' in input) values.messenger = input.messenger ?? null;
    if ('facebookPage' in input) values.facebookPage = input.facebookPage ?? null;

    if (Object.keys(values).length > 0) {
      await this.tenants.runStandalone((tx) =>
        this.tenants.updateContactDetails(tx, tenantId, values),
      );
    }

    const summary: Record<string, unknown> = {
      ...values,
      ...(linked && input.shopName !== undefined ? { shopName: input.shopName } : {}),
      ...(policy ?? {}),
    };
    if (input.extraDeliveryChargePerKg !== undefined) {
      summary.extraDeliveryChargePerKg = await this.deliveryRate.set(
        tenantId,
        input.extraDeliveryChargePerKg,
      );
    }

    if (input.storefrontEnabled !== undefined) {
      summary.storefrontEnabled = await this.storefront.set(tenantId, input.storefrontEnabled);
    }
    // D9-32: the shop's name, contact details, delivery rate, payment policy and storefront switch show on its pages.
    if (Object.keys(summary).length > 0) await this.edge.shopLater(tenantId);

    const actorId = actingUserId ?? (await this.staff.ownerId(tenantId));
    await this.audit.recordStandalone({
      tenantId,
      actorType: ActorType.User,
      actorId,
      action: AuditAction.ShopSettingsUpdated,
      ip: ip ?? null,
      targetType: 'tenant',
      targetId: tenantId,
      result: AuditResult.Success,
      summary,
    });

    return this.get(tenantId);
  }
}
