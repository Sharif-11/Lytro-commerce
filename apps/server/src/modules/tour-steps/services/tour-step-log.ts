import { Inject, Injectable } from '@nestjs/common';
import type { TourChoice, TourStepInput } from '@lytronix/validators';
import { MINUTE_MS } from '../../../common/time';
import { LIMIT_STORE } from '../../shared/limits/tokens';
import type { LimitStore } from '../../shared/limits/ports/limit-store';
import type { TourStepStore } from '../ports/tour-step-store';
import { TOUR_STEP_STORE } from '../tokens';

/** A tour has about a dozen marks; a minute's worth well past that is a loop, never a seller. */
export const TOUR_MARKS_PER_MINUTE = 60;

/** Who sent the mark: the shop, the session's person (null for an owner's session), and a Lytro setup session. */
export interface TourMarker {
  tenantId: string;
  sessionUserId: string | null;
  setupOperatorId: string | null;
}

/**
 * ONBOARDING-FLOW-DESIGN §7.11 (the owner, 2026-12-07): the owner's own steps through the new shop's tour, recorded the
 * first time each is reached or chosen. Never a Lytro setup session's, never a staff member's (the tour is the owner's),
 * and never more than a minute's worth: such marks are taken and quietly dropped, as is one past the limit. A mark only
 * tells; it never answers with a refusal the tour would have to handle.
 */
@Injectable()
export class TourStepLog {
  constructor(
    @Inject(TOUR_STEP_STORE) private readonly store: TourStepStore,
    @Inject(LIMIT_STORE) private readonly limits: LimitStore,
  ) {}

  async mark(marker: TourMarker, input: TourStepInput, now: Date): Promise<void> {
    if (marker.setupOperatorId !== null) return;
    const verdict = await this.limits.take(
      `tour:${marker.tenantId}`,
      TOUR_MARKS_PER_MINUTE,
      MINUTE_MS,
      now,
    );
    if (!verdict.allowed) return;
    await this.store.inShop(marker.tenantId, async (tx) => {
      const owner = await this.store.ownerUserId(tx, marker.tenantId);
      if (owner === null) return;
      if (marker.sessionUserId !== null && marker.sessionUserId !== owner) return;
      await this.store.record(tx, {
        tenantId: marker.tenantId,
        userId: owner,
        step: input.step,
        choice: input.choice as TourChoice,
      });
    });
  }
}
