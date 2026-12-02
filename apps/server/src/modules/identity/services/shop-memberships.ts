import { Inject, Injectable } from '@nestjs/common';
import type { StaffShop } from '../../staff/ports/staff-store';
import { StaffService } from '../../staff/services/staff.service';
import { TenantSummaries } from '../../tenancy/services/tenant-summaries.service';
import type { TenantSummary } from '../../tenancy/types/tenant-summary';
import type { SignupGateway } from '../ports/signup-gateway';
import type { SessionRecord } from '../ports/session-store';
import { SIGNUP_GATEWAY } from '../tokens';
import { isStaffSignIn } from './staff-sign-in';

/** A shop the signed-in person may work on, and who they act as there: the owner, or their staff row. */
export interface ShopMembership {
  tenant: TenantSummary;
  /** Null when the person acts as the shop's owner; otherwise their staff row in that shop. */
  userId: string | null;
}

/**
 * TEN-31: whether a session belongs to a shop, and as whom -- the one rule the dashboard's guard and the seller's shop
 * preview (ONBOARDING-FLOW-DESIGN §7.2) both apply. `staffShop` is the person's staff row, read only when the
 * session is their own sign-in to a shop they don't own.
 */
/** Whether working out a session's place in a shop needs the person's staff row: their own sign-in, not the owner's. */
export function needsStaffRow(
  session: Pick<SessionRecord, 'userId' | 'subscriberId'>,
  tenant: Pick<TenantSummary, 'ownerSubscriberId'>,
): boolean {
  return !isStaffSignIn(session) && tenant.ownerSubscriberId !== session.subscriberId;
}

export function membershipIn(
  session: Pick<SessionRecord, 'userId' | 'tenantId' | 'subscriberId'>,
  tenant: TenantSummary,
  staffShop: StaffShop | null,
): ShopMembership | null {
  if (isStaffSignIn(session)) {
    return tenant.id === session.tenantId ? { tenant, userId: session.userId } : null;
  }
  // A deleted shop is still its owner's: its invoices and frozen balance stay readable (BIL-13, BAL-18), and the
  // dashboard guard keeps it to those lapsed routes. The picker leaves it out, so the owner opens a new shop (LIF-21).
  if (tenant.ownerSubscriberId === session.subscriberId) return { tenant, userId: null };
  // An inactive staff row opens nothing (STF-05).
  return staffShop?.active === true && staffShop.tenantId === tenant.id
    ? { tenant, userId: staffShop.userId }
    : null;
}

/** One entry of the shop picker (TEN-31). */
export interface ShopListing {
  slug: string;
  shopName: string;
  role: 'owner' | 'staff';
}

/**
 * TEN-31: which shops a signed-in person belongs to. The dashboard names a shop on every request (SHOP_HEADER); this
 * decides whether the person may open it and who they act as. A sign-in with the person's own credentials (code,
 * password, Google, Facebook) covers every shop they own or work in. A staff sign-in, with the password a shop's owner
 * set for them (STF-01, STF-13), covers only that shop: the owner knows that password, so it never opens a shop the
 * staff member owns. A shop the person doesn't belong to is treated exactly like a shop that doesn't exist.
 */
@Injectable()
export class ShopMemberships {
  constructor(
    @Inject(TenantSummaries) private readonly summaries: TenantSummaries,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(SIGNUP_GATEWAY)
    private readonly gateway: Pick<SignupGateway, 'run' | 'findOwnedTenant'>,
  ) {}

  /** The shop a dashboard page names, if the person belongs to it. */
  async ofSlug(session: SessionRecord, slug: string): Promise<ShopMembership | null> {
    const tenant = await this.summaries.findBySlug(slug);
    return tenant ? this.check(session, tenant) : null;
  }

  /** The shop of a request that names none (the steps right after sign-up): the one the session started on. */
  async ofSession(session: SessionRecord): Promise<ShopMembership | null> {
    if (session.tenantId === null) return null;
    const tenant = await this.summaries.findById(session.tenantId);
    return tenant ? this.check(session, tenant) : null;
  }

  /** Every shop the person may open, for the shop picker: their own first, then the one they work in. */
  async list(session: SessionRecord): Promise<ShopListing[]> {
    return (await this.shopsOf(session)).map(({ tenant, role }) => this.listing(tenant, role));
  }

  /** VISIT-COUNTER-PLAN §4: the shops the person belongs to, by ID, for the browser's member marker. */
  async tenantIdsOf(session: SessionRecord): Promise<string[]> {
    return (await this.shopsOf(session)).map(({ tenant }) => tenant.id);
  }

  private async shopsOf(
    session: SessionRecord,
  ): Promise<{ tenant: TenantSummary; role: ShopListing['role'] }[]> {
    if (isStaffSignIn(session)) {
      const tenant = session.tenantId ? await this.summaries.findById(session.tenantId) : null;
      return tenant ? [{ tenant, role: 'staff' }] : [];
    }
    const owned = await this.gateway.run((tx) =>
      this.gateway.findOwnedTenant(tx, session.subscriberId),
    );
    const staffShop = await this.staff.staffShopOf(session.subscriberId);
    const shops: { tenant: TenantSummary; role: ShopListing['role'] }[] = [];
    const ownedSummary = owned ? await this.summaries.findById(owned.id) : null;
    if (ownedSummary) shops.push({ tenant: ownedSummary, role: 'owner' });
    const staffSummary = staffShop?.active
      ? await this.summaries.findById(staffShop.tenantId)
      : null;
    if (staffSummary) shops.push({ tenant: staffSummary, role: 'staff' });
    return shops;
  }

  private async check(
    session: SessionRecord,
    tenant: TenantSummary,
  ): Promise<ShopMembership | null> {
    const staffShop = needsStaffRow(session, tenant)
      ? await this.staff.staffShopOf(session.subscriberId)
      : null;
    return membershipIn(session, tenant, staffShop);
  }

  private listing(tenant: TenantSummary, role: ShopListing['role']): ShopListing {
    return { slug: tenant.slug, shopName: tenant.shopName, role };
  }
}
