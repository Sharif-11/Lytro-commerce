import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  META_APP_CHECK_CODES,
  META_CONNECT_STATUSES,
  META_CONNECT_UNAVAILABLE,
  META_ENDED_REASONS,
  META_STEP_STATES,
  metaConnectFinishSchema,
} from '@lytronix/validators';

const stepState = z.enum(META_STEP_STATES);

const connectionSchema = z.object({
  status: z.enum(META_CONNECT_STATUSES),
  steps: z.object({ pixel: stepState, feed: stepState, link: stepState, page: stepState }),
  pageId: z.string().nullable(),
  pageName: z.string().nullable(),
  pagePictureUrl: z.string().nullable(),
  businessId: z.string().nullable(),
  pixelId: z.string().nullable(),
  catalogId: z.string().nullable(),
  scopes: z.array(z.string()),
  endedReason: z.enum(META_ENDED_REASONS).nullable(),
  connectedAt: z.string().nullable(),
  lastCheckedAt: z.string().nullable(),
});

export class MetaConnectFinishDto extends createZodDto(metaConnectFinishSchema) {}

export class MetaConnectPageDto extends createZodDto(
  z.object({
    available: z.boolean(),
    unavailable: z.enum(META_CONNECT_UNAVAILABLE).nullable(),
    connection: connectionSchema.nullable(),
    manualPixelId: z.string().nullable(),
  }),
) {}

export class MetaConnectUrlDto extends createZodDto(z.object({ url: z.string() })) {}

export class MetaAppCheckDto extends createZodDto(
  z.object({ code: z.enum(META_APP_CHECK_CODES) }),
) {}

export class OperatorMetaConnectionDto extends createZodDto(
  z.object({
    connection: connectionSchema.extend({ connectedBy: z.string().nullable() }).nullable(),
  }),
) {}

export class MetaDataDeletionDto extends createZodDto(
  z.object({ url: z.string(), confirmation_code: z.string() }),
) {}
