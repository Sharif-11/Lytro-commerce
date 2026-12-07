import type { TourChoice, TourStep } from '@lytronix/validators';
import type { Transaction } from '../../transactions';
import { tourSteps } from '../../schema';

/** ONBOARDING-FLOW-DESIGN §7.11: the tour's steps, each shop's own rows under row-level security. */
export class TourStepRepository {
  /** The first time counts; the same step and choice again changes nothing. */
  async record(
    tx: Transaction,
    row: { tenantId: string; userId: string; step: TourStep; choice: TourChoice },
  ): Promise<void> {
    await tx.insert(tourSteps).values(row).onConflictDoNothing();
  }
}
