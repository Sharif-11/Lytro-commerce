import { z } from 'zod';

// FACEBOOK-CONNECT-PLAN (the owner, 2026-12-02): a shop connects its own Facebook page in Meta's window (Meta Business
// Extension), and Lytro sets the Pixel, the server events and the catalogue by itself. Kinds are text, never a
// database enum.

/** FC-5, FC-10, FC-11: a connection's life. */
export const META_CONNECT_STATUSES = ['setting_up', 'active', 'ended', 'disconnected'] as const;
export type MetaConnectStatus = (typeof META_CONNECT_STATUSES)[number];

/** FC-5: the four steps after Meta's window, each ticked as it finishes. */
export const META_CONNECT_STEPS = ['pixel', 'feed', 'link', 'page'] as const;
export type MetaConnectStep = (typeof META_CONNECT_STEPS)[number];

/** FC-5, FC-9: how far a step got; `not_allowed` when the seller didn't grant what it needs. */
export const META_STEP_STATES = ['done', 'pending', 'failed', 'not_allowed'] as const;
export type MetaStepState = (typeof META_STEP_STATES)[number];

/** FC-10, FC-15: why a connection ended without the seller disconnecting it. */
export const META_ENDED_REASONS = ['expired', 'removed_in_facebook', 'data_deletion'] as const;
export type MetaEndedReason = (typeof META_ENDED_REASONS)[number];

/** FC-40: who sees "Facebook কানেক্ট করুন" -- nobody, only the listed shops, or every shop. */
export const META_CONNECT_VISIBILITIES = ['off', 'listed', 'all'] as const;
export type MetaConnectVisibility = (typeof META_CONNECT_VISIBILITIES)[number];

/** FC-1, FC-14: why the connect card isn't offered to this shop now. */
export const META_CONNECT_UNAVAILABLE = [
  'off',
  'not_listed',
  'not_configured',
  'setup_mode',
  'inactive',
] as const;
export type MetaConnectUnavailable = (typeof META_CONNECT_UNAVAILABLE)[number];

/** FC-1: Meta hands back a code and the state Lytro gave it; the dashboard passes both on. */
export const metaConnectFinishSchema = z.object({
  code: z.string().trim().min(1).max(2048),
  state: z.string().trim().min(16).max(200),
});
export type MetaConnectFinishInput = z.infer<typeof metaConnectFinishSchema>;

/** FC-40: Meta's own IDs are digits. */
export const metaIdField = z
  .string()
  .trim()
  .max(25)
  .regex(/^\d{5,25}$/);

/** FC-4, FC-8: what the dashboard is told about a connection -- never the key. */
export interface MetaConnectionView {
  status: MetaConnectStatus;
  steps: Record<MetaConnectStep, MetaStepState>;
  pageId: string | null;
  pageName: string | null;
  pagePictureUrl: string | null;
  businessId: string | null;
  pixelId: string | null;
  catalogId: string | null;
  scopes: string[];
  endedReason: MetaEndedReason | null;
  connectedAt: string | null;
  lastCheckedAt: string | null;
}

/** GET /meta-connection: the card's whole state. */
export interface MetaConnectPageView {
  available: boolean;
  unavailable: MetaConnectUnavailable | null;
  connection: MetaConnectionView | null;
  /** FC-6: a Pixel ID typed by hand before, so connecting asks before replacing it. */
  manualPixelId: string | null;
}

/** FC-40: the console's "যাচাই করুন" -- a result code, never the secret. */
export const META_APP_CHECK_CODES = [
  'ok',
  'no_secret',
  'no_app_id',
  'refused',
  'unreachable',
] as const;
export type MetaAppCheckCode = (typeof META_APP_CHECK_CODES)[number];

/** FC-41: the console shop page's read-only Facebook card. */
export interface OperatorMetaConnectionView {
  connection:
    | (MetaConnectionView & {
        connectedBy: string | null;
      })
    | null;
}
