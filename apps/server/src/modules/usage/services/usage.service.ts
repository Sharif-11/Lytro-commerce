import { Inject, Injectable } from '@nestjs/common';
import {
  AddonKind,
  heldLimitsOf,
  heldMbOf,
  PackAutoBuyState,
  TenantState,
  UsageMetric,
} from '@lytronix/validators';
import { usageCycleEnd, usageCycleStart } from '../../../common/time';
import {
  allowanceOf,
  NO_PACKS,
  packTaken,
  USAGE_WARNINGS,
  type CyclePacks,
} from '../../../common/usage-warnings';
import { AddressReads, type AddressReadFigures } from '../../address-reads/services/address-reads';
import { AddonPurchaseService } from '../../billing/services/addon-purchase.service';
import type { AddonOffer } from '../../billing/types/addon';
import { ProductService } from '../../catalogue/services/product.service';
import { MediaService } from '../../media/services/media.service';
import { RequestQuota } from '../../public-api/services/request-quota';
import { EssentialSmsUsageService } from '../../sms-usage/services/essential-sms-usage.service';
import { StaffService } from '../../staff/services/staff.service';
import { TenantService } from '../../tenancy/services/tenant.service';
import { HandlingQuota } from '../../orders/services/handling-quota';
import { QuotaLocks } from '../../orders/services/quota-locks';
import type { TenantSummary } from '../../tenancy/types/tenant-summary';
import { UsageSettings } from '../../usage-warnings/services/usage-settings';
import type { PayPerUse, ShopUsage, UsageFigure, UsagePack } from '../types/usage';
import { metricLimit, SERVING_METRICS } from './metric-limits';
import { runOutDate } from './pace';
import { UsageSuggestions } from './usage-suggestions';

// LIM-01: the shares a figure's banner shows, its limit the last.
const BANNER_SHARES = [...USAGE_WARNINGS, 100] as const;

/** LIM-01: the highest share a figure has reached, or its stop past the grace; null below half or when unlimited. */
function levelOf(figure: Omit<UsageFigure, 'level'>): UsageFigure['level'] {
  if (figure.limit === null || figure.limit === 0) return null;
  if (figure.stopAt !== null && figure.used >= figure.stopAt) return 'stopped';
  const limit = figure.limit;
  return BANNER_SHARES.filter((share) => figure.used * 100 >= limit * share).pop() ?? null;
}

/** RTE-11: the pack for sale that tops up this limit, and its price -- or null when the shop cannot buy one. */
function packOffer(offers: readonly AddonOffer[], limitKey: string): UsagePack['offer'] {
  const offer = offers.find(
    ({ addon, price }) =>
      addon.kind === AddonKind.Pack && addon.limitKey === limitKey && price !== null,
  );
  return offer?.price != null
    ? {
        addonId: offer.addon.id,
        name: offer.addon.labelEn,
        nameBn: offer.addon.labelBn,
        price: offer.price,
      }
    : null;
}

/**
 * LIM-01, LIM-02, PLN-19: every metric the platform counts today, against the shop's own limits -- its snapshot with
 * its overrides, the same ones every check reads -- with how near each is, and what would give the shop room. Orders
 * handled joined with Phase 4 Slice 4.3; payment sessions join with Phase 5.
 */
@Injectable()
export class UsageService {
  constructor(
    @Inject(ProductService) private readonly products: ProductService,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(RequestQuota) private readonly requests: RequestQuota,
    @Inject(EssentialSmsUsageService) private readonly sms: EssentialSmsUsageService,
    @Inject(UsageSettings) private readonly settings: UsageSettings,
    @Inject(UsageSuggestions) private readonly suggestions: UsageSuggestions,
    @Inject(AddonPurchaseService) private readonly addons: AddonPurchaseService,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(HandlingQuota) private readonly handling: HandlingQuota,
    @Inject(QuotaLocks) private readonly quota: QuotaLocks,
    @Inject(AddressReads) private readonly reads: AddressReads,
  ) {}

  async usage(tenant: TenantSummary, now: Date): Promise<ShopUsage> {
    const cycleStart = usageCycleStart(tenant, now);
    const [
      products,
      seats,
      storage,
      requests,
      requestDays,
      requestPacks,
      sms,
      fastSpend,
      grace,
      handled,
      received,
    ] = await Promise.all([
      this.products.liveCount(tenant.id),
      this.staff.seatsUsed(tenant.id),
      this.media.usage(tenant.id),
      this.requests.used(tenant.id, cycleStart, now),
      this.requests.days(tenant.id, cycleStart),
      this.requests.packsOf(tenant.id, cycleStart),
      this.sms.currentUsage(tenant.id, now),
      this.requests.fastSpendAlertedAt(tenant.id, cycleStart),
      this.settings.gracePercent(),
      this.handling.counts(tenant, now),
      this.quota.figures(tenant, now),
    ]);
    const [offers, billing, reads] = await Promise.all([
      this.addons.offers(tenant.id),
      this.tenants.runStandalone((tx) => this.tenants.findBillingInfo(tx, tenant.id)),
      this.reads.figures(tenant.id, cycleStart),
    ]);
    const cycleEnd = usageCycleEnd(tenant, now);
    // OQ-D11: products, storage and seats against what the shop is held to -- with what it keeps past a limit the
    // operator lowered, never more than it holds.
    const limits = billing
      ? heldLimitsOf(tenant.planLimits, billing.kept, {
          products,
          storage_mb: heldMbOf(storage.usedBytes),
          staff: seats,
        })
      : tenant.planLimits;
    const figure = (
      metric: UsageMetric,
      used: number,
      unit: UsageFigure['unit'],
      perCycle: boolean,
      packs: CyclePacks | null = null,
    ): UsageFigure => {
      const own = metricLimit(limits, metric);
      const allowance = allowanceOf(own, packs ?? NO_PACKS);
      const serving = SERVING_METRICS.has(metric);
      // LIM-01 (Slice 11.5c): the email's own figure, while the allowance is not used up yet and runs out in the cycle.
      const runsOut =
        serving && allowance !== null && used < allowance
          ? runOutDate(used, allowance, cycleStart, now)
          : null;
      const counted = {
        metric,
        used,
        limit: allowance,
        unit,
        perCycle,
        packLeft: packs ? packs.available - packTaken(used, own, packs) : null,
        // RTE-03: the grace after the allowance is a share of the shop's own limit.
        stopAt:
          serving && own !== null && allowance !== null ? allowance + (own * grace) / 100 : null,
        runsOutAt: runsOut !== null && runsOut < cycleEnd ? runsOut : null,
      };
      return { ...counted, level: levelOf(counted) };
    };
    const metrics: UsageFigure[] = [
      figure(UsageMetric.Products, products, 'count', false),
      figure(UsageMetric.Seats, seats, 'count', false),
      figure(UsageMetric.Storage, storage.usedBytes, 'bytes', false),
      figure(UsageMetric.Requests, requests, 'count', true, requestPacks.packs),
    ];
    const packs: UsagePack[] = [
      {
        metric: UsageMetric.Requests,
        offer: packOffer(offers, 'requests_monthly'),
        autoBuy: billing?.autoBuyRequests ?? false,
        autoPacks: requestPacks.autoPacks,
        autoBuyFailed: requestPacks.autoBuyState === PackAutoBuyState.Failed,
      },
    ];
    // OVER-QUOTA-ORDERS-DESIGN OQ-14: orders received through Lytro -- a trial's in its whole life, a plan's this period --
    // against the quota; pay-as-you-go keeps QTA's handled orders and today's.
    if (tenant.state === TenantState.PayAsYouGo) {
      metrics.push(figure(UsageMetric.OrdersMonthly, handled.period, 'count', true));
      if (limits?.orders_handled_daily !== undefined) {
        metrics.push(figure(UsageMetric.OrdersDaily, handled.today, 'count', false));
      }
    } else if (received.trial) {
      metrics.push(figure(UsageMetric.OrdersTotal, received.received, 'count', false));
    } else {
      metrics.push(figure(UsageMetric.OrdersMonthly, received.received, 'count', true));
    }
    // TRL-03, AUTH-21: a trial's free SMS is a total, a paid plan's a monthly allowance -- whichever the limits set.
    const total = limits?.essential_sms_total !== undefined;
    if (total) metrics.push(figure(UsageMetric.EssentialSmsTotal, sms.total, 'count', false));
    if (!total || limits.essential_sms_monthly !== undefined) {
      metrics.push(figure(UsageMetric.EssentialSmsMonthly, sms.monthly, 'count', true));
    }
    return {
      cycleStart,
      cycleEnd,
      metrics,
      requestDays,
      suggestions: await this.suggestions.for(tenant, metrics, offers, now),
      fastSpendAlertedAt: fastSpend,
      packs,
      payPerUse: [payPerUseOf(reads)],
    };
  }
}

/** PLN-20 (Slice 7.7): the reads allowances pooled -- a shop rarely holds two -- ending with the soonest. */
function payPerUseOf(reads: AddressReadFigures): PayPerUse {
  const [soonest] = reads.allowances;
  return {
    key: 'address_reads',
    rate: reads.rate,
    allowance: soonest
      ? {
          used: reads.allowances.reduce((sum, each) => sum + each.used, 0),
          total: reads.allowances.reduce((sum, each) => sum + each.total, 0),
          left: reads.allowances.reduce((sum, each) => sum + each.left, 0),
          endsAt: soonest.endsAt,
        }
      : null,
    outsideAllowance: reads.outsideAllowance,
  };
}
