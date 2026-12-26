import { Inject, Injectable } from '@nestjs/common';
import { TenantState, type OverQuotaSettingsInput } from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { usageCycleEnd } from '../../../common/time';
import { BalanceService } from '../../balance/services/balance.service';
import { OverLimitCharges } from '../../balance/services/over-limit-charges';
import { QuotaLocks } from '../../orders/services/quota-locks';
import type { TenantSummary } from '../../tenancy/types/tenant-summary';
import { TenantService } from '../../tenancy/services/tenant.service';
import type { OverQuotaView } from '../dto/over-quota.dto';

/**
 * OVER-QUOTA-ORDERS-DESIGN OQ-8, OQ-12, OQ-14, OQ-S4: one read for Home's card, the order list's line, Usage and the
 * limit sheets -- and the two switches the seller sets on Usage.
 */
@Injectable()
export class OverQuotaSummary {
  constructor(
    @Inject(QuotaLocks) private readonly quota: QuotaLocks,
    @Inject(OverLimitCharges) private readonly charges: OverLimitCharges,
    @Inject(BalanceService) private readonly balance: BalanceService,
    @Inject(TenantService) private readonly tenants: TenantService,
  ) {}

  async of(shop: TenantSummary, canPay: boolean, now: Date): Promise<OverQuotaView> {
    const [orders, rates, balance, info] = await Promise.all([
      this.quota.figures(shop, now),
      this.charges.rates4(),
      this.balance.current(shop.id),
      this.tenants.runStandalone((tx) => this.tenants.findBillingInfo(tx, shop.id)),
    ]);
    return {
      orders: {
        ...orders,
        cycleEnd:
          orders.trial || shop.state === TenantState.PayAsYouGo ? null : usageCycleEnd(shop, now),
      },
      rates: {
        unlock: rates.unlock,
        product: String(rates.product),
        mb: String(rates.mb),
        seat: String(rates.seat),
      },
      credits: balance.amount,
      autoUnlock: info?.autoUnlockOverQuota ?? false,
      autoPayStorage: info?.autoPayStorage ?? false,
      canPay,
    };
  }

  /** OQ-8, OQ-S4: the switches, as the seller set them; whoever may spend the shop's credits (OQ-15). */
  async set(
    shop: TenantSummary,
    canPay: boolean,
    input: OverQuotaSettingsInput,
    now: Date,
  ): Promise<OverQuotaView> {
    if (!canPay) throw new ApiError('forbidden', 'OrderUnlockOwnerOnly', {});
    await this.tenants.runStandalone((tx) =>
      this.tenants.setOverLimit(tx, shop.id, {
        ...(input.autoUnlock !== undefined ? { autoUnlockOverQuota: input.autoUnlock } : {}),
        ...(input.autoPayStorage !== undefined ? { autoPayStorage: input.autoPayStorage } : {}),
      }),
    );
    return this.of(shop, canPay, now);
  }
}
