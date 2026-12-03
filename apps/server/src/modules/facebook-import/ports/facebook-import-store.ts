import type {
  AiImportSpendRow,
  NewAiImportCall,
  NewFacebookImportRun,
  NewFacebookPost,
  SelectFacebookImportRun,
  SelectFacebookPost,
  Transaction,
} from '@lytronix/db';

/**
 * FACEBOOK-CONNECT-PLAN §7, FC-80: a shop's imports and post records (in the shop's own context, under row-level
 * security), and Lytro's own record of each AI read (control.ai_import_calls).
 */
export interface FacebookImportStore {
  /** A transaction in the shop's context. */
  run<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T>;
  /** A transaction for Lytro's own tables only (the cap and the spend report). */
  runControl<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;

  insertRun(tx: Transaction, values: NewFacebookImportRun): Promise<SelectFacebookImportRun>;
  findRun(
    tx: Transaction,
    tenantId: string,
    runId: string,
  ): Promise<SelectFacebookImportRun | null>;
  lockRun(
    tx: Transaction,
    tenantId: string,
    runId: string,
  ): Promise<SelectFacebookImportRun | null>;
  openRun(tx: Transaction, tenantId: string): Promise<SelectFacebookImportRun | null>;
  listRuns(tx: Transaction, tenantId: string, limit: number): Promise<SelectFacebookImportRun[]>;
  updateRun(
    tx: Transaction,
    tenantId: string,
    runId: string,
    values: Partial<NewFacebookImportRun>,
  ): Promise<SelectFacebookImportRun | null>;

  findPost(tx: Transaction, tenantId: string, fbPostId: string): Promise<SelectFacebookPost | null>;
  lockPost(tx: Transaction, tenantId: string, fbPostId: string): Promise<SelectFacebookPost | null>;
  addNewPost(tx: Transaction, values: NewFacebookPost): Promise<SelectFacebookPost | null>;
  updatePost(
    tx: Transaction,
    tenantId: string,
    fbPostId: string,
    values: Partial<NewFacebookPost>,
  ): Promise<SelectFacebookPost | null>;
  postsOfRun(tx: Transaction, tenantId: string, runId: string): Promise<SelectFacebookPost[]>;
  nextNewPosts(
    tx: Transaction,
    tenantId: string,
    runId: string,
    limit: number,
  ): Promise<SelectFacebookPost[]>;
  drafts(tx: Transaction, tenantId: string): Promise<SelectFacebookPost[]>;
  sameText(
    tx: Transaction,
    tenantId: string,
    textHash: string,
    exceptPostId: string,
  ): Promise<SelectFacebookPost | null>;
  printsOfKept(
    tx: Transaction,
    tenantId: string,
  ): Promise<Pick<SelectFacebookPost, 'fbPostId' | 'photoFingerprints'>[]>;
  byProduct(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<SelectFacebookPost | null>;
  byProducts(
    tx: Transaction,
    tenantId: string,
    productIds: readonly string[],
  ): Promise<SelectFacebookPost[]>;
  aiReadCount(tx: Transaction, tenantId: string): Promise<number>;
  /** The run's products that already have an order (FC-28 keeps them). */
  productsWithOrders(
    tx: Transaction,
    tenantId: string,
    productIds: readonly string[],
  ): Promise<string[]>;
  /** The run's products changed by the seller after the import made them (FC-28 warns of them). */
  productsEditedSince(
    tx: Transaction,
    tenantId: string,
    productIds: readonly string[],
  ): Promise<string[]>;
  /** What the run's media take in storage, in bytes. */
  mediaBytes(tx: Transaction, tenantId: string, mediaIds: readonly string[]): Promise<number>;
  deletePostsOf(tx: Transaction, tenantId: string): Promise<void>;

  insertCall(tx: Transaction, values: NewAiImportCall): Promise<void>;
  chargedCallExists(tx: Transaction, runId: string, fbPostId: string): Promise<boolean>;
  spentUsdSince(tx: Transaction, since: Date): Promise<number>;
  allowanceUsedSince(tx: Transaction, tenantId: string, since: Date): Promise<number>;
  runSpend(tx: Transaction, tenantId: string, runId: string): Promise<RunSpend>;
  spendSince(tx: Transaction, since: Date, until: Date): Promise<AiImportSpendRow[]>;
}

/** FC-26, FC-67: what one import's AI reads came to. */
export interface RunSpend {
  aiRead: number;
  chargedBdt: number;
  fromAllowanceBdt: number;
  fromBalanceBdt: number;
}
