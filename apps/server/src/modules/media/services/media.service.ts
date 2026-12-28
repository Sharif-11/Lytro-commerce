import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import {
  AuditAction,
  BRAND_ICON_MIN_PX,
  FieldProblemCode,
  MediaKind,
  MediaPurpose,
  MediaStatus,
  Permission,
  QueueName,
  ServerFieldProblemCode,
  UsageMetric,
  brandIconFits,
  creditsOf,
  RateKey,
  rateTimes,
  storageOverMb,
  type MediaListQuery,
  type StartUploadInput,
} from '@lytronix/validators';
import { ApiError, FieldsError } from '../../../common/api-error';
import { StorageUnavailable } from '../../../common/errors/media-refused';
import type { MessageKey } from '../../../common/i18n/message-key';
import { MediaLinks, mediaKeys, type ImageView } from '../../../common/media-links';
import { OverLimitCharges, trialLimitReached } from '../../balance/services/over-limit-charges';
import { CatalogueActivity } from '../../catalogue/services/catalogue-activity';

/** OQ-P8: a product's photo or video kept past the storage is paid for with the product's save, never at upload. */
export const PAID_WITH_PRODUCT: ReadonlySet<MediaPurpose> = new Set([
  MediaPurpose.ProductImage,
  MediaPurpose.ProductVideo,
]);
import { CatalogueImages, refuseUnattachable } from '../../catalogue/services/catalogue-images';
import { CatalogueVersion } from '../../catalogue/services/catalogue-version';
import type { CatalogueActor } from '../../catalogue/types/catalogue';
import type { JobQueue } from '../../shared/queue/ports/job-queue';
import { JOB_QUEUE } from '../../shared/queue/tokens';
import type { MediaStorage, SignedUpload } from '../ports/media-storage';
import type { MediaStore } from '../ports/media-store';
import { MEDIA_STORAGE, MEDIA_STORE } from '../tokens';
import type {
  BiggestMedia,
  MediaDetail,
  MediaObjectRecord,
  MediaPage,
  MediaRecord,
  MediaView,
  StorageUsage,
  UploadStarted,
} from '../types/media';
import { MB, MediaLimits } from './media-limits';
import { CatalogueWrites } from '../../catalogue/services/catalogue-writes';

// MED-03: the link a browser sends its file to lasts 15 minutes.
const UPLOAD_LINK_SECONDS = 15 * 60;
// MED-11: how long the shop is told to wait before trying again while the store is away.
const RETRY_AFTER_SECONDS = 60;

/** The job that processes one sent file (MED-03). */
export interface MediaProcessPayload {
  tenantId: string;
  mediaId: string;
}

/** The job that removes stored files (MED-07, MED-09): these keys, or everything under a shop's prefix (LIF-19). */
export type MediaDeletePayload = { keys: string[] } | { prefix: string };

// MED-03, STF-11: what starting, finishing or deleting media of each purpose needs: the logo is a shop setting,
// everything else is the catalogue's.
export const MEDIA_PURPOSE_PERMISSION: Readonly<Record<MediaPurpose, Permission>> = {
  [MediaPurpose.ProductImage]: Permission.ProductsManage,
  [MediaPurpose.ProductVideo]: Permission.ProductsManage,
  [MediaPurpose.CategoryImage]: Permission.ProductsManage,
  [MediaPurpose.SwatchImage]: Permission.ProductsManage,
  [MediaPurpose.SizeChartImage]: Permission.ProductsManage,
  [MediaPurpose.ShopLogo]: Permission.SettingsManage,
};

// MED-03: the place an upload names, and the message when it is not there.
const TARGETS: Partial<
  Record<MediaPurpose, { kind: 'product' | 'category' | 'option'; notFound: MessageKey }>
> = {
  [MediaPurpose.ProductImage]: { kind: 'product', notFound: 'ProductNotFound' },
  [MediaPurpose.ProductVideo]: { kind: 'product', notFound: 'ProductNotFound' },
  [MediaPurpose.CategoryImage]: { kind: 'category', notFound: 'CategoryNotFound' },
  [MediaPurpose.SwatchImage]: { kind: 'option', notFound: 'OptionNotFound' },
};

/**
 * MED-03, MED-09, STO-01 to STO-03, STO-07, TEN-16: a shop's media. An upload starts with only the file's details --
 * checked against the per-file limit, the shop's storage and the place it is for -- and is answered with a link the
 * browser sends the file to; finishing hands the file to the processing job. Deleting an item removes it from
 * everywhere it shows at once; its stored files go in the deletion job.
 */
@Injectable()
export class MediaService {
  private readonly logger = new Logger('Media');

  constructor(
    @Inject(MEDIA_STORE) private readonly store: MediaStore,
    @Inject(MEDIA_STORAGE) private readonly storage: MediaStorage,
    @Inject(JOB_QUEUE) private readonly jobs: JobQueue,
    @Inject(MediaLimits) private readonly limits: MediaLimits,
    @Inject(OverLimitCharges) private readonly charges: OverLimitCharges,
    @Inject(MediaLinks) private readonly links: MediaLinks,
    @Inject(CatalogueImages) private readonly images: CatalogueImages,
    @Inject(CatalogueActivity) private readonly activity: CatalogueActivity,
    @Inject(CatalogueVersion) private readonly version: CatalogueVersion,
    @Inject(CatalogueWrites) private readonly writes: CatalogueWrites,
  ) {}

  async startUpload(
    tenantId: string,
    input: StartUploadInput,
    actor: CatalogueActor,
    canPay = true,
  ): Promise<UploadStarted> {
    // STO-04, STO-05: the largest file of its kind.
    const maxMb = await this.limits.maxMb(input.kind);
    if (input.bytes > maxMb * MB) {
      throw new FieldsError([
        {
          field: 'bytes',
          problem: FieldProblemCode.TooLarge,
          messageKey: input.kind === MediaKind.Video ? 'VideoTooLarge' : 'ImageTooLarge',
          params: { mb: maxMb },
          max: maxMb * MB,
        },
      ]);
    }
    const who = await this.activity.resolve(tenantId, actor);
    const id = randomUUID();
    const uploadKey = `${tenantId}/${id}`;
    return this.store.run(async (tx) => {
      if (input.targetId !== undefined) {
        await this.refuseMissingTarget(tx, tenantId, input.purpose, input.targetId);
      }
      // STO-03, OQ-S4: past the plan's storage it is kept for credits, with the seller's yes (or the shop's switch); a
      // product's photo or video is paid for with the product's save (OQ-P8). Checked again with the stored sizes.
      const overLimitCredits = await this.storageYesWithin(tx, tenantId, input, canPay);
      const row = await this.store.insertMedia(tx, tenantId, {
        id,
        kind: input.kind,
        purpose: input.purpose,
        targetId: input.targetId ?? null,
        uploadKey,
        contentType: input.contentType,
        declaredBytes: input.bytes,
        overLimitCredits,
        createdBy: who.id,
      });
      const upload = await this.signed(uploadKey, input.contentType, input.bytes);
      return { media: this.view(tenantId, row, []), upload };
    });
  }

  /** MED-03: the file was sent; it is processed in the background. Finishing again, or a finished item, changes nothing. */
  async finishUpload(tenantId: string, id: string): Promise<MediaView> {
    return this.store.run(async (tx) => {
      const row = await this.store.lockMedia(tx, tenantId, id);
      if (!row) throw new ApiError('not_found', 'MediaNotFound', {});
      if (row.status !== MediaStatus.Uploading) {
        return this.view(tenantId, row, await this.store.listObjects(tx, tenantId, [id]));
      }
      await this.store.markProcessing(tx, tenantId, id);
      const payload: MediaProcessPayload = { tenantId, mediaId: id };
      // Design point 2: videos queue apart, so one compresses at a time while images go two at a time.
      const queue =
        row.kind === MediaKind.Video ? QueueName.MediaProcessVideo : QueueName.MediaProcess;
      await this.jobs.enqueue(tx, queue, payload, { singletonKey: id });
      return this.view(tenantId, { ...row, status: MediaStatus.Processing }, []);
    });
  }

  /** MED-03, STF-11: what the item was uploaded for, which decides who may finish or delete it. */
  async purposeOf(tenantId: string, id: string): Promise<MediaPurpose> {
    const row = await this.store.run((tx) => this.store.findMedia(tx, tenantId, id));
    if (!row) throw new ApiError('not_found', 'MediaNotFound', {});
    return row.purpose;
  }

  /** MED-09: one item, and every place it shows, so deleting it can say what it leaves. */
  async get(tenantId: string, id: string): Promise<MediaDetail> {
    return this.store.run(async (tx) => {
      const row = await this.store.findMedia(tx, tenantId, id);
      if (!row) throw new ApiError('not_found', 'MediaNotFound', {});
      // In turn: the transaction's one connection runs one query at a time.
      const objects = await this.store.listObjects(tx, tenantId, [id]);
      const uses = await this.store.usesOf(tx, tenantId, id);
      return { ...this.view(tenantId, row, objects), uses };
    });
  }

  /**
   * OVER-QUOTA-ORDERS-DESIGN OQ-D9 ("বড় ফাইলগুলো"): the shop's files, the biggest first, each with where it is used, so
   * the seller can delete the few that lower its storage most.
   */
  async biggest(tenantId: string, limit: number): Promise<BiggestMedia[]> {
    return this.store.run(async (tx) => {
      const rows = await this.store.biggest(tx, tenantId, limit);
      const objects = await this.store.listObjects(
        tx,
        tenantId,
        rows.map((row) => row.id),
      );
      const out: BiggestMedia[] = [];
      // In turn: the transaction's one connection runs one query at a time.
      for (const row of rows) {
        const uses = await this.store.usesOf(tx, tenantId, row.id);
        const usedBy = await this.store.usedByOf(tx, tenantId, row.id);
        out.push({
          ...this.view(
            tenantId,
            row,
            objects.filter((object) => object.mediaId === row.id),
          ),
          uses,
          usedBy,
        });
      }
      return out;
    });
  }

  /** MED-09: the shop's ready media, newest first. */
  async list(tenantId: string, query: MediaListQuery): Promise<MediaPage> {
    return this.store.run(async (tx) => {
      const { rows, total } = await this.store.listReady(tx, tenantId, {
        kind: query.kind ?? null,
        offset: (query.page - 1) * query.limit,
        limit: query.limit,
      });
      const objects = await this.store.listObjects(
        tx,
        tenantId,
        rows.map((row) => row.id),
      );
      return {
        media: rows.map((row) =>
          this.view(
            tenantId,
            row,
            objects.filter((object) => object.mediaId === row.id),
          ),
        ),
        page: query.page,
        limit: query.limit,
        total,
        pages: Math.ceil(total / query.limit),
      };
    });
  }

  /** STO-01, STO-02: what the shop stores now, and its limit. */
  async usage(tenantId: string): Promise<StorageUsage> {
    return this.store.run(async (tx) => {
      // In turn: the transaction's one connection runs one query at a time.
      const usedBytes = await this.store.storedBytes(tx, tenantId);
      const limitMb = await this.limits.storageMb(tx, tenantId, usedBytes);
      const [imageMaxMb, videoMaxMb] = await Promise.all([
        this.limits.maxMb(MediaKind.Image),
        this.limits.maxMb(MediaKind.Video),
      ]);
      return {
        usedBytes,
        limitBytes: limitMb === null ? null : limitMb * MB,
        imageMaxMb,
        videoMaxMb,
      };
    });
  }

  /**
   * MED-09, STO-07: deletes the item -- it leaves every product, category, swatch, logo and brand image it showed on,
   * and an image size chart goes with its image -- so usage drops at once; its stored files go in the deletion job
   * (MED-07). ATR-20 (PD-8): a photo an order shows is kept while any order does, so the order never loses it.
   */
  async delete(tenantId: string, id: string, actor: CatalogueActor): Promise<void> {
    const who = await this.activity.resolve(tenantId, actor);
    await this.writes.run(tenantId, async (tx) => {
      const row = await this.store.lockMedia(tx, tenantId, id);
      if (!row) throw new ApiError('not_found', 'MediaNotFound', {});
      const uses = await this.store.usesOf(tx, tenantId, id);
      if (uses.pastOrders > 0) {
        throw new ApiError(
          'conflict',
          'MediaKeptForOrders',
          { count: uses.pastOrders },
          undefined,
          {
            count: uses.pastOrders,
          },
        );
      }
      const keys = await this.store.deleteMedia(tx, tenantId, id);
      if (keys.length > 0) {
        const payload: MediaDeletePayload = { keys };
        await this.jobs.enqueue(tx, QueueName.MediaDelete, payload);
      }
      await this.activity.record(
        tx,
        tenantId,
        who,
        AuditAction.MediaDeleted,
        { type: 'media', id },
        { kind: row.kind, purpose: row.purpose, uses },
      );
      // CCH-02: what the public pages show changed only when it showed somewhere. A brand image needs no bump: the
      // identity's own version is drawn from what it shows (BRN-07), so it moves by itself. The shop's icon and the
      // storefront design's photos show on its pages (SB-5, SB-14), so their pages go from the edge with the bump.
      const shown =
        uses.products + uses.videos + uses.categories + uses.swatches + uses.sizeCharts > 0 ||
        uses.logo ||
        uses.icon ||
        uses.storefront;
      if (shown) await this.version.bump(tx, tenantId);
    });
  }

  /** SB-5: the shop's icon, or null to make it from the logo (or the monogram). */
  async iconOf(tenantId: string): Promise<ImageView | null> {
    return this.store.run(async (tx) => {
      const id = await this.store.shopIcon(tx, tenantId);
      return id === null ? null : ((await this.images.viewsOf(tx, tenantId, [id])).get(id) ?? null);
    });
  }

  /** SB-5, TEN-17: the shop's icon as stored (the processed WebP) with its fingerprint; null for none. */
  async iconImage(tenantId: string): Promise<{ hash: string; body: Buffer } | null> {
    const id = await this.store.run((tx) => this.store.shopIcon(tx, tenantId));
    return id === null ? null : this.imageFile(tenantId, id);
  }

  /** SB-5, TEN-17: the fingerprint of the shop's icon as stored, or null for none. */
  async iconFingerprint(tenantId: string): Promise<string | null> {
    return this.store.run(async (tx) => {
      const id = await this.store.shopIcon(tx, tenantId);
      if (id === null) return null;
      return (await this.store.findMedia(tx, tenantId, id))?.hash ?? null;
    });
  }

  /**
   * SB-5: sets the shop's icon -- on every plan -- to one of its ready images, square and at least BRAND_ICON_MIN_PX a
   * side, or none to make it from the logo. The browser tab and the installed app show it.
   */
  async setIcon(
    tenantId: string,
    mediaId: string | null,
    actor: CatalogueActor,
  ): Promise<ImageView | null> {
    const who = await this.activity.resolve(tenantId, actor);
    return this.writes.run(tenantId, async (tx) => {
      if (mediaId !== null) {
        const media = await this.store.findMedia(tx, tenantId, mediaId);
        if (media?.status !== MediaStatus.Ready || media.kind !== MediaKind.Image) {
          throw new FieldsError([
            {
              field: 'mediaId',
              problem: ServerFieldProblemCode.NotFound,
              messageKey: 'MediaNotAttachable',
            },
          ]);
        }
        if (!brandIconFits(media.width ?? 0, media.height ?? 0)) {
          throw new FieldsError([
            {
              field: 'mediaId',
              problem: ServerFieldProblemCode.OutOfRange,
              messageKey: 'BrandIconNotSquare',
              params: { min: BRAND_ICON_MIN_PX },
            },
          ]);
        }
      }
      try {
        await this.store.setShopIcon(tx, tenantId, mediaId);
      } catch (error) {
        refuseUnattachable(error, 'mediaId');
      }
      await this.activity.record(
        tx,
        tenantId,
        who,
        AuditAction.ShopIconSaved,
        { type: 'tenant', id: tenantId },
        { mediaId },
      );
      await this.version.bump(tx, tenantId);
      return mediaId === null
        ? null
        : ((await this.images.viewsOf(tx, tenantId, [mediaId])).get(mediaId) ?? null);
    });
  }

  /** TEN-16: the shop's logo, or null for its monogram. */
  async logoOf(tenantId: string): Promise<ImageView | null> {
    return this.store.run(async (tx) => {
      const id = await this.store.shopLogo(tx, tenantId);
      return id === null ? null : ((await this.images.viewsOf(tx, tenantId, [id])).get(id) ?? null);
    });
  }

  /** TEN-16, TEN-17: the fingerprint of the shop's logo as stored, or null for its monogram. */
  logoFingerprint(tenantId: string): Promise<string | null> {
    return this.store.run(async (tx) => (await this.logoRecord(tx, tenantId))?.hash ?? null);
  }

  /**
   * TEN-17: the shop's logo as stored (the processed WebP) with its fingerprint, for the installed app's icon; null for
   * its monogram, or when the file cannot be found.
   */
  async logoImage(tenantId: string): Promise<{ hash: string; body: Buffer } | null> {
    const record = await this.store.run((tx) => this.logoRecord(tx, tenantId));
    return record ? this.storedImage(tenantId, record) : null;
  }

  /**
   * TEN-17, BRN-02: one of the shop's ready images as stored (the processed WebP), for an installed app's icon; null
   * when it is not a ready image of the shop's, or its file cannot be found.
   */
  async imageFile(
    tenantId: string,
    mediaId: string,
  ): Promise<{ hash: string; body: Buffer } | null> {
    const media = await this.store.run((tx) => this.store.findMedia(tx, tenantId, mediaId));
    if (media?.status !== MediaStatus.Ready || media.kind !== MediaKind.Image || !media.hash)
      return null;
    return this.storedImage(tenantId, { id: media.id, hash: media.hash });
  }

  private async storedImage(
    tenantId: string,
    record: { id: string; hash: string },
  ): Promise<{ hash: string; body: Buffer } | null> {
    const body = await this.storage.readMedia(
      mediaKeys(MediaKind.Image, tenantId, record.id, record.hash).main,
    );
    return body ? { hash: record.hash, body } : null;
  }

  /** TEN-16: sets the shop's logo to one of its ready images, or none. */
  async setLogo(
    tenantId: string,
    mediaId: string | null,
    actor: CatalogueActor,
  ): Promise<ImageView | null> {
    const who = await this.activity.resolve(tenantId, actor);
    return this.writes.run(tenantId, async (tx) => {
      try {
        await this.store.setShopLogo(tx, tenantId, mediaId);
      } catch (error) {
        refuseUnattachable(error, 'mediaId');
      }
      await this.activity.record(
        tx,
        tenantId,
        who,
        AuditAction.ShopLogoSaved,
        { type: 'tenant', id: tenantId },
        { mediaId },
      );
      await this.version.bump(tx, tenantId);
      return mediaId === null
        ? null
        : ((await this.images.viewsOf(tx, tenantId, [mediaId])).get(mediaId) ?? null);
    });
  }

  /** The shop's logo record with its fingerprint, or null when it has none. */
  private async logoRecord(
    tx: Transaction,
    tenantId: string,
  ): Promise<{ id: string; hash: string } | null> {
    const id = await this.store.shopLogo(tx, tenantId);
    if (id === null) return null;
    const media = await this.store.findMedia(tx, tenantId, id);
    return media?.hash ? { id, hash: media.hash } : null;
  }

  private async refuseMissingTarget(
    tx: Transaction,
    tenantId: string,
    purpose: MediaPurpose,
    targetId: string,
  ): Promise<void> {
    const target = TARGETS[purpose];
    if (!target) return;
    if (!(await this.store.targetExists(tx, tenantId, { kind: target.kind, id: targetId }))) {
      throw new FieldsError([
        {
          field: 'targetId',
          problem: ServerFieldProblemCode.NotFound,
          messageKey: target.notFound,
        },
      ]);
    }
  }

  /**
   * STO-03, OVER-QUOTA-ORDERS-DESIGN OQ-S1, OQ-S4, OQ-S5: a file that won't fit the plan's storage is never refused for
   * it -- its part past the limit costs whole MB at the storage rate. Without the seller's yes (and with the shop's switch
   * off) it answers `plan_limit_reached` with the sheet's figures; the yes is checked against what it costs now and the
   * credits it needs. The most credits it may take is kept with the file, charged once it is stored (MediaProcessor).
   * A product's photo or video is never asked here: its product's save pays (OQ-P8). Null when nothing is due.
   */
  private async storageYesWithin(
    tx: Transaction,
    tenantId: string,
    input: StartUploadInput,
    canPay: boolean,
  ): Promise<number | null> {
    const stored = await this.store.storedBytes(tx, tenantId);
    const { limitMb, autoPay, trial } = await this.limits.storage(tx, tenantId, stored);
    const mb = storageOverMb(stored, input.bytes, limitMb);
    if (mb === 0) return null;
    // §3a (the owner, 2026-12-25): a trial is offered a plan only -- any upload past its storage, a product's photo or
    // video included (nothing is left for a save to pay), whoever sends it.
    if (trial) throw trialLimitReached('storage', limitMb);
    if (PAID_WITH_PRODUCT.has(input.purpose)) return null;
    const amount = rateTimes(await this.charges.rate(RateKey.StoragePerMb), mb);
    const credits = creditsOf(amount);
    if (credits === 0) return null;
    if (!canPay) throw new ApiError('forbidden', 'StorageOverLimitOwnerOnly', { limit: 'storage' });
    const held = await this.charges.heldWithin(tx, tenantId);
    const sheet = {
      metric: UsageMetric.Storage,
      storage_mb: limitMb,
      mb,
      credits,
      balance: creditsOf(held.amount),
    };
    const covered = !held.frozen && creditsOf(held.amount) >= credits;
    // OQ-S4 (the switch): paid without asking while the credits last; short, the sheet comes back with the top-up.
    if (input.overLimit === undefined && !(autoPay && covered)) {
      throw new ApiError('plan_limit_reached', 'StorageOverPayment', sheet, undefined, {
        mb: limitMb ?? 0,
      });
    }
    if (input.overLimit !== undefined && input.overLimit.credits < credits) {
      throw new ApiError('conflict', 'OverLimitAmountChanged', sheet);
    }
    await this.charges.requireWithin(tx, tenantId, amount);
    return input.overLimit?.credits ?? credits;
  }

  /** MED-11: the store being away answers 503 with when to try again, and nothing is kept. */
  private async signed(key: string, contentType: string, bytes: number): Promise<SignedUpload> {
    try {
      return await this.storage.signUpload(key, contentType, bytes, UPLOAD_LINK_SECONDS);
    } catch (error) {
      if (error instanceof StorageUnavailable) {
        // MED-11: operator alert, as a log line until alerting exists (OD-43): the media store cannot be reached.
        this.logger.error(
          `media storage unreachable while starting an upload: ${String(error.cause)}`,
        );
        throw new ApiError('service_unavailable', 'StorageUnavailable', {}, RETRY_AFTER_SECONDS);
      }
      throw error;
    }
  }

  private view(tenantId: string, row: MediaRecord, objects: MediaObjectRecord[]): MediaView {
    const urls =
      row.status === MediaStatus.Ready && row.hash !== null
        ? this.links.urls(row.kind, tenantId, row.id, row.hash)
        : null;
    return {
      id: row.id,
      kind: row.kind,
      status: row.status,
      purpose: row.purpose,
      width: row.width,
      height: row.height,
      bytes: objects.reduce((sum, object) => sum + object.bytes, 0),
      durationMs: row.durationMs,
      urls,
      failure: row.failure,
      createdAt: row.createdAt,
    };
  }
}
