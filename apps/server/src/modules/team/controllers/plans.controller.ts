import { Controller, Get, Inject, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PlatformSettingKey, RateKey } from '@lytronix/validators';
import { ZodResponse } from 'nestjs-zod';
import { ApiError } from '../../../common/api-error';
import { SkipTenant } from '../../../common/decorators/skip-tenant';
import { ResponseMessage } from '../../../common/decorators/response-message';
import { PlansService } from '../../billing/services/plans.service';
import { BillingTermsService } from '../../billing/services/billing-terms.service';
import { RateService } from '../../balance/services/rate.service';
import { FairUseSwitch } from '../../fair-use/services/fair-use-switch';
import { PlatformSettingsService } from '../../platform-settings/services/platform-settings.service';
import { DEFAULT_TRIAL_DAYS } from '../../tenancy/services/tenant.service';
import type { RateValue } from '../../balance/types/rate';
import type { PlanRecord } from '../../billing/types/plan';
import type { BillingTermRecord } from '../../billing/types/billing-term';
import type { PlanPriceRecord } from '../../billing/types/billing-term';
import {
  BillingTermListDto,
  PaygApiChargeDto,
  PlanDto,
  PlanListDto,
  PlanPriceListDto,
  TrialPlanDto,
} from '../dto/billing-response.dto';
import { RateValueDto } from '../dto/balance-response.dto';

// PLN-10, TRM-02/13, D2-12: platform-wide data, reachable by an anonymous marketing-site visitor and a
// signed-in tenant alike -- no key or session, the same reason sign-up endpoints skip tenant resolution.
@ApiTags('Plans')
@Controller()
@SkipTenant()
export class PlansController {
  constructor(
    @Inject(PlansService) private readonly plans: PlansService,
    @Inject(BillingTermsService) private readonly terms: BillingTermsService,
    @Inject(RateService) private readonly rates: RateService,
    @Inject(FairUseSwitch) private readonly fairUse: FairUseSwitch,
    @Inject(PlatformSettingsService) private readonly settings: PlatformSettingsService,
  ) {}

  @Get('plans')
  @ResponseMessage('PlansListed')
  @ApiOperation({ summary: 'List plans for sale' })
  @ZodResponse({ type: PlanListDto })
  listPlans(): Promise<PlanRecord[]> {
    return this.plans.listForSale();
  }

  // PYG-01, PYG-10: what a shop has on pay-as-you-go -- the plan page's pay-as-you-go card and its switch sheet show
  // these limits beside the plans for sale. Public for the same reason as the list above.
  @Get('plans/pay-as-you-go')
  @ResponseMessage('PayAsYouGoPlanRetrieved')
  @ApiOperation({ summary: 'Get the pay-as-you-go plan, with its limits' })
  @ZodResponse({ type: PlanDto })
  payAsYouGo(): Promise<PlanRecord> {
    return this.plans.findPayAsYouGo();
  }

  // The owner, 2026-12-08 (PREPAID-PLAN, the trial card): what a new shop's free trial gives -- the Trial plan's own limits
  // and how many days it runs (the trial_days setting) -- for lytro.app's ফ্রি ট্রায়াল card. Public like the plans above.
  @Get('plans/trial')
  @ResponseMessage('TrialPlanRetrieved')
  @ApiOperation({ summary: "Get the free trial's limits and length" })
  @ZodResponse({ type: TrialPlanDto })
  async trial(): Promise<{ limits: PlanRecord['limits']; days: number }> {
    const [trial, setting] = await Promise.all([
      this.plans.findTrial(),
      this.settings.current(PlatformSettingKey.TrialDays),
    ]);
    const days = typeof setting?.value === 'number' ? setting.value : DEFAULT_TRIAL_DAYS;
    return { limits: trial.limits, days };
  }

  // PF-14 (the developer docs, 2026-11-25): what a pay-as-you-go shop's own website pays for API requests while fair use
  // is on -- the free successful requests a cycle, then the rate per 1,000 -- for lytro.app/developers' limits. Published
  // prices, so public like the plans and rates. Before the plans/:id/prices route only in reading order; the paths differ.
  @Get('plans/pay-as-you-go/api-charge')
  @ResponseMessage('PaygApiChargeRetrieved')
  @ApiOperation({ summary: 'Get the pay-as-you-go API charge, while fair use is on' })
  @ZodResponse({ type: PaygApiChargeDto })
  async paygApiCharge(): Promise<{
    on: boolean;
    freeRequests: number;
    perThousand: string | null;
  }> {
    const [on, freeRequests, rate] = await Promise.all([
      this.fairUse.isOn(),
      this.fairUse.freeRequests(),
      this.rates.current(RateKey.PaygApiPerThousand),
    ]);
    return { on, freeRequests, perThousand: on ? (rate?.value ?? null) : null };
  }

  @Get('billing-terms')
  @ResponseMessage('BillingTermsListed')
  @ApiOperation({ summary: 'List platform-wide billing terms' })
  @ZodResponse({ type: BillingTermListDto })
  listBillingTerms(): Promise<BillingTermRecord[]> {
    // No tenant context here -- an anonymous/platform-host caller only ever sees platform-wide terms,
    // never one scoped to a specific tenant (TRM-14).
    return this.terms.listVisibleFor(null);
  }

  // D2-12: the marketing site's pricing section and the dashboard's own plan-comparison grid both need a
  // real price per (plan, term) pair to show anything but a bare feature list -- neither `plans` nor
  // `billing-terms` above carries one (price is its own table, `plan_prices`, keyed by that pair). Public,
  // same reasoning as the two routes above; only a for-sale plan's prices are reachable this way, same guard
  // PurchaseService.quote already applies.
  @Get('plans/:id/prices')
  @ResponseMessage('PlanPricesListed')
  @ApiOperation({ summary: "List a for-sale plan's prices across billing terms" })
  @ZodResponse({ type: PlanPriceListDto })
  async listPrices(@Param('id') id: string): Promise<PlanPriceRecord[]> {
    const plan = await this.plans.findById(id);
    if (!plan.forSale) throw new ApiError('not_found', 'PlanNotFound', {});
    return this.terms.listPricesForPlan(id);
  }

  // RAT-01, RAT-06: the platform's current rates, as a shop's balance page shows them (`GET /balance/current-rates`), for
  // the marketing site's pricing: pay-as-you-go's order and product fees and the payment verification fees. They are
  // published prices, so public like the plans above.
  @Get('rates')
  @ResponseMessage('RatesRetrieved')
  @ApiOperation({ summary: 'Get the current platform rates' })
  @ZodResponse({ type: [RateValueDto] })
  listRates(): Promise<RateValue[]> {
    return this.rates.listForShops();
  }
}
