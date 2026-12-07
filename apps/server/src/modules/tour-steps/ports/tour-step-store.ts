import type { Transaction } from '@lytronix/db';
import type { TourChoice, TourStep } from '@lytronix/validators';

/** ONBOARDING-FLOW-DESIGN §7.11: the tour's steps, each shop's own rows. */
export interface TourStepStore {
  /** A shop's rows, under row-level security for that shop. */
  inShop<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T>;
  /** The shop's owner's own row: the person the tour belongs to. */
  ownerUserId(tx: Transaction, tenantId: string): Promise<string | null>;
  /** The first time counts; the same step and choice again changes nothing. */
  record(
    tx: Transaction,
    row: { tenantId: string; userId: string; step: TourStep; choice: TourChoice },
  ): Promise<void>;
}
