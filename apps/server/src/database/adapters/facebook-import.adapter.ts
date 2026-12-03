import { Inject, Injectable } from '@nestjs/common';
import {
  type AiImportSpendRow,
  FacebookImportRepository,
  type NewAiImportCall,
  type NewFacebookImportRun,
  type NewFacebookPost,
  type SelectFacebookImportRun,
  type SelectFacebookPost,
  type Transaction,
  TransactionRunner,
} from '@lytronix/db';
import type {
  FacebookImportStore,
  RunSpend,
} from '../../modules/facebook-import/ports/facebook-import-store';
import { DatabaseService } from '../database.service';

/**
 * FACEBOOK-CONNECT-PLAN §7, FC-80: tenant.facebook_import_runs and tenant.facebook_posts in the shop's own context, and
 * control.ai_import_calls, Lytro's own.
 */
@Injectable()
export class DrizzleFacebookImportStore implements FacebookImportStore {
  constructor(
    @Inject(DatabaseService) private readonly database: Pick<DatabaseService, 'handle'>,
    @Inject(TransactionRunner) private readonly transactions: TransactionRunner,
    @Inject(FacebookImportRepository) private readonly imports: FacebookImportRepository,
  ) {}

  run<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.transactions.run(this.database.handle.db, async (tx) => {
      await this.transactions.setTenantContext(tx, tenantId);
      return work(tx);
    });
  }

  runControl<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.transactions.run(this.database.handle.db, work);
  }

  insertRun(tx: Transaction, values: NewFacebookImportRun): Promise<SelectFacebookImportRun> {
    return this.imports.insertRun(tx, values);
  }

  findRun(
    tx: Transaction,
    tenantId: string,
    runId: string,
  ): Promise<SelectFacebookImportRun | null> {
    return this.imports.findRun(tx, tenantId, runId);
  }

  lockRun(
    tx: Transaction,
    tenantId: string,
    runId: string,
  ): Promise<SelectFacebookImportRun | null> {
    return this.imports.lockRun(tx, tenantId, runId);
  }

  openRun(tx: Transaction, tenantId: string): Promise<SelectFacebookImportRun | null> {
    return this.imports.openRun(tx, tenantId);
  }

  listRuns(tx: Transaction, tenantId: string, limit: number): Promise<SelectFacebookImportRun[]> {
    return this.imports.listRuns(tx, tenantId, limit);
  }

  updateRun(
    tx: Transaction,
    tenantId: string,
    runId: string,
    values: Partial<NewFacebookImportRun>,
  ): Promise<SelectFacebookImportRun | null> {
    return this.imports.updateRun(tx, tenantId, runId, values);
  }

  findPost(
    tx: Transaction,
    tenantId: string,
    fbPostId: string,
  ): Promise<SelectFacebookPost | null> {
    return this.imports.findPost(tx, tenantId, fbPostId);
  }

  lockPost(
    tx: Transaction,
    tenantId: string,
    fbPostId: string,
  ): Promise<SelectFacebookPost | null> {
    return this.imports.lockPost(tx, tenantId, fbPostId);
  }

  addNewPost(tx: Transaction, values: NewFacebookPost): Promise<SelectFacebookPost | null> {
    return this.imports.addNewPost(tx, values);
  }

  updatePost(
    tx: Transaction,
    tenantId: string,
    fbPostId: string,
    values: Partial<NewFacebookPost>,
  ): Promise<SelectFacebookPost | null> {
    return this.imports.updatePost(tx, tenantId, fbPostId, values);
  }

  postsOfRun(tx: Transaction, tenantId: string, runId: string): Promise<SelectFacebookPost[]> {
    return this.imports.postsOfRun(tx, tenantId, runId);
  }

  nextNewPosts(
    tx: Transaction,
    tenantId: string,
    runId: string,
    limit: number,
  ): Promise<SelectFacebookPost[]> {
    return this.imports.nextNewPosts(tx, tenantId, runId, limit);
  }

  drafts(tx: Transaction, tenantId: string): Promise<SelectFacebookPost[]> {
    return this.imports.drafts(tx, tenantId);
  }

  sameText(
    tx: Transaction,
    tenantId: string,
    textHash: string,
    exceptPostId: string,
  ): Promise<SelectFacebookPost | null> {
    return this.imports.sameText(tx, tenantId, textHash, exceptPostId);
  }

  printsOfKept(
    tx: Transaction,
    tenantId: string,
  ): Promise<Pick<SelectFacebookPost, 'fbPostId' | 'photoFingerprints'>[]> {
    return this.imports.printsOfKept(tx, tenantId);
  }

  byProduct(
    tx: Transaction,
    tenantId: string,
    productId: string,
  ): Promise<SelectFacebookPost | null> {
    return this.imports.byProduct(tx, tenantId, productId);
  }

  byProducts(
    tx: Transaction,
    tenantId: string,
    productIds: readonly string[],
  ): Promise<SelectFacebookPost[]> {
    return this.imports.byProducts(tx, tenantId, productIds);
  }

  aiReadCount(tx: Transaction, tenantId: string): Promise<number> {
    return this.imports.aiReadCount(tx, tenantId);
  }

  productsWithOrders(
    tx: Transaction,
    tenantId: string,
    productIds: readonly string[],
  ): Promise<string[]> {
    return this.imports.productsWithOrders(tx, tenantId, productIds);
  }

  productsEditedSince(
    tx: Transaction,
    tenantId: string,
    productIds: readonly string[],
  ): Promise<string[]> {
    return this.imports.productsEditedSince(tx, tenantId, productIds);
  }

  mediaBytes(tx: Transaction, tenantId: string, mediaIds: readonly string[]): Promise<number> {
    return this.imports.mediaBytes(tx, tenantId, mediaIds);
  }

  deletePostsOf(tx: Transaction, tenantId: string): Promise<void> {
    return this.imports.deletePostsOf(tx, tenantId);
  }

  insertCall(tx: Transaction, values: NewAiImportCall): Promise<void> {
    return this.imports.insertCall(tx, values);
  }

  chargedCallExists(tx: Transaction, runId: string, fbPostId: string): Promise<boolean> {
    return this.imports.chargedCallExists(tx, runId, fbPostId);
  }

  spentUsdSince(tx: Transaction, since: Date): Promise<number> {
    return this.imports.spentUsdSince(tx, since);
  }

  allowanceUsedSince(tx: Transaction, tenantId: string, since: Date): Promise<number> {
    return this.imports.allowanceUsedSince(tx, tenantId, since);
  }

  runSpend(tx: Transaction, tenantId: string, runId: string): Promise<RunSpend> {
    return this.imports.runSpend(tx, tenantId, runId);
  }

  spendSince(tx: Transaction, since: Date, until: Date): Promise<AiImportSpendRow[]> {
    return this.imports.spendSince(tx, since, until);
  }
}
