import type { LimitSheet, TrialLimit } from './over-limit';

// OVER-QUOTA-ORDERS-DESIGN OQ-S4, OQ-S5 (the sketch's `oq-s-upload`): an upload outside a product past the plan's
// storage asks the seller once, on a sheet, before it is sent; every uploader goes through MediaUpload, which has no
// screen of its own, so the shell's sheet registers here and MediaUpload asks through it.

/** The upload being asked about: its figures (whole credits) and whether it is a video. */
export interface StorageQuestion {
  figures: Extract<LimitSheet, { kind: 'storage' }>;
  video: boolean;
}

/** The seller's yes (the credits the sheet showed), or null: closed, or asked to go elsewhere. */
export type StorageAnswer = { credits: number } | null;

type Asker = {
  ask: (question: StorageQuestion) => Promise<StorageAnswer>;
  /** Staff who may not spend the credits: told to ask the owner. */
  tellOwner: () => void;
  /** The upload went through with the credits taken: what shows them reads again. */
  paid: () => void;
  /** A trial past its storage: the file is refused, and the trial takes a plan (`oq-s-trial`). */
  trial: (limit: TrialLimit) => void;
};

let asker: Asker | null = null;

/** The shell's sheet takes the questions while it is mounted; it gives them up when it leaves. */
export function registerStorageAsk(next: Asker | null): void {
  asker = next;
}

/** Asks the seller about an upload past the storage; null when nothing can ask (it is then refused, as before). */
export function askPastStorage(question: StorageQuestion): Promise<StorageAnswer> {
  return asker ? asker.ask(question) : Promise.resolve(null);
}

/** Tells staff who may not spend the credits to ask the owner. */
export function tellOwnerPastStorage(): void {
  asker?.tellOwner();
}

/** Tells a trial past its storage that a plan is the way on (the owner, 2026-12-25). */
export function tellTrialPastStorage(limit: TrialLimit): void {
  asker?.trial(limit);
}

/** Says an upload past the storage went through with its credits taken. */
export function paidPastStorage(): void {
  asker?.paid();
}
