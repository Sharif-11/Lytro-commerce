import { Inject, Injectable } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import {
  heldMbOf,
  keptOnSwitch,
  limitOf,
  OVER_LIMIT_KEYS,
  type KeptOverLimit,
  type OverLimitKey,
  type PlanLimits,
} from '@lytronix/validators';
import { ProductService } from '../../catalogue/services/product.service';
import { MediaService } from '../../media/services/media.service';
import { StaffService } from '../../staff/services/staff.service';
import { TenantService } from '../../tenancy/services/tenant.service';
import { ShopLimitsService } from './shop-limits.service';

/** What a shop holds of each limit that costs past it: products (archived too), whole MB rounded up, seats. */
export type HeldOverLimit = Record<OverLimitKey, number>;

/** The shop's own plan as it holds it now: which plan, its snapshot and what it keeps past it. */
export interface KeptPlan {
  planId: string | null;
  planSnapshot: PlanLimits | null;
  kept: Required<KeptOverLimit>;
}

/**
 * OVER-QUOTA-ORDERS-DESIGN OQ-D11 (answer 11, the owner 2026-12-21: "shops keep what they already have; only new items
 * cost"): the operator lowering a plan's limits makes a newer version of the same plan, which reaches each shop on it
 * when its snapshot is next written -- its renewal, or the operator giving it the plan again (PLN-02). Not a move: the
 * shop keeps what it held past each lowered limit, free, counted when that version reaches it -- products, whole MB and
 * staff seats -- and nothing is deleted or charged then.
 *
 * - **Kept** = what it held within what it could hold free before, past the new limit (`keptOnSwitch`): a shop already
 *   paying for an extra on the old limit keeps paying for it.
 * - **Counted without add-ons**: an add-on's units ride on top of whatever is kept, so an add-on that lapses later frees
 *   nothing extra.
 * - **Never grows; deleting lowers it** (OverLimitCharges.allowanceWithin, at every add): adding again costs.
 * - **Another plan keeps nothing** (the tenant repository's plan assignment).
 */
@Injectable()
export class LoweredLimits {
  constructor(
    @Inject(ShopLimitsService) private readonly shopLimits: ShopLimitsService,
    @Inject(ProductService) private readonly products: ProductService,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(TenantService) private readonly tenants: TenantService,
  ) {}

  /** What the shop holds now of each limit, counted as the limits count them. Reads only. */
  async held(tenantId: string): Promise<HeldOverLimit> {
    const [products, storage, seats] = await Promise.all([
      this.products.liveCount(tenantId),
      this.media.usage(tenantId),
      this.staff.seatsUsed(tenantId),
    ]);
    return { products, storage_mb: heldMbOf(storage.usedBytes), staff: seats };
  }

  /** The shop's own plan as it holds it now. */
  async keptPlan(tenantId: string): Promise<KeptPlan | null> {
    const info = await this.tenants.runStandalone((tx) =>
      this.tenants.findBillingInfo(tx, tenantId),
    );
    return info ? { planId: info.planId, planSnapshot: info.planSnapshot, kept: info.kept } : null;
  }

  /**
   * OQ-D11: what the shop keeps past each of `after`'s limits (a version of its own plan, as the plan holds them) once it
   * lands on it, from its plan `now` and what it holds. Both plans' limits are counted with the shop's overrides laid on
   * and without its add-ons, and so is what it holds (their units taken off).
   */
  async keptOn(
    tenantId: string,
    now: KeptPlan,
    after: PlanLimits | null,
    held: HeldOverLimit,
  ): Promise<Required<KeptOverLimit>> {
    const [before, withAddons, onto] = await Promise.all([
      this.shopLimits.planOf(tenantId, now.planSnapshot),
      this.shopLimits.of(tenantId, now.planSnapshot),
      this.shopLimits.planOf(tenantId, after),
    ]);
    const kept = { products: 0, storage_mb: 0, staff: 0 };
    for (const key of OVER_LIMIT_KEYS) {
      const plan = limitOf(before, key);
      const raised = limitOf(withAddons, key);
      const addonUnits = plan !== null && raised !== null ? Math.max(0, raised - plan) : 0;
      kept[key] = keptOnSwitch(
        plan,
        now.kept[key],
        limitOf(onto, key),
        Math.max(0, held[key] - addonUnits),
      );
    }
    return kept;
  }

  /**
   * OQ-D11: a plan's snapshot written again for the same plan (a renewal, the operator giving it again), in its
   * transaction: what the shop keeps past the version it now has is worked out and written. Another plan keeps nothing,
   * which the plan assignment already wrote.
   */
  async applyWithin(
    tx: Transaction,
    tenantId: string,
    before: { planId: string | null; planLimits: PlanLimits | null },
    after: { planId: string; planLimits: PlanLimits | null },
  ): Promise<void> {
    if (before.planId !== after.planId) return;
    const kept = await this.tenants.keptOverLimit(tx, tenantId);
    const next = await this.keptOn(
      tenantId,
      { planId: before.planId, planSnapshot: before.planLimits, kept },
      after.planLimits,
      await this.held(tenantId),
    );
    if (OVER_LIMIT_KEYS.some((key) => next[key] !== kept[key])) {
      await this.tenants.setKeptOverLimit(tx, tenantId, next);
    }
  }
}
