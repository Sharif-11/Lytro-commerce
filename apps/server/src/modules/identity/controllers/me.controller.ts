import { Body, Controller, Get, Inject, Put, Req, Res, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import {
  LAPSED_TENANT_STATES,
  RateKey,
  SampleProductsState,
  TenantState,
} from '@lytronix/validators';
import { RateService } from '../../balance/services/rate.service';
import { storefrontPaused } from '../../fair-use/services/fair-use-rules';
import { FairUseSwitch } from '../../fair-use/services/fair-use-switch';
import { ApiError } from '../../../common/api-error';
import { Dashboard } from '../../../common/decorators/dashboard';
import { ResponseMessage } from '../../../common/decorators/response-message';
import type { HttpResponse } from '../../../common/http';
import { ZodValidationPipe } from '../../../common/pipes/validation.pipe';
import { VisitMarkers } from '../../visits/services/visit-markers';
import { MeLanguageDto } from '../dto/identity.dto';
import {
  MeLanguageResponseDto,
  MeResponseDto,
  OpenMarkerResponseDto,
} from '../dto/me-response.dto';
import { DashboardGuard, type DashboardRequest } from '../guards/dashboard.guard';
import { SessionGuard } from '../guards/session.guard';
import { BillingTermsService } from '../../billing/services/billing-terms.service';
import { LifecycleService, type StageLengths } from '../../billing/services/lifecycle.service';
import type { BillingTermRecord } from '../../billing/types/billing-term';
import { BrandService } from '../../brand/services/brand.service';
import type { LiveBrand } from '../../brand/types/brand';
import { DomainService } from '../../domains/services/domain.service';
import type { ImageView } from '../../../common/media-links';
import { MediaService } from '../../media/services/media.service';
import { MailService } from '../../shared/mail/services/mail.service';
import { StaffService } from '../../staff/services/staff.service';
import { HandoverSteps } from '../services/handover-steps';
import { SellerAppVersion } from '../services/seller-app-version';
import { ShopMemberships, type ShopListing } from '../services/shop-memberships';
import { isStaffSignIn } from '../services/staff-sign-in';
import { TenantService } from '../../tenancy/services/tenant.service';
import type { TenantSummary } from '../../tenancy/types/tenant-summary';

export interface MeResponse {
  subscriber: { id: string };
  /** `session.userId === null` (PermissionGuard's own test) — the owner implicitly holds every permission,
      so the frontend should treat this as "show everything" rather than checking `permissions` at all. */
  isOwner: boolean;
  /** Only meaningful when `isOwner` is false — the permission strings this signed-in staff member holds
      right now (STF-10/11), for client-side nav filtering (D32). Always `[]` for the owner. */
  permissions: string[];
  /** The signed-in person's own name in the shop the call names, for the header's initial; null when unnamed. */
  name: string | null;
  /**
   * TEN-31, AUTH-31: `staff` for a sign-in made on the staff page with the password the shop set, which never changes
   * the person's own account (KNOWN-GAPS §96); `own` for the person's own phone, email, password, Google or Facebook.
   */
  signIn: 'own' | 'staff';
  /** The names of the roles the person holds in the shop the call names, for the Menu's card; none for the owner. */
  roles: string[];
  /**
   * TEN-31: the phone a staff sign-in was made with, the one thing its Account shows of it; null for the person's own
   * sign-in, whose own ways in are `/me/identities`.
   */
  phone: string | null;
  tenant:
    | ({
        id: string;
        slug: string;
        shopName: string;
        state: TenantSummary['state'];
        suspended: boolean;
        planName: string | null;
        periodEnd: string | null;
        /** BIL-17: the plan page's auto-renew switch reads its state here. */
        autoRenewEnabled: boolean;
        /** TEN-16: the shop's logo, which the dashboard's navigation shows; null for its monogram. */
        logo: ImageView | null;
        /** SB-5: the shop's icon, which the dashboard's browser tab shows; null to make it from the logo. */
        icon: ImageView | null;
        /** BRN-07: the shop's own identity, which the dashboard applies; null for Lytro's default. */
        brand: LiveBrand | null;
        /** Slice 13: the shop's own domain while it serves, its main address then; null for its Lytro address. */
        ownDomain: string | null;
        /** ONBOARDING-FLOW-DESIGN §7.2: the shop still shows its seller the sample products. */
        sampleProducts: boolean;
        /** PREPAID-PLAN PP-15: the plan charges usage fees, so a booking takes the order fee (G-14). */
        usageFees: boolean;
        /** PAYG-FAIR-USE-PLAN: fair use's switch, the shop's pause, and the prices the dashboard names. */
        fairUse: ShopFairUse;
      } & ShopStanding)
    | null;
  shops: ShopListing[];
  /** CS-4: the setup session's operator and when it ends; null for a person's own session. */
  setup: { operator: string | null; endsAt: string } | null;
  /** LIF-21: the person has no shop open yet and owns a deleted one, whose balance the new shop takes over -- for
      create-shop's note. False whenever a shop is open, and for staff. */
  hasDeletedShop: boolean;
  /** AUTH-28 (amended 2026-10-31): no shop to open and no verified phone, so a phone comes before create-shop. False
      for staff, whose own sign-in opens no shop. */
  needsPhone: boolean;
  /** I18N-01 (Slice 7.3's read): the language the person chose in this shop; null until chosen, and with no shop. */
  language: 'bn' | 'en' | null;
  /** NTF-06 (Slice 7.3's read): Lytro stopped emailing the owner's address, for the dashboard's banner. */
  emailBounced: boolean;
  /**
   * SELLER-APP-PLAN SA-16: the oldest seller app version the server still serves, as 1.2.3. The app asks /me at start, and
   * an older copy shows only its Update screen. The web dashboard reads nothing here.
   */
  sellerApp: { minVersion: string };
}

/** PAYG-FAIR-USE-PLAN: fair use as the dashboard reads it. */
interface ShopFairUse {
  on: boolean;
  paused: boolean;
  activationTopUp: number;
  unlockPhone: string;
  unlockConfirm: string;
  bookingFee: string;
}

/**
 * TRM-12, LIF-12, LIF-26: where a paid shop stands -- the term its plan runs on (the plan card's "Starter · monthly", and
 * the term the plan page opens on), the days of each stage a lapse would take it through (the stop sheet's dated
 * steps) and, once lapsed, when its business data would be deleted (the Renew page).
 */
export interface ShopStanding {
  billingTerm: { id: string; labelEn: string; labelBn: string; months: number } | null;
  lapseStages: StageLengths | null;
  deletesAt: string | null;
}

// LIF-04: a paid plan's states with a lapse's dated steps still ahead of them; a locked shop has only the Renew page.
const STEPS_AHEAD: readonly TenantState[] = [
  TenantState.Active,
  TenantState.Grace,
  TenantState.ReadOnly,
];

// The dashboard shell's account summary.
// LIF-24 (decided 2026-10-16): also carries `suspendedOwner: true` -- the owner needs /me to succeed while
// suspended so the dashboard shell can render the narrow suspended view instead of a dead end.
@ApiTags('Me')
@Controller('me')
@Dashboard({ lapsed: true, suspendedOwner: true, withoutShop: true })
@UseGuards(SessionGuard, DashboardGuard)
export class MeController {
  constructor(
    @Inject(HandoverSteps) private readonly handover: HandoverSteps,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(ShopMemberships) private readonly memberships: ShopMemberships,
    @Inject(BrandService) private readonly brand: BrandService,
    @Inject(DomainService) private readonly domains: DomainService,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(BillingTermsService) private readonly terms: BillingTermsService,
    @Inject(LifecycleService) private readonly lifecycle: LifecycleService,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(FairUseSwitch) private readonly fairUse: FairUseSwitch,
    @Inject(RateService) private readonly rates: RateService,
    @Inject(VisitMarkers) private readonly markers: VisitMarkers,
    @Inject(SellerAppVersion) private readonly sellerApp: SellerAppVersion,
  ) {}

  @Get()
  @ResponseMessage('ProfileRetrieved')
  @ApiOperation({ summary: 'Get the signed-in account and tenant summary' })
  @ZodResponse({ type: MeResponseDto })
  async get(
    @Req() request: DashboardRequest,
    @Res({ passthrough: true }) response: HttpResponse,
  ): Promise<MeResponse> {
    const tenant = request.tenant ?? null;
    const userId = request.session?.userId ?? null;
    const isOwner = userId === null;
    const permissions =
      isOwner || tenant === null ? [] : ((await this.staff.permissionsOf(tenant, userId)) ?? []);
    const signedIn = request.signedIn ?? request.session;
    const shops = signedIn ? await this.memberships.list(signedIn) : [];
    // VISIT-COUNTER-PLAN §4: the browser's markers, so the seller's own visits to their shops aren't counted, nor
    // Lytro's while it sets a shop up; set again each time the dashboard loads.
    if (signedIn) {
      const marks = [this.markers.memberCookie(await this.memberships.tenantIdsOf(signedIn))];
      if (signedIn.setupOperatorId != null) marks.push(this.markers.teamCookie());
      response.setHeader('Set-Cookie', marks);
    }
    const brand = tenant === null ? null : await this.brand.live(tenant.id);
    const logo = tenant === null ? null : await this.media.logoOf(tenant.id);
    const icon = tenant === null ? null : await this.media.iconOf(tenant.id);
    const person =
      tenant === null ? { name: null, phone: null } : await this.staff.personOf(tenant, userId);
    const staffSignIn = signedIn ? isStaffSignIn(signedIn) : false;
    const roles = tenant === null ? [] : await this.staff.roleNamesOf(tenant, userId);
    const subscriberId = request.session?.subscriberId ?? null;
    const hasDeletedShop =
      tenant === null && isOwner && subscriberId !== null
        ? await this.tenants.hasDeletedShop(subscriberId)
        : false;
    // AUTH-28 as amended 2026-12-03 (TENANT-DASHBOARD-DESIGN §7.35): no account is sent to give a phone before its
    // shop any more. The field stays, always false, for the dashboards and the seller app already reading it.
    const needsPhone = false;
    return {
      subscriber: { id: request.session?.subscriberId ?? '' },
      isOwner,
      permissions,
      name: person.name,
      signIn: staffSignIn ? 'staff' : 'own',
      roles,
      phone: staffSignIn ? person.phone : null,
      tenant:
        tenant === null
          ? null
          : {
              id: tenant.id,
              slug: tenant.slug,
              shopName: tenant.shopName,
              state: tenant.state,
              suspended: tenant.suspendedAt !== null,
              planName: tenant.planName,
              periodEnd: tenant.periodEnd?.toISOString() ?? null,
              autoRenewEnabled: tenant.autoRenewEnabled,
              logo,
              icon,
              brand,
              ownDomain: await this.domains.servingHost(tenant.id),
              // ONBOARDING-FLOW-DESIGN §7.2: the samples card and শপটা দেখুন's preview, while the samples show.
              sampleProducts: tenant.sampleProducts === SampleProductsState.Shown,
              usageFees: tenant.usageFees,
              fairUse: await this.fairUseOf(tenant),
              ...(await this.standingOf(tenant)),
            },
      shops,
      setup:
        signedIn?.setupOperatorId != null
          ? {
              operator: await this.handover.operatorOf(signedIn),
              endsAt: signedIn.expiresAt.toISOString(),
            }
          : null,
      hasDeletedShop,
      needsPhone,
      language: tenant === null ? null : await this.staff.languageOf(tenant, userId),
      emailBounced: tenant !== null && isOwner ? await this.ownerEmailStopped(tenant.id) : false,
      sellerApp: { minVersion: await this.sellerApp.lowest() },
    };
  }

  // VISIT-COUNTER-PLAN §4: the dashboard's links that open the shop carry this, so a shop's own domain -- which the
  // parent-domain marker doesn't reach -- doesn't count the seller's visit. Good for 10 minutes; the links ask again.
  @Get('open-marker')
  @ResponseMessage('ProfileRetrieved')
  @ApiOperation({
    summary:
      "A one-time marker for the dashboard's links that open the shop (VISIT-COUNTER-PLAN §4)",
  })
  @ZodResponse({ type: OpenMarkerResponseDto })
  openMarker(@Req() request: DashboardRequest): { marker: string } {
    const tenant = request.tenant ?? null;
    if (tenant === null) throw new ApiError('not_found', 'ShopNotFound', {});
    const setup = (request.signedIn ?? request.session)?.setupOperatorId != null;
    return { marker: this.markers.openMarker(setup ? 'team' : 'member', tenant.id, new Date()) };
  }

  // I18N-01 (Slice 7.3's read, agreed 2026-11-07): the dashboard tells the server the language the person chose, so the
  // email and push sent while they aren't looking are in it.
  @Put('language')
  @ResponseMessage('LanguageSaved')
  @ApiOperation({
    summary:
      'Keep the language the signed-in person chose, which their email and push are written in',
  })
  @ZodResponse({ type: MeLanguageResponseDto })
  async setLanguage(
    @Req() request: DashboardRequest,
    @Body(new ZodValidationPipe(MeLanguageDto.schema)) body: MeLanguageDto,
  ): Promise<{ language: 'bn' | 'en'; kept: boolean }> {
    const tenant = request.tenant ?? null;
    if (tenant === null) return { language: body.language, kept: false };
    const userId = request.session?.userId ?? null;
    const kept = await this.staff.setLanguage(tenant, userId, body.language);
    return { language: body.language, kept };
  }

  /**
   * PAYG-FAIR-USE-PLAN (PF-2, PF-3, PF-11, PF-13): whether fair use is on, whether the shop's storefront is paused until
   * its activation top-up, and the prices the dashboard names -- ৳7, ৳3, ৳10.
   */
  private async fairUseOf(tenant: TenantSummary): Promise<ShopFairUse> {
    const on = await this.fairUse.isOn();
    const info =
      on && tenant.state === TenantState.PayAsYouGo
        ? await this.tenants.runStandalone((tx) => this.tenants.findBillingInfo(tx, tenant.id))
        : null;
    const rate = async (key: RateKey): Promise<string> =>
      (await this.rates.current(key))?.value ?? '0';
    return {
      on,
      paused: storefrontPaused(on, {
        state: tenant.state,
        storefrontActivatedAt: info === null ? new Date(0) : info.storefrontActivatedAt,
      }),
      activationTopUp: await this.fairUse.activationTopUp(),
      unlockPhone: await rate(RateKey.PaygUnlockPhone),
      unlockConfirm: await rate(RateKey.PaygUnlockConfirm),
      bookingFee: await rate(RateKey.PaygBookingFee),
    };
  }

  /** NTF-06: whether Lytro has stopped emailing the owner's address. */
  private async ownerEmailStopped(tenantId: string): Promise<boolean> {
    const owner = await this.staff.ownerContact(tenantId);
    return owner?.email ? this.mail.isSuppressed(owner.email) : false;
  }

  /**
   * The term a paid plan runs on (none on a trial or pay-as-you-go), the stages its lapse would follow while some are
   * still ahead, and a lapsed shop's deletion date.
   */
  private async standingOf(tenant: TenantSummary): Promise<ShopStanding> {
    const paid = tenant.state !== TenantState.Trial && tenant.state !== TenantState.PayAsYouGo;
    const info = paid
      ? await this.tenants.runStandalone((tx) => this.tenants.findBillingInfo(tx, tenant.id))
      : null;
    const term = info?.billingTermId ? await this.termOf(info.billingTermId) : null;
    const deletesAt = LAPSED_TENANT_STATES.includes(tenant.state)
      ? await this.lifecycle.deletionDateOf(tenant.id)
      : null;
    return {
      billingTerm: term
        ? { id: term.id, labelEn: term.labelEn, labelBn: term.labelBn, months: term.months }
        : null,
      lapseStages: STEPS_AHEAD.includes(tenant.state)
        ? await this.lifecycle.lapseStagesOf(tenant.id)
        : null,
      deletesAt: deletesAt?.toISOString() ?? null,
    };
  }

  /** The term by its id; none when it has since been deleted. */
  private async termOf(id: string): Promise<BillingTermRecord | null> {
    try {
      return await this.terms.findById(id);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'not_found') return null;
      throw error;
    }
  }
}
