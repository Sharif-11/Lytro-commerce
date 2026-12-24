import { Inject, Injectable } from '@nestjs/common';
import sharp from 'sharp';
import {
  IMAGE_CONTENT_TYPES,
  MediaKind,
  MediaPurpose,
  MediaStatus,
  VIDEO_CONTENT_TYPES,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import type { CatalogueActor } from '../../catalogue/types/catalogue';
import type { MediaStorage } from '../../media/ports/media-storage';
import { MB, MediaLimits } from '../../media/services/media-limits';
import { MediaProcessor } from '../../media/services/media-processor';
import { MediaService } from '../../media/services/media.service';
import { MEDIA_STORAGE } from '../../media/tokens';
import { FACEBOOK_PAGE_POSTS, type FacebookPagePosts } from '../ports/facebook-import-ports';

// FC-50: the AI reads small copies of the photos.
const AI_PHOTO_PX = 512;
// FC-29: a post's photos past this many are left out (a design each; the product page shows 50 at most).
export const MAX_POST_PHOTOS = 20;

/** FC-32: the shop's storage is ফুল; the import stops and the post stays new. */
export class ImportStorageFull extends Error {
  constructor() {
    super('import_storage_full');
    this.name = 'ImportStorageFull';
  }
}

/** One photo of a post, downloaded. */
export interface PostPhoto {
  body: Buffer;
  contentType: string;
  // FC-23: an 8×8 average hash, to find a re-post with the same photos.
  fingerprint: string;
  // FC-50: the small JPEG the AI reads.
  small: Buffer;
}

/**
 * FACEBOOK-CONNECT-PLAN FC-31, FC-32: a post's photos and video, downloaded at once from Facebook's expiring links (the
 * largest size offered) and stored in the shop's media library through the same steps a seller's upload takes, so they
 * count against storage and become WebP and MP4 as any other. Photos are ready before the product is made; a video is
 * processed in the background and attached when ready ("ভিডিও আসছে…").
 */
@Injectable()
export class PostMedia {
  constructor(
    @Inject(FACEBOOK_PAGE_POSTS) private readonly pagePosts: FacebookPagePosts,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(MEDIA_STORAGE) private readonly storage: MediaStorage,
    @Inject(MediaProcessor) private readonly processor: MediaProcessor,
    @Inject(MediaLimits) private readonly limits: MediaLimits,
  ) {}

  /** The post's photos, in its order; one gone or too big is left out. */
  async download(urls: readonly string[]): Promise<PostPhoto[]> {
    const maxBytes = (await this.limits.maxMb(MediaKind.Image)) * MB;
    const photos: PostPhoto[] = [];
    for (const url of urls.slice(0, MAX_POST_PHOTOS)) {
      const file = await this.pagePosts.download(url, maxBytes);
      if (!file) continue;
      const read = await this.read(file.body, file.contentType);
      if (read) photos.push(read);
    }
    return photos;
  }

  /**
   * FC-31: the photos stored as the shop's media, ready, in order. Storage ফুল (STO-03) undoes this post's photos and
   * throws ImportStorageFull (FC-32).
   */
  async store(
    tenantId: string,
    photos: readonly PostPhoto[],
    actor: CatalogueActor,
  ): Promise<string[]> {
    const ids: string[] = [];
    try {
      for (const photo of photos) {
        const id = await this.put(
          tenantId,
          MediaKind.Image,
          MediaPurpose.ProductImage,
          photo.body,
          photo.contentType,
          actor,
        );
        ids.push(id);
        await this.processor.process(tenantId, id);
        const ready = await this.media.get(tenantId, id);
        if (ready.status !== MediaStatus.Ready) throw new ImportStorageFull();
      }
      return ids;
    } catch (error) {
      await this.remove(tenantId, ids, actor);
      if (isStorageFull(error)) throw new ImportStorageFull();
      throw error;
    }
  }

  /** FC-31: the post's video, sent for processing; its id, or null when it is gone or too big. */
  async storeVideo(tenantId: string, url: string, actor: CatalogueActor): Promise<string | null> {
    const maxBytes = (await this.limits.maxMb(MediaKind.Video)) * MB;
    const file = await this.pagePosts.download(url, maxBytes);
    if (!file) return null;
    const contentType = VIDEO_CONTENT_TYPES.includes(file.contentType)
      ? file.contentType
      : 'video/mp4';
    try {
      const id = await this.put(
        tenantId,
        MediaKind.Video,
        MediaPurpose.ProductVideo,
        file.body,
        contentType,
        actor,
      );
      await this.media.finishUpload(tenantId, id);
      return id;
    } catch (error) {
      if (isStorageFull(error)) return null;
      throw error;
    }
  }

  /** FC-31: whether a post's video is ready to attach, still processing, or refused or deleted. */
  async videoState(tenantId: string, mediaId: string): Promise<'ready' | 'processing' | 'gone'> {
    try {
      const video = await this.media.get(tenantId, mediaId);
      if (video.status === MediaStatus.Ready) return 'ready';
      return video.status === MediaStatus.Processing || video.status === MediaStatus.Uploading
        ? 'processing'
        : 'gone';
    } catch (error) {
      if (error instanceof ApiError) return 'gone';
      throw error;
    }
  }

  /** FC-28: media the import made, deleted with their stored files; one an order shows is kept (ATR-20). */
  async remove(tenantId: string, ids: readonly string[], actor: CatalogueActor): Promise<void> {
    for (const id of ids) {
      try {
        await this.media.delete(tenantId, id, actor);
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
      }
    }
  }

  private async put(
    tenantId: string,
    kind: MediaKind,
    purpose: MediaPurpose,
    body: Buffer,
    contentType: string,
    actor: CatalogueActor,
  ): Promise<string> {
    const started = await this.media.startUpload(
      tenantId,
      { kind, purpose, contentType, bytes: body.length },
      actor,
    );
    await this.storage.putUpload(`${tenantId}/${started.media.id}`, body, contentType);
    if (kind === MediaKind.Image) await this.media.finishUpload(tenantId, started.media.id);
    return started.media.id;
  }

  /** A photo as stored (a JPEG when Facebook sent another kind), its fingerprint and its small copy. */
  private async read(body: Buffer, contentType: string): Promise<PostPhoto | null> {
    try {
      const image = sharp(body, { failOn: 'error' }).rotate();
      const stored = IMAGE_CONTENT_TYPES.includes(contentType)
        ? { body, contentType }
        : { body: await image.clone().jpeg({ quality: 90 }).toBuffer(), contentType: 'image/jpeg' };
      const small = await image
        .clone()
        .resize(AI_PHOTO_PX, AI_PHOTO_PX, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 70 })
        .toBuffer();
      return { ...stored, small, fingerprint: await fingerprintOf(body) };
    } catch {
      return null;
    }
  }
}

/** FC-23: an 8×8 grey average hash, as 16 hex digits. */
export async function fingerprintOf(body: Buffer): Promise<string> {
  const pixels = await sharp(body)
    .rotate()
    .resize(8, 8, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer();
  const mean = pixels.reduce((sum, value) => sum + value, 0) / pixels.length;
  let bits = 0n;
  for (const value of pixels) bits = (bits << 1n) | (value >= mean ? 1n : 0n);
  return bits.toString(16).padStart(16, '0');
}

function isStorageFull(error: unknown): boolean {
  return (
    error instanceof ImportStorageFull ||
    (error instanceof ApiError &&
      (error.messageKey === 'StorageLimitReached' ||
        // OVER-QUOTA-ORDERS-DESIGN §3a: a trial's storage is full -- only a plan gives room, so the import stops (FC-32).
        (error.messageKey === 'TrialLimitReached' && error.details['limit'] === 'storage')))
  );
}
