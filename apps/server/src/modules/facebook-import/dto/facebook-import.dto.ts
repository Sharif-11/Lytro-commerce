import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  aiImportReportQuerySchema,
  aiImportSettingsSchema,
  FACEBOOK_DRAFT_REASONS,
  FACEBOOK_IMPORT_RUN_STATUSES,
  FACEBOOK_SKIP_REASONS,
  facebookImportEstimateQuerySchema,
  facebookImportPriceSchema,
  facebookImportStartSchema,
} from '@lytronix/validators';

const image = z.object({
  id: z.string(),
  urls: z.object({ main: z.string(), thumbnail: z.string() }),
});

const runSchema = z.object({
  id: z.string(),
  status: z.enum(FACEBOOK_IMPORT_RUN_STATUSES),
  pausedReason: z.string().nullable(),
  withoutAi: z.boolean(),
  periodDays: z.number(),
  autoPublish: z.boolean(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  undoneAt: z.string().nullable(),
  counts: z.object({
    read: z.number(),
    products: z.number(),
    live: z.number(),
    drafts: z.number(),
    skipped: z.number(),
    duplicates: z.number(),
    failed: z.number(),
    waiting: z.number(),
  }),
  spend: z.object({
    aiRead: z.number(),
    chargedBdt: z.string(),
    fromAllowanceBdt: z.string(),
    fromBalanceBdt: z.string(),
  }),
  liveProducts: z.array(
    z.object({
      productId: z.string(),
      name: z.string(),
      price: z.string(),
      image: image.nullable(),
    }),
  ),
  undoable: z.boolean(),
});

export class FacebookImportStartDto extends createZodDto(facebookImportStartSchema) {}
export class FacebookImportPriceDto extends createZodDto(facebookImportPriceSchema) {}
export class FacebookImportEstimateQueryDto extends createZodDto(
  facebookImportEstimateQuerySchema,
) {}
export class AiImportSettingsDto extends createZodDto(aiImportSettingsSchema) {}
export class AiImportReportQueryDto extends createZodDto(aiImportReportQuerySchema) {}

export class FacebookImportRunDto extends createZodDto(runSchema) {}

export class FacebookImportPageDto extends createZodDto(
  z.object({
    connected: z.boolean(),
    pageName: z.string().nullable(),
    ai: z.object({
      on: z.boolean(),
      priceBdt: z.string(),
      monthlyBdt: z.string().nullable(),
      freeLeftBdt: z.string(),
      trialPosts: z.number().nullable(),
      trialPostsLeft: z.number().nullable(),
      payAsYouGo: z.boolean(),
    }),
    current: runSchema.nullable(),
    drafts: z.number(),
  }),
) {}

export class FacebookImportEstimateDto extends createZodDto(
  z.object({
    posts: z.number(),
    leftOut: z.number(),
    photos: z.number(),
    videos: z.number(),
    storageBytes: z.number(),
    storageLeftBytes: z.number().nullable(),
    aiPosts: z.number(),
    spend: z.object({ totalBdt: z.string(), fromFreeBdt: z.string(), fromBalanceBdt: z.string() }),
    // OVER-QUOTA-ORDERS-DESIGN OQ-P3: the import's one total past the plan, in whole credits; null when none.
    overLimit: z
      .object({
        limit: z.number().int().nullable(),
        products: z.number().int(),
        product: z.number().int(),
        storageMb: z.number().int(),
        storage: z.number().int(),
        limitMb: z.number().int().nullable(),
        total: z.number().int(),
        balance: z.number().int(),
      })
      .nullable(),
  }),
) {}

export class FacebookDraftListDto extends createZodDto(
  z.array(
    z.object({
      postId: z.string(),
      runId: z.string().nullable(),
      reason: z.enum(FACEBOOK_DRAFT_REASONS).nullable(),
      name: z.string().nullable(),
      price: z.string().nullable(),
      prices: z.array(z.string()),
      photoPrice: z.string().nullable(),
      sizes: z.array(z.string()),
      designs: z.array(z.string()),
      message: z.string(),
      permalink: z.string().nullable(),
      image: image.nullable(),
      aiFields: z.array(z.string()),
    }),
  ),
) {}

export class FacebookSkippedListDto extends createZodDto(
  z.array(
    z.object({
      postId: z.string(),
      reason: z.enum(FACEBOOK_SKIP_REASONS).nullable(),
      notProductReason: z.string().nullable(),
      message: z.string(),
      permalink: z.string().nullable(),
    }),
  ),
) {}

const named = z.object({ productId: z.string(), name: z.string() });

export class FacebookUndoPreviewDto extends createZodDto(
  z.object({
    deleting: z.number(),
    keptWithOrders: z.array(named),
    edited: z.number(),
    bytes: z.number(),
  }),
) {}

export class FacebookUndoResultDto extends createZodDto(
  z.object({ deleted: z.number(), bytes: z.number(), kept: z.array(named) }),
) {}

export class FacebookProductIdDto extends createZodDto(z.object({ productId: z.string() })) {}

export class FacebookProductMarksDto extends createZodDto(
  z.object({
    fromFacebook: z.boolean(),
    permalink: z.string().nullable(),
    aiFields: z.array(z.string()),
  }),
) {}

export class FacebookProductIdsDto extends createZodDto(
  z.object({ productIds: z.array(z.string()) }),
) {}

export class AiImportSettingsViewDto extends createZodDto(
  z.object({
    enabled: z.boolean(),
    provider: z.string(),
    model: z.string(),
    usdPerMillionIn: z.number(),
    usdPerMillionOut: z.number(),
    bdtPerUsd: z.number(),
    priceBdt: z.number(),
    monthlyCapUsd: z.number(),
    spentThisMonthUsd: z.number(),
  }),
) {}

const money = z.string();
export class AiImportReportDto extends createZodDto(
  z.object({
    month: z.string(),
    capUsd: z.number(),
    rows: z.array(
      z.object({
        tenantId: z.string(),
        shopName: z.string(),
        slug: z.string(),
        planName: z.string().nullable(),
        posts: z.number(),
        costUsd: money,
        costBdt: money,
        fromAllowanceBdt: money,
        fromBalanceBdt: money,
      }),
    ),
    totals: z.object({
      posts: z.number(),
      costUsd: money,
      costBdt: money,
      fromAllowanceBdt: money,
      fromBalanceBdt: money,
    }),
  }),
) {}
