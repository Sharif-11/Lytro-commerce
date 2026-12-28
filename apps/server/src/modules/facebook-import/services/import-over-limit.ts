import { Inject, Injectable } from '@nestjs/common';
import {
  allowanceOf,
  creditsOf,
  limitOf,
  OVER_LIMIT_MB_BYTES,
  rateTimes,
  storageOverMb,
  TenantState,
  type FacebookImportOverLimit,
} from '@lytronix/validators';
import { BalanceService } from '../../balance/services/balance.service';
import { OverLimitCharges } from '../../balance/services/over-limit-charges';
import { fromPaisa, toPaisa } from '../../balance/services/money';
import { ProductService } from '../../catalogue/services/product.service';
import { MediaService } from '../../media/services/media.service';
import { TenantService } from '../../tenancy/services/tenant.service';
import type { TenantSummary } from '../../tenancy/types/tenant-summary';

/**
 * OVER-QUOTA-ORDERS-DESIGN OQ-P3, OQ-P8 and §4 (approved by the owner 2026-12-22): the Facebook import reaches the same
 * sheet as every way of adding a product -- one sheet with the total first ("5টা প্রোডাক্ট · 1,250 ক্রেডিট"), its photos'
 * MB past the storage counted in that one total. Then each product is charged as it is made (FacebookImportRunner), never
 * past the total the seller said yes to, and one the credits can't pay for stays a draft. A trial is offered a plan only
 * (§3a), so it has no total. Reads only.
 */
@Injectable()
export class ImportOverLimit {
  constructor(
    @Inject(ProductService) private readonly products: ProductService,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(OverLimitCharges) private readonly charges: OverLimitCharges,
    @Inject(BalanceService) private readonly balance: BalanceService,
    @Inject(TenantService) private readonly tenants: TenantService,
  ) {}

  /**
   * What bringing in `posts` products with `bytes` of photos and videos would cost past the plan, counted against what
   * the shop holds now and the limits it is held to (with what it keeps past a lowered one, OQ-D11); null when nothing
   * would be past them.
   */
  async quote(
    shop: TenantSummary,
    posts: number,
    bytes: number,
  ): Promise<FacebookImportOverLimit | null> {
    if (shop.state === TenantState.Trial || posts === 0) return null;
    const [held, storage, rates, balance, kept] = await Promise.all([
      this.products.liveCount(shop.id),
      this.media.usage(shop.id),
      this.charges.rates4(),
      this.balance.current(shop.id),
      this.tenants.runStandalone((tx) => this.tenants.keptOverLimit(tx, shop.id)),
    ]);
    const allowance = allowanceOf(limitOf(shop.planLimits, 'products'), kept.products, held);
    const past = allowance === null ? 0 : Math.max(0, posts - Math.max(0, allowance - held));
    const limitMb =
      storage.limitBytes === null ? null : Math.round(storage.limitBytes / OVER_LIMIT_MB_BYTES);
    const storageMb = storageOverMb(storage.usedBytes, bytes, limitMb);
    const product = creditsOf(rateTimes(rates.product, past));
    const stored = creditsOf(rateTimes(rates.mb, storageMb));
    if (product + stored === 0) return null;
    const spendable = toPaisa(balance.amount) - toPaisa(balance.held);
    return {
      limit: past > 0 ? allowance : null,
      products: past,
      product,
      storageMb,
      storage: stored,
      limitMb,
      total: product + stored,
      balance: balance.frozen || spendable < 0n ? 0 : creditsOf(fromPaisa(spendable)),
    };
  }
}
