import { Inject, Injectable } from '@nestjs/common';
import { phoneShown } from '@lytronix/validators';
import { StaffService } from '../../staff/services/staff.service';
import { TenantService } from '../../tenancy/services/tenant.service';

/** Whether a shop has its WhatsApp, and the number to offer for it while it has none. */
export interface WhatsAppOfferView {
  set: boolean;
  /** The owner's own phone, digits together (01711234567); null once the shop has a WhatsApp, or with no phone. */
  offer: string | null;
}

/**
 * Small-fixes batch 4 (the owner, 2026-12-02): most sellers' WhatsApp is the phone they signed up with, so while a shop
 * has none, Settings and Home offer that number with one tap -- "এই নম্বরেই কি WhatsApp?". Nothing is saved until the
 * seller taps; the save is the shop settings' own. The number offered is the owner's, never a staff member's.
 */
@Injectable()
export class WhatsAppOffer {
  constructor(
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(StaffService) private readonly staff: StaffService,
  ) {}

  /** The shop's offer. A caller that has just read the shop's WhatsApp passes it, so it isn't read twice. */
  async of(tenantId: string, whatsapp?: string | null): Promise<WhatsAppOfferView> {
    const current =
      whatsapp !== undefined
        ? whatsapp
        : ((await this.tenants.runStandalone((tx) => this.tenants.findContactDetails(tx, tenantId)))
            ?.whatsapp ?? null);
    if (current !== null) return { set: true, offer: null };
    const owner = await this.staff.ownerContact(tenantId);
    return { set: false, offer: owner?.phone ? phoneShown(owner.phone) : null };
  }
}
