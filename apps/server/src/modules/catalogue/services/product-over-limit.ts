import { Inject, Injectable } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import {
  creditsOf,
  limitOf,
  OVER_LIMIT_MB_BYTES,
  RateKey,
  rateTimes,
  TenantState,
  UsageMetric,
  withKept,
  type OverLimitAccept,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { OverLimitCharges, trialLimitReached } from '../../balance/services/over-limit-charges';
import { fromPaisa, toPaisa } from '../../balance/services/money';
import { UsageWarnings } from '../../usage-warnings/services/usage-warnings';
import type { ProductStore } from '../ports/catalogue-stores';
import { PRODUCT_STORE } from '../tokens';
import type { CatalogueShop } from '../types/catalogue';

/**
 * What a product's save costs past the plan: the product itself past its products (OQ-P2), and its photos and video
 * kept past the storage (OQ-P8, OQ-P9), with the whole MB and the total in taka.
 */
export interface ProductOverLimitDue {
  /**
   * The products the shop is held to (OQ-D11: with what it keeps past a lowered limit) when this one is past them; null
   * when it fits.
   */
  productsLimit: number | null;
  product: string;
  storage: { mb: number; mediaIds: string[]; amount: string; limitMb: number | null };
  total: string;
}

/**
 * OVER-QUOTA-ORDERS-DESIGN OQ-P1 to OQ-P11 (approved by the owner 2026-12-22): a product saved past the plan's products,
 * or with photos past its storage, is never refused -- it costs credits, all on one sheet and charged once with the
 * save, in its transaction (a save that fails takes its charge with it).
 *
 * - The save without the seller's yes answers `plan_limit_reached` with the sheet's figures (OverLimitPayment).
 * - With it, the charge is worked out again; more than the seller saw is refused (OverLimitAmountChanged), and so is a
 *   charge the credits can't cover (`quota_exceeded`, the top-up leading).
 * - Staff who may not spend the shop's credits are asked to tell the owner (OQ-P6).
 * - The products counted are every one the shop holds, archived too (OQ-P11).
 */
@Injectable()
export class ProductOverLimit {
  constructor(
    @Inject(PRODUCT_STORE) private readonly products: ProductStore,
    @Inject(OverLimitCharges) private readonly charges: OverLimitCharges,
    @Inject(UsageWarnings) private readonly warnings: UsageWarnings,
  ) {}

  /**
   * What this save costs: `adding` one product (a new one, a copy, a quick add) and attaching `mediaIds`. Run under the
   * catalogue lock, so two saves can't both take the last place.
   */
  async dueWithin(
    tx: Transaction,
    shop: CatalogueShop,
    adding: boolean,
    mediaIds: readonly string[],
  ): Promise<ProductOverLimitDue> {
    let productsLimit: number | null = null;
    let product = '0.00';
    if (adding) {
      const limit = limitOf(shop.planLimits, 'products');
      if (limit !== null) {
        const held = await this.products.countHeldProducts(tx, shop.id);
        // LIM-01: the one this makes, warned of with its write.
        await this.warnings.check(tx, {
          tenantId: shop.id,
          metric: UsageMetric.Products,
          used: held + 1,
          limit,
        });
        // OQ-D11: past what the shop keeps from a lowered limit -- never more than it holds, so this one costs.
        const allowance = await this.charges.allowanceWithin(tx, shop.id, 'products', limit, held);
        if (allowance !== null && held >= allowance) {
          productsLimit = allowance;
          product = await this.charges.priceOf({ kind: 'product', productId: '' });
        }
      }
    }
    const due = await this.products.storageDue(tx, shop.id, mediaIds);
    const mb = due.bytes > 0 ? Math.ceil(due.bytes / OVER_LIMIT_MB_BYTES) : 0;
    const storage = {
      mb,
      mediaIds: due.ids,
      amount: mb > 0 ? rateTimes(await this.charges.rate(RateKey.StoragePerMb), mb) : '0.00',
      // OQ-D11: the storage the shop is held to, with what it keeps past a lowered limit (lowered as its files came in).
      limitMb:
        mb > 0
          ? limitOf(
              withKept(shop.planLimits, await this.charges.keptWithin(tx, shop.id)),
              'storage_mb',
            )
          : limitOf(shop.planLimits, 'storage_mb'),
    };
    return {
      productsLimit,
      product,
      storage,
      total: fromPaisa(toPaisa(product) + toPaisa(storage.amount)),
    };
  }

  /**
   * OQ-P1, OQ-P6, OQ-P8: the save goes on only with the seller's yes on the sheet, for at least what it costs now, from
   * someone who may spend the shop's credits, and credits that cover it. Nothing to pay passes.
   */
  async requireWithin(
    tx: Transaction,
    shop: CatalogueShop,
    due: ProductOverLimitDue,
    accept: OverLimitAccept | undefined,
  ): Promise<void> {
    // §3a (the owner, 2026-12-25): a trial is offered a plan only -- never a sheet of credits, and a yes sent anyway is
    // refused too; whoever asks (taking a plan is the owner's).
    if (shop.state === TenantState.Trial && (due.productsLimit !== null || due.storage.mb > 0)) {
      throw due.productsLimit !== null
        ? trialLimitReached('products', due.productsLimit)
        : trialLimitReached('storage', due.storage.limitMb);
    }
    if (toPaisa(due.total) === 0n) return;
    if (shop.canPay === false) {
      throw new ApiError(
        'forbidden',
        due.productsLimit !== null ? 'ProductOverLimitOwnerOnly' : 'StorageOverLimitOwnerOnly',
        { limit: due.productsLimit !== null ? 'products' : 'storage', products: due.productsLimit },
      );
    }
    const held = await this.charges.heldWithin(tx, shop.id);
    const sheet = {
      products: due.productsLimit,
      product: creditsOf(due.product),
      storageMb: due.storage.mb,
      storage: creditsOf(due.storage.amount),
      limitMb: due.storage.limitMb,
      total: creditsOf(due.total),
      balance: creditsOf(held.amount),
    };
    if (!accept) {
      // LIM-01: the refusal names its metric, so it carries what would give the shop room (an upgrade, the add-on) as
      // `suggestions`, as the limit's refusal did before (LimitSuggestionsInterceptor).
      const metric = due.productsLimit !== null ? UsageMetric.Products : UsageMetric.Storage;
      throw new ApiError(
        'plan_limit_reached',
        'OverLimitPayment',
        { metric, ...sheet },
        undefined,
        {
          products: due.productsLimit ?? 0,
        },
      );
    }
    if (accept.credits < sheet.total) {
      throw new ApiError('conflict', 'OverLimitAmountChanged', sheet);
    }
    await this.charges.requireWithin(tx, shop.id, due.total);
  }

  /** OQ-P2, OQ-P8: the charges, once the product exists -- a line for the product, a line for its MB. */
  async chargeWithin(
    tx: Transaction,
    shop: CatalogueShop,
    due: ProductOverLimitDue,
    productId: string,
  ): Promise<void> {
    if (due.productsLimit !== null) {
      await this.charges.chargeWithin(tx, shop.id, { kind: 'product', productId });
    }
    if (due.storage.mb > 0) {
      await this.charges.chargeWithin(tx, shop.id, {
        kind: 'storage',
        mb: due.storage.mb,
        mediaIds: due.storage.mediaIds,
        productId,
      });
      await this.products.markStoragePaid(tx, shop.id, due.storage.mediaIds);
    }
  }
}
