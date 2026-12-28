import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { FacebookPostAnswer, SelectFacebookImportRun, SelectFacebookPost } from '@lytronix/db';
import {
  AI_IMPORT_COLOURS,
  type CreateProductInput,
  type FacebookDraftReason,
  type OverLimitAccept,
  QueueName,
  StockTracking,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { DAY_MS } from '../../../common/time';
import { AttributeService } from '../../catalogue/services/attribute.service';
import { CategoryService } from '../../catalogue/services/category.service';
import { PresetService } from '../../catalogue/services/preset.service';
import { ProductService } from '../../catalogue/services/product.service';
import type { CatalogueActor, CatalogueShop } from '../../catalogue/types/catalogue';
import { MetaConnectService } from '../../meta-connect/services/meta-connect.service';
import type { JobQueue } from '../../shared/queue/ports/job-queue';
import { JOB_QUEUE } from '../../shared/queue/tokens';
import { TenantSummaries } from '../../tenancy/services/tenant-summaries.service';
import type { TenantSummary } from '../../tenancy/types/tenant-summary';
import {
  FACEBOOK_IMPORT_STORE,
  FACEBOOK_PAGE_POSTS,
  type FacebookPagePosts,
  PageKeyEndedError,
  type PagePost,
  POST_READER,
  type PostReader,
} from '../ports/facebook-import-ports';
import type { FacebookImportStore } from '../ports/facebook-import-store';
import type { AiPayment } from '../rules/ai-spend';
import { checkPost, draftReasonOf } from '../rules/answer-check';
import {
  descriptionOf,
  FREE_SIZE,
  LETTER_SIZES,
  samePhotos,
  skipReasonOf,
  textHashOf,
} from '../rules/post-rules';
import { type AiImportConfig, AiImportSettings } from './ai-import-settings';
import { AiImportSpend } from './ai-import-spend';
import { ImportStorageFull, PostMedia, type PostPhoto } from './post-media';

/** The import job: one shop's one import, a step at a time (FC-21). */
export interface FacebookImportJob {
  tenantId: string;
  runId: string;
}

/** The video job: a post's video attached to its product once processed (FC-31). */
export interface FacebookImportVideoJob {
  tenantId: string;
  productId: string;
  mediaId: string;
}

/** What the worker does after a step: send the next one now, look again later, or stop. */
export type RunStep = 'continue' | 'wait' | 'stop';

// FC-21: a few posts per step, so one shop's import never holds the queue for long.
const POSTS_PER_STEP = 3;
// FC-66: a post whose AI read keeps failing is read by the rules after this many tries.
const AI_TRIES = 3;
// FC-64: a paused import looks for a top-up this long, then waits for the seller.
const TOP_UP_WAIT_MS = 30 * DAY_MS;
// FC-29: designs a post's photos make without the AI, "ডিজাইন ১…N".
const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const SIZE_ATTRIBUTE = 'size';

/** FC-24, FC-25, FC-33: what bringing one post in came to. */
type PostOutcome = 'done' | 'pause' | 'storage_full';

/**
 * OQ-P1, OQ-P3: what a product the import makes may spend past the plan: whether the one it is made for may spend the
 * shop's credits, and the credits they said yes to; with no yes, a product past the plan stays a draft.
 */
interface ImportPay {
  canPay: boolean;
  accept?: OverLimitAccept;
}

/** The shop's context for one step. */
interface StepContext {
  shop: TenantSummary;
  run: SelectFacebookImportRun;
  token: string;
  config: AiImportConfig;
  actor: CatalogueActor;
  now: Date;
}

/**
 * FACEBOOK-CONNECT-PLAN FC-20 to FC-37, FC-50 to FC-76 (the owner, 2026-12-02): the import job. It lists the page's
 * posts since the period began, newest first, skipping shares, words-only posts, skip words and re-posts for free
 * (FC-22, FC-23, FC-54); then, a few at a time, each remaining post is read -- by the AI when the shop's plan, balance
 * and Lytro's cap allow (FC-61 to FC-65), else by the rules -- checked in code (FC-70 to FC-76), and made a live
 * product or a hidden draft (FC-24, FC-25). Storage ফুল stops it (FC-32); an empty balance pauses it until a top-up
 * (FC-64). A post's record says what became of it, so nothing is imported twice and a retry repeats nothing (FC-34).
 */
@Injectable()
export class FacebookImportRunner {
  private readonly logger = new Logger('FacebookImport');

  constructor(
    @Inject(FACEBOOK_IMPORT_STORE) private readonly store: FacebookImportStore,
    @Inject(FACEBOOK_PAGE_POSTS) private readonly pagePosts: FacebookPagePosts,
    @Inject(POST_READER) private readonly reader: PostReader,
    @Inject(MetaConnectService) private readonly meta: MetaConnectService,
    @Inject(TenantSummaries) private readonly tenants: TenantSummaries,
    @Inject(AiImportSettings) private readonly settings: AiImportSettings,
    @Inject(AiImportSpend) private readonly spend: AiImportSpend,
    @Inject(PostMedia) private readonly media: PostMedia,
    @Inject(ProductService) private readonly products: ProductService,
    @Inject(AttributeService) private readonly attributes: AttributeService,
    @Inject(CategoryService) private readonly categories: CategoryService,
    @Inject(PresetService) private readonly presets: PresetService,
    @Inject(JOB_QUEUE) private readonly jobs: JobQueue,
  ) {}

  /** One step of an import (FC-21): list a page of posts, or bring a few in. */
  async step(job: FacebookImportJob, now: Date = new Date()): Promise<RunStep> {
    const run = await this.store.run(job.tenantId, (tx) =>
      this.store.findRun(tx, job.tenantId, job.runId),
    );
    if (!run || run.status === 'done' || run.status === 'undone' || run.status === 'stopped')
      return 'stop';
    const shop = await this.tenants.findById(job.tenantId);
    if (!shop) return 'stop';
    const access = await this.meta.pageAccess(job.tenantId);
    if (!access) {
      await this.setStatus(run, 'stopped', 'connection');
      return 'stop';
    }
    const config = await this.settings.current();
    const context: StepContext = {
      shop,
      run,
      token: access.token,
      config,
      actor: { userId: run.startedBy, ip: null },
      now,
    };
    if (run.status === 'paused') return this.waitForTopUp(context);
    try {
      if (run.counts.listed !== true) return await this.list(context, access.pageId);
      return await this.bringIn(context);
    } catch (error) {
      if (error instanceof PageKeyEndedError) {
        await this.meta.keyEnded(job.tenantId);
        await this.setStatus(run, 'stopped', 'connection');
        return 'stop';
      }
      throw error;
    }
  }

  /** FC-31: a post's video, attached once processed; 'wait' while it still is. */
  async attachVideo(job: FacebookImportVideoJob): Promise<RunStep> {
    const shop = await this.tenants.findById(job.tenantId);
    if (!shop) return 'stop';
    const ready = await this.media.videoState(job.tenantId, job.mediaId);
    if (ready === 'processing') return 'wait';
    if (ready === 'gone') return 'stop';
    try {
      await this.products.setVideo(
        catalogueShopOf(shop),
        job.productId,
        { mediaId: job.mediaId },
        SYSTEM_ACTOR,
      );
    } catch (error) {
      // The product was deleted or undone meanwhile: the video stays in the library, as any upload does.
      if (!(error instanceof ApiError)) throw error;
    }
    return 'stop';
  }

  /**
   * FC-22 ("এটা প্রোডাক্ট"): a skipped post brought in as a hidden draft, now, by the same steps -- never live by
   * itself, and with the AI's stored answer when there is one (no new read, no charge).
   */
  async bringInAsDraft(
    shop: TenantSummary,
    post: SelectFacebookPost,
    actor: CatalogueActor,
  ): Promise<void> {
    const access = await this.meta.pageAccess(shop.id);
    if (!access) throw new ApiError('conflict', 'FacebookImportNotConnected', {});
    const run =
      post.runId === null
        ? null
        : await this.store.run(shop.id, (tx) => this.store.findRun(tx, shop.id, post.runId ?? ''));
    if (!run) throw new ApiError('not_found', 'FacebookPostNotFound', {});
    const context: StepContext = {
      shop,
      run: { ...run, autoPublish: false, withoutAi: true },
      token: access.token,
      config: await this.settings.current(),
      actor,
      now: new Date(),
    };
    const outcome = await this.importPost(context, post, true);
    if (outcome === 'storage_full') {
      throw new ApiError('plan_limit_reached', 'StorageLimitReached', {});
    }
  }

  /**
   * FC-27: a draft given its price (and its name checked) becomes a live product with the post's photos, designs and
   * sizes; one whose AI fields still hold the AI's value keep their marks (FC-37).
   */
  async publishDraft(
    shop: TenantSummary,
    post: SelectFacebookPost,
    price: string,
    name: string,
    actor: CatalogueActor,
    pay: ImportPay = { canPay: true },
  ): Promise<string> {
    const answer = post.aiResult ?? emptyAnswer();
    const { productId } = await this.createProduct(
      shop,
      post,
      { ...answer, name, price },
      post.mediaIds,
      true,
      actor,
      pay,
    );
    await this.store.run(shop.id, (tx) =>
      this.store.updatePost(tx, shop.id, post.fbPostId, {
        status: 'imported',
        draftReason: null,
        productId,
      }),
    );
    if (post.videoMediaId) await this.queueVideo(shop.id, productId, post.videoMediaId);
    return productId;
  }

  /** FC-21: one page of the page's posts since the period began, recorded; the free pre-filter decides some at once. */
  private async list(context: StepContext, pageId: string): Promise<RunStep> {
    const { run, shop } = context;
    const since = new Date(run.startedAt.getTime() - run.periodDays * DAY_MS);
    const page = await this.pagePosts.posts(
      pageId,
      context.token,
      since,
      run.counts.cursor ?? null,
    );
    await this.store.run(shop.id, async (tx) => {
      for (const post of page.posts) {
        if (post.createdAt < since) continue;
        const skip = skipReasonOf({
          message: post.message,
          photoCount: post.photoUrls.length,
          hasVideo: post.videoUrl !== null,
          isShare: post.isShare,
        });
        const textHash = textHashOf(post.message);
        const twin = textHash ? await this.store.sameText(tx, shop.id, textHash, post.id) : null;
        const status = skip ? 'skipped' : twin ? 'duplicate' : 'new';
        const added = await this.store.addNewPost(tx, {
          tenantId: shop.id,
          fbPostId: post.id,
          runId: run.id,
          status,
          skipReason: skip,
          postCreatedAt: post.createdAt,
          message: post.message,
          permalink: post.permalink,
          textHash,
        });
        if (added) continue;
        // FC-28, FC-34: a post known before is read again only when an undo put it back to new, or it failed.
        const known = await this.store.lockPost(tx, shop.id, post.id);
        if (known && (known.status === 'new' || known.status === 'failed')) {
          await this.store.updatePost(tx, shop.id, post.id, {
            runId: run.id,
            status: skip ? 'skipped' : 'new',
            skipReason: skip,
            message: post.message,
            permalink: post.permalink,
            textHash,
            attempts: 0,
            error: null,
          });
        }
      }
      await this.store.updateRun(tx, shop.id, run.id, {
        counts: { ...run.counts, listed: page.next === null, cursor: page.next },
      });
    });
    return 'continue';
  }

  /** FC-21: the next few posts brought in; the import is done when none is left. */
  private async bringIn(context: StepContext): Promise<RunStep> {
    const { shop, run } = context;
    const posts = await this.store.run(shop.id, (tx) =>
      this.store.nextNewPosts(tx, shop.id, run.id, POSTS_PER_STEP),
    );
    if (posts.length === 0) {
      await this.store.run(shop.id, (tx) =>
        this.store.updateRun(tx, shop.id, run.id, {
          status: 'done',
          finishedAt: context.now,
          pausedReason: null,
        }),
      );
      return 'stop';
    }
    for (const post of posts) {
      const outcome = await this.importPost(context, post, false);
      // The step's copy of the run, with what its products spent of the seller's yes (OQ-P3).
      if (outcome === 'pause') {
        await this.setStatus(context.run, 'paused', 'balance');
        return 'wait';
      }
      if (outcome === 'storage_full') {
        await this.setStatus(context.run, 'stopped', 'storage');
        return 'stop';
      }
    }
    return 'continue';
  }

  /** FC-64: a paused import goes on once the balance can pay for the next post, or the seller chose "AI ছাড়া". */
  private async waitForTopUp(context: StepContext): Promise<RunStep> {
    const { run, shop } = context;
    if (run.pausedReason !== 'balance') return 'stop';
    const payment = await this.spend.paymentFor(shop, run, context.config, context.now);
    if (payment.kind === 'pause') {
      const pausedFor =
        context.now.getTime() - (run.counts.pausedAt ? Date.parse(run.counts.pausedAt) : 0);
      return pausedFor > TOP_UP_WAIT_MS ? 'stop' : 'wait';
    }
    await this.setStatus(run, 'running', null);
    return 'continue';
  }

  /**
   * FC-21 to FC-31, FC-50 to FC-76: one post brought in. Its photos come from the post as it is now (the links expire);
   * a re-post with the same photos is a duplicate; the AI reads it when the payment allows, else the rules; Lytro checks
   * the answer; then a live product, a hidden draft, or "not a product".
   */
  private async importPost(
    context: StepContext,
    post: SelectFacebookPost,
    forceDraft: boolean,
  ): Promise<PostOutcome> {
    const { shop, run } = context;
    const fresh = await this.pagePosts.post(post.fbPostId, context.token);
    if (!fresh) {
      await this.finish(shop.id, post, { status: 'failed', error: 'gone' });
      return 'done';
    }
    const photos = await this.media.download(fresh.photoUrls);
    if (photos.length === 0 && fresh.videoUrl === null) {
      await this.finish(shop.id, post, { status: 'skipped', skipReason: 'text_only' });
      return 'done';
    }
    const prints = photos.map((photo) => photo.fingerprint);
    if (!forceDraft && (await this.repostOf(shop.id, post.fbPostId, prints))) {
      await this.finish(shop.id, post, { status: 'duplicate', photoFingerprints: prints });
      return 'done';
    }

    const read = await this.read(context, post, fresh, photos);
    if (read === 'pause') return 'pause';
    const answer = read.answer;
    if (!answer.isProduct && !forceDraft) {
      await this.finish(shop.id, post, {
        status: 'skipped',
        skipReason: 'not_a_product',
        aiResult: answer,
        photoFingerprints: prints,
      });
      return 'done';
    }

    let mediaIds: string[];
    try {
      mediaIds = await this.media.store(shop.id, photos, context.actor);
    } catch (error) {
      if (error instanceof ImportStorageFull) return 'storage_full';
      throw error;
    }
    const videoMediaId = fresh.videoUrl
      ? await this.media.storeVideo(shop.id, fresh.videoUrl, context.actor)
      : null;

    let draftReason: FacebookDraftReason | null = forceDraft
      ? (draftReasonOf(answer, false) ?? 'auto_off')
      : draftReasonOf(answer, run.autoPublish);
    let productId: string | null = null;
    if (draftReason === null) {
      try {
        // OQ-P3: past the plan, charged as it is made from what is left of the seller's yes on the import's total.
        const made = await this.createProduct(
          shop,
          post,
          answer,
          mediaIds,
          true,
          context.actor,
          this.payOf(run),
        );
        productId = made.productId;
        if (made.credits > 0) await this.spent(context, made.credits);
      } catch (error) {
        // FC-33, OQ-P3: past the plan's products or storage with no yes left to pay for it, credits short, or
        // pay-as-you-go's fee the balance can't pay: a draft, saying why.
        if (!isLimit(error)) throw error;
        draftReason = 'limit';
      }
    }
    await this.finish(shop.id, post, {
      status: productId ? 'imported' : 'draft',
      draftReason: productId ? null : draftReason,
      productId,
      mediaIds,
      videoMediaId,
      photoFingerprints: prints,
      aiResult: answer,
      message: fresh.message,
      permalink: fresh.permalink,
    });
    if (productId && videoMediaId) await this.queueVideo(shop.id, productId, videoMediaId);
    return 'done';
  }

  /**
   * FC-50, FC-53, FC-61 to FC-66: the post's answer -- the stored one after an undo (free), the AI's when the payment
   * allows (charged once, after it answers), or the rules' alone. A failing call is tried again by the job; past its
   * tries the rules read the post, free.
   */
  private async read(
    context: StepContext,
    post: SelectFacebookPost,
    fresh: PagePost,
    photos: readonly PostPhoto[],
  ): Promise<{ answer: FacebookPostAnswer } | 'pause'> {
    const { shop, run, config } = context;
    const categories = await this.categories.list(shop.id);
    const postContext = { message: fresh.message, photoCount: photos.length, categories };
    // FC-66: an answer the AI gave before (an undo since) is used again, free; one the rules gave is read again.
    if (post.aiResult && post.aiReadAt) {
      await this.spend.recordReused(
        {
          tenantId: shop.id,
          runId: run.id,
          fbPostId: post.fbPostId,
          model: post.aiModel ?? config.model,
        },
        config,
      );
      return { answer: post.aiResult };
    }
    const payment: AiPayment = await this.spend.paymentFor(shop, run, config, context.now);
    if (payment.kind === 'pause') return 'pause';
    if (payment.kind === 'rules')
      return { answer: checkPost(null, postContext, run.autoPublish).answer };

    const call = { tenantId: shop.id, runId: run.id, fbPostId: post.fbPostId, model: config.model };
    let result;
    try {
      result = await this.reader.read(
        {
          message: fresh.message,
          photos: photos.map((photo) => photo.small),
          shopType: shop.businessType,
          allowedSizes: [...LETTER_SIZES, FREE_SIZE],
          categories: categories.map((category) => category.name),
          colours: AI_IMPORT_COLOURS,
        },
        config.model,
      );
    } catch (error) {
      const tries = post.attempts + 1;
      await this.store.run(shop.id, (tx) =>
        this.store.updatePost(tx, shop.id, post.fbPostId, { attempts: tries, error: 'ai_failed' }),
      );
      if (tries < AI_TRIES) throw error;
      this.logger.warn(`AI read failed ${String(tries)} times; the rules read the post`);
      await this.spend.recordFailed(call, config);
      return { answer: checkPost(null, postContext, run.autoPublish).answer };
    }
    if (result.answer === null) {
      // FC-53, FC-66: an answer not in the shape asked for is a failed call, free; the rules read the post.
      await this.spend.recordFailed(call, config);
      return { answer: checkPost(null, postContext, run.autoPublish).answer };
    }
    try {
      await this.spend.chargeRead(
        shop,
        { ...call, usage: result.usage },
        payment,
        config,
        context.now,
      );
    } catch (error) {
      if (error instanceof ApiError && error.messageKey === 'InsufficientBalance') return 'pause';
      throw error;
    }
    const checked = checkPost(result.answer, postContext, run.autoPublish).answer;
    await this.store.run(shop.id, (tx) =>
      this.store.updatePost(tx, shop.id, post.fbPostId, {
        aiResult: checked,
        aiModel: config.model,
        aiReadAt: context.now,
      }),
    );
    return { answer: checked };
  }

  /** FC-23: a re-post when half or more of its photos match a post already brought in. */
  private async repostOf(
    tenantId: string,
    fbPostId: string,
    prints: readonly string[],
  ): Promise<boolean> {
    if (prints.length === 0) return false;
    const kept = await this.store.run(tenantId, (tx) => this.store.printsOfKept(tx, tenantId));
    return kept.some(
      (other) => other.fbPostId !== fbPostId && samePhotos(prints, other.photoFingerprints),
    );
  }

  /**
   * FC-29, FC-30, FC-74: the product -- its name, the post's words as its description, one price, stock left empty;
   * one photo makes a plain product; with the AI's map each colour is a design and its other photos are photos of it,
   * otherwise every photo is a design (ডিজাইন ১…N); sizes × designs are its variants.
   */
  /** OQ-P3: what is left of the seller's yes on the import's total past the plan; none said, a draft past it. */
  private payOf(run: SelectFacebookImportRun): ImportPay {
    const yes = run.counts.overLimitCredits;
    if (yes === undefined) return { canPay: true };
    return {
      canPay: true,
      accept: { credits: Math.max(0, yes - (run.counts.overLimitSpent ?? 0)) },
    };
  }

  /** OQ-P3: credits a product took of the yes, kept with the run (and its step's copy) so the next one counts after it. */
  private async spent(context: StepContext, credits: number): Promise<void> {
    const { run, shop } = context;
    const counts = { ...run.counts, overLimitSpent: (run.counts.overLimitSpent ?? 0) + credits };
    context.run = { ...run, counts };
    await this.store.run(shop.id, (tx) => this.store.updateRun(tx, shop.id, run.id, { counts }));
  }

  private async createProduct(
    shop: TenantSummary,
    post: SelectFacebookPost,
    answer: FacebookPostAnswer,
    mediaIds: readonly string[],
    active: boolean,
    actor: CatalogueActor,
    pay: ImportPay = { canPay: true },
  ): Promise<{ productId: string; credits: number }> {
    if (answer.name === null || answer.price === null)
      throw new Error('a product needs a name and a price');
    const input: CreateProductInput = {
      name: answer.name,
      description: descriptionOf(post.message ?? '') || null,
      basePrice: Number(answer.price),
      active,
      stockTracking: StockTracking.NotTracked,
      ...(answer.categoryId
        ? { categoryIds: [answer.categoryId], primaryCategoryId: answer.categoryId }
        : {}),
    };
    const sizeOptions =
      answer.sizes.length > 0 ? await this.sizeOptions(shop.id, answer.sizes) : null;
    const designs = mediaIds.length >= 2 ? designsOf(answer, mediaIds.length) : [];
    if (designs.length >= 2) {
      const keyed = designs.map((design) => ({ ...design, key: randomUUID() }));
      const designAttributeId = (await this.presets.productDefaults(shop, null)).designAttributeId;
      input.photos = mediaIds.map((mediaId, index) => ({
        mediaId,
        design: keyed.find((design) => design.photos.includes(index))?.key ?? null,
      }));
      input.designs = keyed.map((design) => ({ key: design.key, name: design.name }));
      input.variantAttributes = [
        { attributeId: designAttributeId, optionIds: keyed.map((design) => design.key) },
        ...(sizeOptions
          ? [{ attributeId: sizeOptions.attributeId, optionIds: sizeOptions.optionIds }]
          : []),
      ];
      input.variants = keyed.flatMap((design) =>
        sizeOptions
          ? sizeOptions.optionIds.map((optionId) => ({ optionIds: [design.key, optionId] }))
          : [{ optionIds: [design.key] }],
      );
    } else {
      if (mediaIds.length > 0) input.imageIds = [...mediaIds];
      if (sizeOptions) {
        input.variantAttributes = [
          { attributeId: sizeOptions.attributeId, optionIds: sizeOptions.optionIds },
        ];
        input.variants = sizeOptions.optionIds.map((optionId) => ({ optionIds: [optionId] }));
      }
    }
    if (pay.accept) input.overLimit = pay.accept;
    const made = await this.products.createPaying(
      { ...catalogueShopOf(shop), canPay: pay.canPay },
      input,
      actor,
    );
    return { productId: made.product.id, credits: made.credits };
  }

  /** FC-73: the platform's Size attribute and the shop's options for these sizes, added when new (ATR-16). */
  private async sizeOptions(
    tenantId: string,
    sizes: readonly string[],
  ): Promise<{ attributeId: string; optionIds: string[] } | null> {
    const all = await this.attributes.list(tenantId, false);
    const size = all.find((attribute) => attribute.name.toLowerCase() === SIZE_ATTRIBUTE);
    if (!size) return null;
    const options = await this.attributes.addOptions(tenantId, size.id, { values: [...sizes] });
    return { attributeId: size.id, optionIds: options.map((option) => option.id) };
  }

  private async finish(
    tenantId: string,
    post: SelectFacebookPost,
    values: Parameters<FacebookImportStore['updatePost']>[3],
  ): Promise<void> {
    await this.store.run(tenantId, (tx) =>
      this.store.updatePost(tx, tenantId, post.fbPostId, { attempts: 0, error: null, ...values }),
    );
  }

  private async setStatus(
    run: SelectFacebookImportRun,
    status: 'running' | 'paused' | 'stopped',
    reason: string | null,
  ): Promise<void> {
    await this.store.run(run.tenantId, (tx) =>
      this.store.updateRun(tx, run.tenantId, run.id, {
        status,
        pausedReason: reason,
        counts: {
          ...run.counts,
          pausedAt: status === 'paused' ? new Date().toISOString() : undefined,
        },
      }),
    );
  }

  private async queueVideo(tenantId: string, productId: string, mediaId: string): Promise<void> {
    const job: FacebookImportVideoJob = { tenantId, productId, mediaId };
    await this.store.run(tenantId, (tx) =>
      this.jobs.enqueue(tx, QueueName.FacebookImportVideo, job, { singletonKey: mediaId }),
    );
  }
}

const SYSTEM_ACTOR: CatalogueActor = { userId: null, ip: null };

/** FC-29, FC-74: the AI's colour map when it passed the checks, else every photo a design. */
export function designsOf(
  answer: Pick<FacebookPostAnswer, 'designs'>,
  photoCount: number,
): { name: string; photos: number[] }[] {
  if (answer.designs.length >= 2) return answer.designs;
  return Array.from({ length: photoCount }, (_, index) => ({
    name: `ডিজাইন ${banglaNumber(index + 1)}`,
    photos: [index],
  }));
}

export function banglaNumber(value: number): string {
  return String(value)
    .split('')
    .map((digit) => BANGLA_DIGITS[Number(digit)] ?? digit)
    .join('');
}

export function catalogueShopOf(shop: TenantSummary): CatalogueShop {
  return {
    id: shop.id,
    state: shop.state,
    planLimits: shop.planLimits,
    businessType: shop.businessType,
  };
}

function isLimit(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === 'plan_limit_reached' ||
      error.messageKey === 'InsufficientBalance' ||
      error.messageKey === 'BalanceFrozen' ||
      // OQ-P3: a product that would take more than is left of the seller's yes on the import's total.
      error.messageKey === 'OverLimitAmountChanged')
  );
}

function emptyAnswer(): FacebookPostAnswer {
  return {
    isProduct: true,
    notProductReason: null,
    name: null,
    price: null,
    photoPrice: null,
    prices: [],
    sizes: [],
    designs: [],
    categoryId: null,
    aiFields: [],
  };
}
