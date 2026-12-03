import { z } from 'zod';
import { PRODUCT_NAME_MAX_LENGTH } from '../../common/limits';
import { priceField } from '../catalogue/catalogue-common';

// FACEBOOK-CONNECT-PLAN FC-20 to FC-83 (the owner, 2026-12-02): products made from the seller's own Facebook page
// posts -- a free rules pre-filter, the AI's read, Lytro's checks of it, and the rules as the fallback. Kinds are text
// with a CHECK, never a database enum.

/** FC-20: how far back an import reads; 90 days unless the seller picks another. */
export const FACEBOOK_IMPORT_PERIODS = [30, 90, 365] as const;
export type FacebookImportPeriod = (typeof FACEBOOK_IMPORT_PERIODS)[number];
export const FACEBOOK_IMPORT_DEFAULT_PERIOD: FacebookImportPeriod = 90;

/** FC-34: one post's place in the shop's imports. */
export const FACEBOOK_POST_STATUSES = [
  'new',
  'reading',
  'imported',
  'draft',
  'skipped',
  'duplicate',
  'failed',
] as const;
export type FacebookPostStatus = (typeof FACEBOOK_POST_STATUSES)[number];

/** FC-22, FC-55: why a post was left out (the free pre-filter, or the AI's "not a product"). */
export const FACEBOOK_SKIP_REASONS = [
  'share',
  'text_only',
  'sold_out',
  'delivery_proof',
  'review',
  'notice',
  'not_a_product',
] as const;
export type FacebookSkipReason = (typeof FACEBOOK_SKIP_REASONS)[number];

/** FC-24, FC-25, FC-72, FC-33: why a post waits as a hidden draft instead of going live. */
export const FACEBOOK_DRAFT_REASONS = [
  'no_price',
  'two_prices',
  'photo_price',
  'no_name',
  'auto_off',
  'limit',
] as const;
export type FacebookDraftReason = (typeof FACEBOOK_DRAFT_REASONS)[number];

/** FC-21, FC-32, FC-64, FC-28: an import's life. `paused` waits for a top-up; `stopped` for storage. */
export const FACEBOOK_IMPORT_RUN_STATUSES = [
  'running',
  'paused',
  'stopped',
  'done',
  'undone',
] as const;
export type FacebookImportRunStatus = (typeof FACEBOOK_IMPORT_RUN_STATUSES)[number];

/** FC-60, FC-80: where an AI-read post's price came from. */
export const AI_IMPORT_CHARGED_FROM = [
  'allowance',
  'balance',
  'trial',
  'free_retry',
  'reused',
  'failed',
] as const;
export type AiImportChargedFrom = (typeof AI_IMPORT_CHARGED_FROM)[number];

/** FC-70: the only colour names a design may take from the AI, in Bangla. */
export const AI_IMPORT_COLOURS = [
  'লাল',
  'নীল',
  'কালো',
  'সাদা',
  'মেরুন',
  'গোলাপি',
  'সবুজ',
  'হলুদ',
  'কমলা',
  'বেগুনি',
  'ছাই',
  'বাদামি',
  'ঘিয়ে',
  'অফ-হোয়াইট',
  'মাল্টিকালার',
] as const;

/** FC-75: the most a product's name made from a post may run to. */
export const FACEBOOK_NAME_MAX_LENGTH = 60;

// POST shop/facebook-import (FC-20): start an import of the page's posts.
export const facebookImportStartSchema = z.object({
  periodDays: z.union(FACEBOOK_IMPORT_PERIODS.map((days) => z.literal(days))),
  autoPublish: z.boolean(),
});
export type FacebookImportStartInput = z.infer<typeof facebookImportStartSchema>;

// POST shop/facebook-import/posts/:postId/price (FC-27): a draft given its price (and its name and sizes checked), made
// a live product.
export const facebookImportPriceSchema = z.object({
  price: priceField,
  name: z.string().trim().min(1).max(PRODUCT_NAME_MAX_LENGTH),
});
export type FacebookImportPriceInput = z.infer<typeof facebookImportPriceSchema>;

// PUT console settings/ai-import (FC-42): the AI that reads posts, and what it costs.
const moneyAmount = z.number().nonnegative().max(1_000_000);
export const aiImportSettingsSchema = z.object({
  enabled: z.boolean(),
  model: z.string().trim().min(1).max(80),
  usdPerMillionIn: moneyAmount,
  usdPerMillionOut: moneyAmount,
  bdtPerUsd: z.number().positive().max(10_000),
  priceBdt: moneyAmount,
  monthlyCapUsd: moneyAmount,
});
export type AiImportSettingsInput = z.infer<typeof aiImportSettingsSchema>;
