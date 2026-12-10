import { z } from 'zod';
import { NAME_MAX_LENGTH, SLUG_MAX_LENGTH } from '../../common/limits';

/**
 * SELLER-APP-DESIGN F-36 (the owner, 2026-12-10): the signed-in person's own name in the shop the call names, the one
 * Menu's card and the header's initial show. Bounded as a staff member's name is (SEC-12); never empty.
 */
export const meNameSchema = z
  .object({ name: z.string().trim().min(1).max(NAME_MAX_LENGTH) })
  .strict();
export type MeNameInput = z.infer<typeof meNameSchema>;

/**
 * LIF-16 (the seller app's polish, 2026-12-10): which shop a download is for, named in the address. Android's own
 * downloader fetches the file again without the dashboard's shop header, so an owner of several shops would get the
 * shop the session started on. The shop must be one the session may open; another answers as an unknown shop.
 */
export const exportDownloadQuerySchema = z
  .object({ shop: z.string().trim().toLowerCase().min(1).max(SLUG_MAX_LENGTH).optional() })
  .strict();
export type ExportDownloadQuery = z.infer<typeof exportDownloadQuerySchema>;
