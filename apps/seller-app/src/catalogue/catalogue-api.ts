import { ApiClientError, type ApiClient } from '@lytronix/api-client';
import type {
  Attribute,
  AttributeOption,
  CategorySummary,
  ComboQuote,
  DeliverySettings,
  MediaKind,
  MediaPurpose,
  MediaView,
  ProductDefaults,
  ProductDetail,
  ProductPage,
  ProductStock,
  SalesRead,
  StockHistoryPage,
  StorageUsage,
  UploadStarted,
} from './model';
import { withIdsFor, type EditPart } from './rules';
import { askStorage } from '../over-quota/limit-ask';
import type { OverLimitYes } from '../over-quota/model';
import { trialLimitOf } from '../over-quota/rules';

/** The file types the server takes (STO-04, STO-05), as the dashboard's file pickers ask for them. */
export const IMAGE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
export const VIDEO_TYPES: readonly string[] = ['video/mp4', 'video/webm'];

/** What an edit's save came to: the product as the last saved part left it, each part refused with why (PD-16). */
export interface EditOutcome {
  product: ProductDetail | null;
  refused: { part: EditPart['part']; error: unknown }[];
}

/**
 * The dashboard API calls the catalogue's screens make (PR C), through the app's session. No route is new; each is the
 * one the dashboard makes for the same screen (apps/dashboard/src/api/products.ts, catalogue.ts, attributes.ts,
 * stock.ts, sales.ts, media.ts, delivery.ts, samples.ts).
 */
export class CatalogueApi {
  constructor(private readonly api: ApiClient) {}

  list(query: string): Promise<ProductPage> {
    return this.api.get<ProductPage>(`/products?${query}`);
  }

  product(id: string): Promise<ProductDetail> {
    return this.api.get<ProductDetail>(`/products/${encodeURIComponent(id)}`);
  }

  stock(id: string): Promise<ProductStock> {
    return this.api.get<ProductStock>(`/products/${encodeURIComponent(id)}/stock`);
  }

  sales(id: string, from: string, to: string): Promise<SalesRead> {
    const params = new URLSearchParams({
      dateFrom: from,
      dateTo: to,
      bucket: 'month',
      productId: id,
    });
    return this.api.get<SalesRead>(`/sales?${params.toString()}`);
  }

  /** D-16: how many orders name the product (its orders list's total). */
  orderCount(id: string): Promise<number> {
    const params = new URLSearchParams({ productId: id, limit: '1' });
    return this.api
      .get<{ total: number }>(`/orders?${params.toString()}`)
      .then((page) => page.total);
  }

  history(id: string, variantId: string): Promise<StockHistoryPage> {
    return this.api.get<StockHistoryPage>(
      `/products/${encodeURIComponent(id)}/variants/${encodeURIComponent(variantId)}/stock-history?page=1`,
    );
  }

  categories(): Promise<CategorySummary[]> {
    return this.api.get<CategorySummary[]>('/categories');
  }

  defaults(categoryId: string | null): Promise<ProductDefaults> {
    return this.api.get<ProductDefaults>(
      `/product-defaults${categoryId ? `?categoryId=${encodeURIComponent(categoryId)}` : ''}`,
    );
  }

  attributes(): Promise<Attribute[]> {
    return this.api.get<Attribute[]>('/attributes');
  }

  /** ATR-16: sizes added at once; one the shop already sees comes back as it is. */
  addOptions(attributeId: string, values: string[]): Promise<AttributeOption[]> {
    return this.api.post<AttributeOption[]>(
      `/attributes/${encodeURIComponent(attributeId)}/options/batch`,
      { values },
    );
  }

  /** PF-05: a shop's own attribute, one whose values split a product (ATR-01). */
  createAttribute(name: string): Promise<Attribute> {
    return this.api.post<Attribute>('/attributes', { name, dataType: 'enum_single' });
  }

  /** PF-09, PF-10 (ATR-18): a shop's own value's swatch, a colour or a picture, the other cleared. */
  paintOption(
    attributeId: string,
    optionId: string,
    swatch: { swatchColor: string | null; swatchImageId: string | null },
  ): Promise<AttributeOption> {
    return this.api.patch<AttributeOption>(
      `/attributes/${encodeURIComponent(attributeId)}/options/${encodeURIComponent(optionId)}`,
      swatch,
    );
  }

  delivery(): Promise<DeliverySettings> {
    return this.api.get<DeliverySettings>('/delivery-zones');
  }

  storage(): Promise<StorageUsage> {
    return this.api.get<StorageUsage>('/media/usage');
  }

  /** OQ-P1, OQ-P8: past the plan's products or storage, the seller's yes on the sheet (the credits it showed). */
  create(body: unknown, overLimit?: OverLimitYes): Promise<ProductDetail> {
    return this.api.post<ProductDetail>(
      '/products',
      overLimit ? { ...(body as Record<string, unknown>), overLimit } : body,
    );
  }

  /** CMB-01: a combo's own fields and parts, changed. */
  patch(id: string, body: Record<string, unknown>): Promise<ProductDetail> {
    return this.api.patch<ProductDetail>(`/products/${encodeURIComponent(id)}`, body);
  }

  comboQuote(body: unknown): Promise<ComboQuote> {
    return this.api.post<ComboQuote>('/products/combo-quote', body);
  }

  /** OQ-P3: a duplicate is adding; past the plan, the same sheet's yes. */
  duplicate(id: string, overLimit?: OverLimitYes): Promise<ProductDetail> {
    return this.api.post<ProductDetail>(
      `/products/${encodeURIComponent(id)}/duplicate`,
      overLimit ? { overLimit } : undefined,
    );
  }

  /** PRD-13: archived, or deleted for good with `hard`. */
  remove(id: string, hard: boolean): Promise<unknown> {
    return this.api.delete(`/products/${encodeURIComponent(id)}${hard ? '?hard=true' : ''}`);
  }

  restore(id: string): Promise<ProductDetail> {
    return this.api.post<ProductDetail>(`/products/${encodeURIComponent(id)}/restore`);
  }

  /** D-37 (#471): the sample products away for good, as opening the web's add form does. */
  removeSamples(): Promise<unknown> {
    return this.api.delete('/samples');
  }

  /**
   * One Save of an edit: each changed part by its own request, in turn (agreed for Slice 11.7a, point 7). The photos go
   * before the variants, which then name each new design by the id it took (PD-16); a part refused leaves the rest.
   * OQ-P9: new photos past the plan's storage carry the seller's yes (`overLimit`) once the sheet asked.
   */
  async save(
    id: string,
    parts: readonly EditPart[],
    overLimit?: OverLimitYes,
  ): Promise<EditOutcome> {
    const outcome: EditOutcome = { product: null, refused: [] };
    const path = `/products/${encodeURIComponent(id)}`;
    let designIds = new Map<string, string>();
    let photosRefused = false;
    for (const each of parts) {
      try {
        switch (each.part) {
          case 'fields':
            outcome.product = await this.api.patch<ProductDetail>(path, each.body);
            break;
          case 'images': {
            const answered = await this.api.put<ProductDetail>(
              `${path}/images`,
              overLimit ? { ...each.body, overLimit } : each.body,
            );
            designIds = new Map(
              each.body.designs
                .filter((design) => !('id' in design))
                .flatMap((design) => {
                  const photo = each.body.photos.find((one) => one.design === design.key)?.mediaId;
                  const found = answered.images.find((image) => image.id === photo)?.designId;
                  return found ? [[design.key, found] as const] : [];
                }),
            );
            outcome.product = answered;
            break;
          }
          case 'variants': {
            if (photosRefused) throw new Error('photos');
            const body = {
              variantAttributes: (each.body.variantAttributes as { optionIds: string[] }[]).map(
                (entry) => ({ ...entry, optionIds: withIdsFor(entry.optionIds, designIds) }),
              ),
              variants: (each.body.variants as { optionIds: string[] }[]).map((row) => ({
                ...row,
                optionIds: withIdsFor(row.optionIds, designIds),
              })),
            };
            outcome.product = await this.api.put<ProductDetail>(`${path}/variants`, body);
            break;
          }
          case 'zones':
            outcome.product = await this.api.put<ProductDetail>(
              `${path}/delivery-zones`,
              each.body,
            );
            break;
          case 'chart':
            if (each.body === null) await this.api.delete(`${path}/size-chart`);
            else await this.api.put(`${path}/size-chart`, each.body);
            break;
          case 'video':
            outcome.product = await this.api.put<ProductDetail>(
              `${path}/video`,
              overLimit ? { ...(each.body as Record<string, unknown>), overLimit } : each.body,
            );
            break;
        }
      } catch (error) {
        outcome.refused.push({ part: each.part, error });
        if (each.part === 'images') photosRefused = true;
      }
    }
    return outcome;
  }

  /**
   * MED-03, the dashboard's MediaUpload: the upload asked for with the file's details, the file sent to the link given,
   * the server told it was sent, then waited on until it is prepared. The file is read from the phone (a camera shot,
   * a gallery pick or a shared photo, `file://` or `content://`) as a blob.
   */
  async upload(
    uri: string,
    purpose: MediaPurpose,
    onStage: (stage: 'sending' | 'preparing') => void = () => undefined,
    /** What the camera, the picker or the share said the file is, should the phone not say it again. */
    mime = '',
  ): Promise<MediaView> {
    const file = await (await fetch(uri)).blob();
    const contentType = file.type || mime;
    const kind: MediaKind = VIDEO_TYPES.includes(contentType) ? 'video' : 'image';
    if (!IMAGE_TYPES.includes(contentType) && !VIDEO_TYPES.includes(contentType))
      throw new UploadRefused('not_supported');
    // OQ-S1, OQ-S4: an upload outside a product past the plan's storage asks (the shop's host) and goes on with the
    // seller's yes; product photos are never refused here, their storage is charged with the product's save (OQ-P8).
    // OQ-S4 on a trial: past its storage, every upload (product photos too) asks with the trial's one way, a plan.
    const refused = { trial: false };
    const start = (overLimit?: OverLimitYes): Promise<UploadStarted> =>
      this.api
        .post<UploadStarted>('/media/uploads', {
          kind,
          contentType,
          bytes: file.size,
          purpose,
          ...(overLimit ? { overLimit } : {}),
        })
        .catch((error: unknown) => {
          if (trialLimitOf(error)) refused.trial = true;
          throw error;
        });
    const asker = askStorage();
    const started = asker ? await asker(start) : await start();
    if (started === null) throw new UploadRefused(refused.trial ? 'trial_full' : 'storage_full');
    onStage('sending');
    const sent = await fetch(started.upload.url, {
      method: started.upload.method,
      headers: started.upload.headers,
      body: file,
    }).then(
      (answer) => answer.ok,
      () => false,
    );
    if (!sent) throw new UploadRefused('not_uploaded');
    onStage('preparing');
    let media = await this.api.post<MediaView>(
      `/media/${encodeURIComponent(started.media.id)}/finish`,
    );
    const poll = kind === 'video' ? { everyMs: 5000, looks: 120 } : { everyMs: 1500, looks: 40 };
    for (let look = 0; media.status === 'processing' && look < poll.looks; look += 1) {
      await new Promise((done) => setTimeout(done, poll.everyMs));
      media = await this.api.get<MediaView>(`/media/${encodeURIComponent(started.media.id)}`);
    }
    if (media.status !== 'ready') throw new UploadRefused(media.failure ?? 'processing_failed');
    return media;
  }
}

/** An upload the server refused once it looked at the file, with its reason (not_supported, too_large, ...). */
export class UploadRefused extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

/** Why an upload failed: the server's own reason, a size or type the request was refused for, full storage (STO-03). */
export function refusalOf(error: unknown): string {
  if (error instanceof UploadRefused) return error.reason;
  if (error instanceof ApiClientError) {
    if (error.code === 'plan_limit_reached') return 'storage_full';
    const fields = error.fieldProblems();
    if ('bytes' in fields) return 'too_large';
    if ('contentType' in fields) return 'not_supported';
  }
  return 'not_uploaded';
}
