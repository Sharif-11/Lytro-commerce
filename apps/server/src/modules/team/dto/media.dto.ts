import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import {
  MediaKind,
  MediaPurpose,
  MediaStatus,
  mediaListQuerySchema,
  startUploadSchema,
  dateField,
} from '@lytronix/validators';
import { imageViewSchema } from './catalogue-response.dto';

// DTO classes built from the shared schemas, so each request shape is written once (ENGINEERING §4).
export class StartUploadDto extends createZodDto(startUploadSchema) {}
export class MediaListQueryDto extends createZodDto(mediaListQuerySchema) {}

export const mediaViewSchema = z.object({
  id: z.string(),
  kind: z.enum(MediaKind),
  status: z.enum(MediaStatus),
  purpose: z.enum(MediaPurpose),
  width: z.number().nullable(),
  height: z.number().nullable(),
  durationMs: z.number().nullable(),
  bytes: z.number(),
  urls: imageViewSchema.shape.urls.nullable(),
  failure: z.string().nullable(),
  createdAt: dateField(),
});
export class MediaViewDto extends createZodDto(mediaViewSchema) {}

export const mediaDetailSchema = mediaViewSchema.extend({
  uses: z.object({
    products: z.number(),
    videos: z.number(),
    categories: z.number(),
    swatches: z.number(),
    sizeCharts: z.number(),
    logo: z.boolean(),
    brand: z.boolean(),
    pastOrders: z.number(),
    // SB-5, SB-14: the shop's icon, and the storefront design (any of its copies).
    icon: z.boolean(),
    storefront: z.boolean(),
    // PF-08: the add-ons showing it as their picture.
    addOns: z.number(),
  }),
});
export class MediaDetailDto extends createZodDto(mediaDetailSchema) {}
// OQ-D9: the shop's files, the biggest first, each with where it is used.
export class BiggestMediaDto extends createZodDto(
  z.object({
    media: z.array(
      mediaDetailSchema.extend({
        // OQ-D9: what it shows on by name -- a product (and which of its photos, from 1), else a category, colour, size
        // chart or add-on; null for the logo or a file not attached.
        usedBy: z.object({ name: z.string(), photo: z.number().int().nullable() }).nullable(),
      }),
    ),
  }),
) {}

export const uploadStartedSchema = z.object({
  media: mediaViewSchema,
  upload: z.object({
    url: z.string(),
    method: z.literal('PUT'),
    headers: z.record(z.string(), z.string()),
    expiresAt: dateField(),
  }),
});
export class UploadStartedDto extends createZodDto(uploadStartedSchema) {}

export const mediaPageSchema = z.object({
  media: z.array(mediaViewSchema),
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  pages: z.number(),
});
export class MediaPageDto extends createZodDto(mediaPageSchema) {}

export const storageUsageSchema = z.object({
  usedBytes: z.number(),
  limitBytes: z.number().nullable(),
  imageMaxMb: z.number(),
  videoMaxMb: z.number(),
});
export class StorageUsageDto extends createZodDto(storageUsageSchema) {}
