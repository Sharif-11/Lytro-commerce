import { Inject, Injectable } from '@nestjs/common';
import type { SelectFacebookImportRun, SelectFacebookPost, Transaction } from '@lytronix/db';
import {
  AuditAction,
  type FacebookDraftView,
  type FacebookImportEstimateView,
  type FacebookImportImage,
  type FacebookImportPageView,
  type FacebookImportPriceInput,
  type FacebookImportRunView,
  type FacebookImportStartInput,
  type FacebookProductMarks,
  type FacebookSkippedView,
  type FacebookUndoPreview,
  type FacebookUndoResult,
  QueueName,
  TenantState,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { DAY_MS } from '../../../common/time';
import { CatalogueActivity } from '../../catalogue/services/catalogue-activity';
import { CatalogueImages } from '../../catalogue/services/catalogue-images';
import { ProductService } from '../../catalogue/services/product.service';
import type { CatalogueActor } from '../../catalogue/types/catalogue';
import { MediaService } from '../../media/services/media.service';
import { MetaConnectService } from '../../meta-connect/services/meta-connect.service';
import type { JobQueue } from '../../shared/queue/ports/job-queue';
import { JOB_QUEUE } from '../../shared/queue/tokens';
import { TenantSummaries } from '../../tenancy/services/tenant-summaries.service';
import type { TenantSummary } from '../../tenancy/types/tenant-summary';
import {
  FACEBOOK_IMPORT_STORE,
  FACEBOOK_PAGE_POSTS,
  type FacebookPagePosts,
} from '../ports/facebook-import-ports';
import type { FacebookImportStore } from '../ports/facebook-import-store';
import { estimateOf, round2 } from '../rules/ai-spend';
import { skipReasonOf } from '../rules/post-rules';
import { AiImportSettings } from './ai-import-settings';
import { AiImportSpend } from './ai-import-spend';
import {
  catalogueShopOf,
  designsOf,
  type FacebookImportJob,
  FacebookImportRunner,
} from './facebook-import-runner';
import { ImportOverLimit } from './import-over-limit';
import { PostMedia } from './post-media';

// FC-20: the estimate reads at most this many pages of posts (25 each).
const ESTIMATE_PAGES = 12;
// FC-31: what one post's photo and video take, after WebP and 720p, for the estimate.
const PHOTO_BYTES = 350 * 1024;
const VIDEO_BYTES = 8 * 1024 * 1024;
// FC-26: the live products the summary shows as thumbnails.
const SUMMARY_THUMBNAILS = 8;
const QUOTE_LENGTH = 400;

/**
 * FACEBOOK-CONNECT-PLAN FC-20 to FC-37, FC-60 to FC-68 (the owner, 2026-12-02): the seller's side of importing from
 * their own Facebook page -- the card and start sheet with the estimate, starting an import, its progress and summary,
 * the price flow for drafts, the posts left out, "AI ছাড়া", "আবার শুরু", and the undo that deletes what it made.
 */
@Injectable()
export class FacebookImportService {
  constructor(
    @Inject(FACEBOOK_IMPORT_STORE) private readonly store: FacebookImportStore,
    @Inject(FACEBOOK_PAGE_POSTS) private readonly pagePosts: FacebookPagePosts,
    @Inject(MetaConnectService) private readonly meta: MetaConnectService,
    @Inject(TenantSummaries) private readonly tenants: TenantSummaries,
    @Inject(AiImportSettings) private readonly settings: AiImportSettings,
    @Inject(AiImportSpend) private readonly spend: AiImportSpend,
    @Inject(FacebookImportRunner) private readonly runner: FacebookImportRunner,
    @Inject(PostMedia) private readonly media: PostMedia,
    @Inject(MediaService) private readonly mediaLibrary: MediaService,
    @Inject(ProductService) private readonly products: ProductService,
    @Inject(CatalogueImages) private readonly images: CatalogueImages,
    @Inject(CatalogueActivity) private readonly activity: CatalogueActivity,
    @Inject(JOB_QUEUE) private readonly jobs: JobQueue,
    @Inject(ImportOverLimit) private readonly overLimit: ImportOverLimit,
  ) {}

  /** FC-20, FC-26: the import card -- connected or not, the AI's terms for this shop, and the open or latest import. */
  async page(tenantId: string, now: Date = new Date()): Promise<FacebookImportPageView> {
    const shop = await this.shopOf(tenantId);
    const access = await this.meta.pageAccess(tenantId);
    const connection = await this.meta.forOperator(tenantId);
    const config = await this.settings.current();
    const allowance = await this.spend.allowance(shop, now);
    const { run, drafts } = await this.store.run(tenantId, async (tx) => ({
      run:
        (await this.store.openRun(tx, tenantId)) ??
        (await this.store.listRuns(tx, tenantId, 1))[0] ??
        null,
      drafts: (await this.store.drafts(tx, tenantId)).length,
    }));
    return {
      connected: access !== null,
      pageName: connection.connection?.pageName ?? null,
      ai: {
        on: config.enabled,
        priceBdt: config.priceBdt.toFixed(2),
        monthlyBdt: allowance.monthlyBdt === null ? null : allowance.monthlyBdt.toFixed(2),
        freeLeftBdt: allowance.freeLeftBdt.toFixed(2),
        trialPosts: allowance.trialPosts,
        trialPostsLeft: allowance.trialPostsLeft,
        payAsYouGo: allowance.payAsYouGo,
      },
      current: run ? await this.runView(tenantId, run) : null,
      drafts,
    };
  }

  /**
   * FC-20, FC-65: what an import of this period would bring -- the posts left after the free pre-filter, their photos
   * and videos, the storage they'd take against what's left, and what the AI would cost from the free allowance and
   * the balance. Read from the page now; nothing is kept.
   */
  async estimate(
    tenantId: string,
    periodDays: number,
    now: Date = new Date(),
  ): Promise<FacebookImportEstimateView> {
    const shop = await this.shopOf(tenantId);
    const access = await this.requireAccess(tenantId);
    const since = new Date(now.getTime() - periodDays * DAY_MS);
    let next: string | null = null;
    let posts = 0;
    let leftOut = 0;
    let photos = 0;
    let videos = 0;
    for (let page = 0; page < ESTIMATE_PAGES; page += 1) {
      const answer = await this.pagePosts.posts(access.pageId, access.token, since, next);
      // In turn: the transaction's one connection runs one query at a time.
      const known = await this.store.run(tenantId, async (tx) => {
        const records = [];
        for (const post of answer.posts)
          records.push(await this.store.findPost(tx, tenantId, post.id));
        return records;
      });
      answer.posts.forEach((post, index) => {
        const record = known[index];
        if (record && record.status !== 'new' && record.status !== 'failed') return;
        const skip = skipReasonOf({
          message: post.message,
          photoCount: post.photoUrls.length,
          hasVideo: post.videoUrl !== null,
          isShare: post.isShare,
        });
        if (skip) {
          leftOut += 1;
          return;
        }
        posts += 1;
        photos += post.photoUrls.length;
        if (post.videoUrl) videos += 1;
      });
      next = answer.next;
      if (!next) break;
    }
    const config = await this.settings.current();
    const allowance = await this.spend.allowance(shop, now);
    const capReached = await this.spend.capReached(config, now);
    const aiPosts =
      !config.enabled || capReached
        ? 0
        : allowance.trialPostsLeft !== null
          ? Math.min(posts, allowance.trialPostsLeft)
          : posts;
    const charged = shop.state === TenantState.Trial ? 0 : aiPosts;
    const spend = estimateOf(charged, config.priceBdt, allowance.freeLeftBdt);
    const usage = await this.mediaLibrary.usage(tenantId);
    const storageBytes = photos * PHOTO_BYTES + videos * VIDEO_BYTES;
    return {
      posts,
      leftOut,
      photos,
      videos,
      storageBytes,
      storageLeftBytes:
        usage.limitBytes === null ? null : Math.max(0, usage.limitBytes - usage.usedBytes),
      aiPosts,
      spend: {
        totalBdt: spend.totalBdt.toFixed(2),
        fromFreeBdt: spend.fromFreeBdt.toFixed(2),
        fromBalanceBdt: spend.fromBalanceBdt.toFixed(2),
      },
      // OQ-P3: the import's one total past the plan, its photos counted in it.
      overLimit: await this.overLimit.quote(shop, posts, storageBytes),
    };
  }

  /**
   * FC-20, FC-21: an import started, one at a time per shop; in the activity log. OQ-P3: with the seller's yes on its one
   * total past the plan, from someone who may spend the shop's credits (OQ-P6); a trial is offered a plan, never credits.
   */
  async start(
    tenantId: string,
    input: FacebookImportStartInput,
    actor: CatalogueActor,
    canPay = true,
  ): Promise<FacebookImportRunView> {
    const shop = await this.shopOf(tenantId);
    await this.requireAccess(tenantId);
    if (input.overLimit && input.overLimit.credits > 0) {
      if (!canPay) {
        throw new ApiError('forbidden', 'ProductOverLimitOwnerOnly', { limit: 'products' });
      }
      if (shop.state === TenantState.Trial) {
        throw new ApiError('conflict', 'TrialLimitReached', { trial: true, limit: 'products' });
      }
    }
    // FC-68: a locked, read-only or archived shop doesn't import.
    if (
      shop.state === TenantState.Locked ||
      shop.state === TenantState.ReadOnly ||
      shop.state === TenantState.Archived
    ) {
      throw new ApiError('tenant_offline', 'FacebookImportShopInactive', {});
    }
    const who = await this.activity.resolve(tenantId, actor);
    const run = await this.store.run(tenantId, async (tx) => {
      if (await this.store.openRun(tx, tenantId)) {
        throw new ApiError('conflict', 'FacebookImportRunning', {});
      }
      const made = await this.store.insertRun(tx, {
        tenantId,
        startedBy: actor.userId,
        periodDays: input.periodDays,
        autoPublish: input.autoPublish,
        status: 'running',
        ...(input.overLimit && input.overLimit.credits > 0
          ? { counts: { overLimitCredits: input.overLimit.credits, overLimitSpent: 0 } }
          : {}),
      });
      await this.activity.record(
        tx,
        tenantId,
        who,
        AuditAction.FacebookImportStarted,
        { type: 'facebook_import', id: made.id },
        { periodDays: input.periodDays, autoPublish: input.autoPublish },
      );
      await this.enqueue(tx, tenantId, made.id);
      return made;
    });
    return this.runView(tenantId, run);
  }

  /** FC-26: one import's progress or summary. */
  async run(tenantId: string, runId: string): Promise<FacebookImportRunView> {
    const run = await this.findRun(tenantId, runId);
    return this.runView(tenantId, run);
  }

  /** FC-32 ("আবার শুরু"), FC-64: a stopped or paused import goes on. */
  async resume(tenantId: string, runId: string): Promise<FacebookImportRunView> {
    // SEC-02: an import that isn't the shop's is not found, before anything else is said of it.
    await this.findRun(tenantId, runId);
    await this.requireAccess(tenantId);
    return this.goOn(tenantId, runId, {});
  }

  /** FC-64 ("AI ছাড়া বাকিগুলো আনুন"): the rest of a paused import read by the rules, free. */
  async withoutAi(tenantId: string, runId: string): Promise<FacebookImportRunView> {
    await this.findRun(tenantId, runId);
    await this.requireAccess(tenantId);
    return this.goOn(tenantId, runId, { withoutAi: true });
  }

  /** FC-27: the shop's drafts, newest first, for the price flow. */
  async drafts(tenantId: string): Promise<FacebookDraftView[]> {
    return this.store.run(tenantId, async (tx) => {
      const drafts = await this.store.drafts(tx, tenantId);
      const covers = await this.images.viewsOf(
        tx,
        tenantId,
        drafts.map((post) => post.mediaIds[0]),
      );
      return drafts.map((post) => {
        const answer = post.aiResult;
        const cover = post.mediaIds[0] ? covers.get(post.mediaIds[0]) : undefined;
        return {
          postId: post.fbPostId,
          runId: post.runId,
          reason: post.draftReason,
          name: answer?.name ?? null,
          price: answer?.price ?? null,
          prices: answer?.prices ?? [],
          photoPrice: answer?.photoPrice ?? null,
          sizes: answer?.sizes ?? [],
          designs: designsOf(answer ?? { designs: [] }, post.mediaIds.length).map(
            (design) => design.name,
          ),
          message: (post.message ?? '').slice(0, QUOTE_LENGTH),
          permalink: post.permalink,
          image: cover ? imageOf(cover) : null,
          aiFields: answer?.aiFields ?? [],
        };
      });
    });
  }

  /**
   * FC-27: a draft given its price and name becomes a live product. OQ-P1, OQ-P3: past the plan's products or storage it
   * asks with the product's sheet, as every way of adding does; `canPay` is whether the asker may spend the shop's credits.
   */
  async price(
    tenantId: string,
    postId: string,
    input: FacebookImportPriceInput,
    actor: CatalogueActor,
    canPay = true,
  ): Promise<{ productId: string }> {
    const shop = await this.shopOf(tenantId);
    const post = await this.findPost(tenantId, postId);
    if (post.status !== 'draft') throw new ApiError('conflict', 'FacebookPostNotDraft', {});
    const productId = await this.runner.publishDraft(
      shop,
      post,
      input.price.toFixed(2),
      input.name,
      actor,
      { canPay, ...(input.overLimit ? { accept: input.overLimit } : {}) },
    );
    return { productId };
  }

  /** FC-22, FC-55 ("এটা প্রোডাক্ট"): a post left out brought in as a hidden draft. */
  async asProduct(tenantId: string, postId: string, actor: CatalogueActor): Promise<void> {
    const shop = await this.shopOf(tenantId);
    const post = await this.findPost(tenantId, postId);
    if (post.status !== 'skipped') throw new ApiError('conflict', 'FacebookPostNotSkipped', {});
    await this.runner.bringInAsDraft(shop, post, actor);
  }

  /** FC-22, FC-55: the posts one import left out, with their reasons. */
  async skipped(tenantId: string, runId: string): Promise<FacebookSkippedView[]> {
    await this.findRun(tenantId, runId);
    const posts = await this.store.run(tenantId, (tx) =>
      this.store.postsOfRun(tx, tenantId, runId),
    );
    return posts
      .filter((post) => post.status === 'skipped')
      .map((post) => ({
        postId: post.fbPostId,
        reason: post.skipReason,
        notProductReason: post.aiResult?.notProductReason ?? null,
        message: (post.message ?? '').slice(0, QUOTE_LENGTH),
        permalink: post.permalink,
      }));
  }

  /** FC-28: what undoing this import will delete, keep and give back, for the confirm sheet. */
  async undoPreview(tenantId: string, runId: string): Promise<FacebookUndoPreview> {
    await this.findRun(tenantId, runId);
    return this.store.run(tenantId, async (tx) => {
      const posts = await this.store.postsOfRun(tx, tenantId, runId);
      const { productIds, mediaIds } = madeBy(posts);
      const withOrders = new Set(await this.store.productsWithOrders(tx, tenantId, productIds));
      const edited = await this.store.productsEditedSince(tx, tenantId, productIds);
      const kept = posts.filter(
        (post) => post.productId !== null && withOrders.has(post.productId),
      );
      const keptMedia = new Set(kept.flatMap(mediaOf));
      return {
        deleting: productIds.length - withOrders.size,
        keptWithOrders: kept.map((post) => ({
          productId: post.productId ?? '',
          name: post.aiResult?.name ?? '',
        })),
        edited: edited.filter((id) => !withOrders.has(id)).length,
        bytes: await this.store.mediaBytes(
          tx,
          tenantId,
          mediaIds.filter((id) => !keptMedia.has(id)),
        ),
      };
    });
  }

  /**
   * FC-28 ("undo deletes", the owner, 2026-12-02): the products this import made are deleted with their photos and
   * videos, and its drafts' media too, so the storage comes back; a product with an order is kept and named. The posts
   * go back to new, keeping the AI's answer, so a re-import reads them free (FC-66). Charges aren't refunded.
   */
  async undo(tenantId: string, runId: string, actor: CatalogueActor): Promise<FacebookUndoResult> {
    const shop = await this.shopOf(tenantId);
    const run = await this.findRun(tenantId, runId);
    if (run.status === 'undone') throw new ApiError('conflict', 'FacebookImportAlreadyUndone', {});
    const preview = await this.undoPreview(tenantId, runId);
    // An import still going stops first, so it makes nothing more.
    await this.store.run(tenantId, (tx) =>
      this.store.updateRun(tx, tenantId, runId, { status: 'undone', undoneAt: new Date() }),
    );
    const posts = await this.store.run(tenantId, (tx) =>
      this.store.postsOfRun(tx, tenantId, runId),
    );
    const keptIds = new Set(preview.keptWithOrders.map((row) => row.productId));
    const kept: FacebookUndoResult['kept'] = [];
    let deleted = 0;
    for (const post of posts) {
      if (post.status !== 'imported' && post.status !== 'draft') continue;
      if (post.productId && keptIds.has(post.productId)) {
        kept.push({ productId: post.productId, name: await this.nameOf(tenantId, post.productId) });
        continue;
      }
      if (post.productId) {
        try {
          await this.products.delete(catalogueShopOf(shop), post.productId, true, actor);
          deleted += 1;
        } catch (error) {
          // An order made since the preview holds it: it's kept, as the preview's would be.
          if (!(error instanceof ApiError)) throw error;
          if (error.code !== 'not_found') {
            kept.push({
              productId: post.productId,
              name: await this.nameOf(tenantId, post.productId),
            });
            continue;
          }
        }
      }
      await this.media.remove(tenantId, mediaOf(post), actor);
      await this.store.run(tenantId, (tx) =>
        this.store.updatePost(tx, tenantId, post.fbPostId, {
          status: 'new',
          draftReason: null,
          productId: null,
          mediaIds: [],
          videoMediaId: null,
          photoFingerprints: [],
        }),
      );
    }
    const who = await this.activity.resolve(tenantId, actor);
    await this.store.run(tenantId, async (tx) => {
      // FC-28: undo stays on the summary while a kept product remains; the import is "done" again then.
      if (kept.length > 0)
        await this.store.updateRun(tx, tenantId, runId, { status: 'done', undoneAt: new Date() });
      await this.activity.record(
        tx,
        tenantId,
        who,
        AuditAction.FacebookImportUndone,
        { type: 'facebook_import', id: runId },
        { deleted, kept: kept.length },
      );
    });
    return { deleted, bytes: preview.bytes, kept };
  }

  /** FC-35, FC-37: whether a product came from a post, and which fields still hold the AI's value. */
  async marks(tenantId: string, productId: string): Promise<FacebookProductMarks> {
    // SEC-02: a product that isn't the shop's is not found, as one that never was.
    const product = await this.products.get(tenantId, productId);
    const post = await this.store.run(tenantId, (tx) =>
      this.store.byProduct(tx, tenantId, productId),
    );
    if (!post) return { fromFacebook: false, permalink: null, aiFields: [] };
    const answer = post.aiResult;
    if (!answer || answer.aiFields.length === 0)
      return { fromFacebook: true, permalink: post.permalink, aiFields: [] };
    const still = answer.aiFields.filter((field) => {
      switch (field) {
        case 'name':
          return product.name === answer.name;
        case 'price':
          return answer.price !== null && Number(product.basePrice) === Number(answer.price);
        case 'category':
          return answer.categoryId !== null && product.primaryCategoryId === answer.categoryId;
        case 'designs':
          return product.designs.some((design) =>
            answer.designs.some((ai) => ai.name === design.name),
          );
        case 'sizes':
          return true;
      }
      return false;
    });
    return { fromFacebook: true, permalink: post.permalink, aiFields: still };
  }

  /** FC-35: the products that came from the page, for the Products list's small Facebook mark. */
  async fromFacebook(tenantId: string): Promise<string[]> {
    const runs = await this.store.run(tenantId, (tx) => this.store.listRuns(tx, tenantId, 50));
    const ids = new Set<string>();
    for (const run of runs) {
      const posts = await this.store.run(tenantId, (tx) =>
        this.store.postsOfRun(tx, tenantId, run.id),
      );
      for (const post of posts) if (post.productId) ids.add(post.productId);
    }
    return [...ids];
  }

  private async goOn(
    tenantId: string,
    runId: string,
    change: { withoutAi?: boolean },
  ): Promise<FacebookImportRunView> {
    const run = await this.store.run(tenantId, async (tx) => {
      const locked = await this.store.lockRun(tx, tenantId, runId);
      if (!locked) throw new ApiError('not_found', 'FacebookImportNotFound', {});
      if (
        locked.status !== 'paused' &&
        locked.status !== 'stopped' &&
        locked.status !== 'running'
      ) {
        throw new ApiError('conflict', 'FacebookImportFinished', {});
      }
      const updated = await this.store.updateRun(tx, tenantId, runId, {
        status: 'running',
        pausedReason: null,
        ...change,
      });
      await this.enqueue(tx, tenantId, runId);
      return updated ?? locked;
    });
    return this.runView(tenantId, run);
  }

  private async runView(
    tenantId: string,
    run: SelectFacebookImportRun,
  ): Promise<FacebookImportRunView> {
    return this.store.run(tenantId, async (tx) => {
      const posts = await this.store.postsOfRun(tx, tenantId, run.id);
      const spend = await this.store.runSpend(tx, tenantId, run.id);
      const count = (status: SelectFacebookPost['status']) =>
        posts.filter((post) => post.status === status).length;
      const live = posts.filter((post) => post.status === 'imported' && post.productId !== null);
      const shown = live.slice(0, SUMMARY_THUMBNAILS);
      const covers = await this.images.viewsOf(
        tx,
        tenantId,
        shown.map((post) => post.mediaIds[0]),
      );
      const drafts = count('draft');
      return {
        id: run.id,
        status: run.status,
        pausedReason: run.pausedReason,
        withoutAi: run.withoutAi,
        periodDays: run.periodDays,
        autoPublish: run.autoPublish,
        startedAt: run.startedAt.toISOString(),
        finishedAt: run.finishedAt?.toISOString() ?? null,
        undoneAt: run.undoneAt?.toISOString() ?? null,
        counts: {
          read: posts.length - count('new'),
          products: live.length + drafts,
          live: live.length,
          drafts,
          skipped: count('skipped'),
          duplicates: count('duplicate'),
          failed: count('failed'),
          waiting: count('new') + count('reading'),
        },
        spend: {
          aiRead: spend.aiRead,
          chargedBdt: round2(spend.chargedBdt).toFixed(2),
          fromAllowanceBdt: round2(spend.fromAllowanceBdt).toFixed(2),
          fromBalanceBdt: round2(spend.fromBalanceBdt).toFixed(2),
        },
        liveProducts: shown.map((post) => {
          const cover = post.mediaIds[0] ? covers.get(post.mediaIds[0]) : undefined;
          return {
            productId: post.productId ?? '',
            name: post.aiResult?.name ?? '',
            price: post.aiResult?.price ?? '0.00',
            image: cover ? imageOf(cover) : null,
          };
        }),
        undoable: run.status !== 'undone' && (live.length > 0 || drafts > 0),
      };
    });
  }

  private enqueue(tx: Transaction, tenantId: string, runId: string): Promise<void> {
    const job: FacebookImportJob = { tenantId, runId };
    return this.jobs.enqueue(tx, QueueName.FacebookImportPost, job);
  }

  private async nameOf(tenantId: string, productId: string): Promise<string> {
    try {
      return (await this.products.get(tenantId, productId)).name;
    } catch {
      return '';
    }
  }

  private async shopOf(tenantId: string): Promise<TenantSummary> {
    const shop = await this.tenants.findById(tenantId);
    if (!shop) throw new ApiError('not_found', 'ShopNotFound', {});
    return shop;
  }

  private async requireAccess(tenantId: string): Promise<{ pageId: string; token: string }> {
    const access = await this.meta.pageAccess(tenantId);
    if (!access) throw new ApiError('conflict', 'FacebookImportNotConnected', {});
    return access;
  }

  private async findRun(tenantId: string, runId: string): Promise<SelectFacebookImportRun> {
    const run = await this.store.run(tenantId, (tx) => this.store.findRun(tx, tenantId, runId));
    if (!run) throw new ApiError('not_found', 'FacebookImportNotFound', {});
    return run;
  }

  private async findPost(tenantId: string, postId: string): Promise<SelectFacebookPost> {
    const post = await this.store.run(tenantId, (tx) => this.store.findPost(tx, tenantId, postId));
    if (!post) throw new ApiError('not_found', 'FacebookPostNotFound', {});
    return post;
  }
}

/** FC-28: the products and media an import's posts made. */
function madeBy(posts: readonly SelectFacebookPost[]): {
  productIds: string[];
  mediaIds: string[];
} {
  const made = posts.filter((post) => post.status === 'imported' || post.status === 'draft');
  return {
    productIds: made.flatMap((post) => (post.productId ? [post.productId] : [])),
    mediaIds: made.flatMap(mediaOf),
  };
}

function mediaOf(post: SelectFacebookPost): string[] {
  return [...post.mediaIds, ...(post.videoMediaId ? [post.videoMediaId] : [])];
}

function imageOf(view: {
  id: string;
  urls: { main: string; thumbnail: string };
}): FacebookImportImage {
  return { id: view.id, urls: { main: view.urls.main, thumbnail: view.urls.thumbnail } };
}
