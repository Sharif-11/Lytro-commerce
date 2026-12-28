import { z } from 'zod';
import { PRODUCT_NAME_MAX_LENGTH } from '../../common/limits';
import { overLimitField } from '../billing/over-limit';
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
  // OVER-QUOTA-ORDERS-DESIGN OQ-P3: the seller's yes on the import's one total past the plan; each product past it is
  // charged as it is made, never past this total. Without it a product past the plan stays a draft.
  overLimit: overLimitField,
});
export type FacebookImportStartInput = z.infer<typeof facebookImportStartSchema>;

// POST shop/facebook-import/posts/:postId/price (FC-27): a draft given its price (and its name and sizes checked), made
// a live product.
export const facebookImportPriceSchema = z.object({
  price: priceField,
  name: z.string().trim().min(1).max(PRODUCT_NAME_MAX_LENGTH),
  // OQ-P1, OQ-P3: past the plan's products or storage, the seller's yes on the product's sheet.
  overLimit: overLimitField,
});
export type FacebookImportPriceInput = z.infer<typeof facebookImportPriceSchema>;

// PUT console settings/ai-import (FC-42): the AI that reads posts, and what it costs.
const moneyAmount = z.number().nonnegative().max(1_000_000);
export const aiImportSettingsSchema = z.object({
  enabled: z.boolean(),
  model: z
    .string()
    .trim()
    .max(64)
    .regex(/^[a-z0-9][a-z0-9.-]{1,63}$/),
  usdPerMillionIn: moneyAmount,
  usdPerMillionOut: moneyAmount,
  bdtPerUsd: z.number().positive().max(10_000),
  priceBdt: moneyAmount,
  monthlyCapUsd: moneyAmount,
});
export type AiImportSettingsInput = z.infer<typeof aiImportSettingsSchema>;

// GET shop/facebook-import/estimate (FC-20, FC-65): what an import of this period would bring and cost.
export const facebookImportEstimateQuerySchema = z.object({
  periodDays: z.coerce
    .number()
    .int()
    .refine((days) => (FACEBOOK_IMPORT_PERIODS as readonly number[]).includes(days)),
});

/** A photo as the import's screens show it: its id and links. */
export interface FacebookImportImage {
  id: string;
  urls: { main: string; thumbnail: string };
}

/** FC-26, FC-67: an import as its progress and summary show it. */
export interface FacebookImportRunView {
  id: string;
  status: FacebookImportRunStatus;
  // FC-64, FC-32: `balance`, `storage` or `connection` while it waits.
  pausedReason: string | null;
  withoutAi: boolean;
  periodDays: number;
  autoPublish: boolean;
  startedAt: string;
  finishedAt: string | null;
  undoneAt: string | null;
  counts: {
    read: number;
    products: number;
    live: number;
    drafts: number;
    skipped: number;
    duplicates: number;
    failed: number;
    waiting: number;
  };
  spend: { aiRead: number; chargedBdt: string; fromAllowanceBdt: string; fromBalanceBdt: string };
  liveProducts: {
    productId: string;
    name: string;
    price: string;
    image: FacebookImportImage | null;
  }[];
  // FC-28: undo stays while any of its products or drafts remain.
  undoable: boolean;
}

/** FC-20, FC-62, FC-63: the import card and start sheet. */
export interface FacebookImportPageView {
  connected: boolean;
  pageName: string | null;
  ai: {
    on: boolean;
    priceBdt: string;
    monthlyBdt: string | null;
    freeLeftBdt: string;
    trialPosts: number | null;
    trialPostsLeft: number | null;
    payAsYouGo: boolean;
  };
  current: FacebookImportRunView | null;
  drafts: number;
}

/** FC-20, FC-65: the start sheet's estimate. */
export interface FacebookImportEstimateView {
  posts: number;
  // FC-22, FC-54: the posts the free pre-filter leaves out, with no AI.
  leftOut: number;
  photos: number;
  videos: number;
  storageBytes: number;
  storageLeftBytes: number | null;
  aiPosts: number;
  spend: { totalBdt: string; fromFreeBdt: string; fromBalanceBdt: string };
  /** OVER-QUOTA-ORDERS-DESIGN OQ-P3: the import's one total past the plan; null when nothing would be past it. */
  overLimit: FacebookImportOverLimit | null;
}

/**
 * OQ-P3, OQ-P8 (the import's one sheet): what an import's posts would cost past the plan, in whole credits -- the products
 * past its products, and their photos past its storage, counted as one total ("5টা প্রোডাক্ট · 1,250 ক্রেডিট"). Each
 * product is charged as it is made; one the credits can't pay for stays a draft.
 */
export interface FacebookImportOverLimit {
  /** The products the shop is held to (with what it keeps past a lowered limit); null when none would be past them. */
  limit: number | null;
  /** The posts past it, and their credits. */
  products: number;
  product: number;
  /** The photos' whole MB past the storage, and their credits. */
  storageMb: number;
  storage: number;
  /** The storage the shop is held to, in MB; null unlimited. */
  limitMb: number | null;
  total: number;
  /** The credits the shop holds to spend now. */
  balance: number;
}

/** FC-27: one draft in the price flow. */
export interface FacebookDraftView {
  postId: string;
  runId: string | null;
  reason: FacebookDraftReason | null;
  name: string | null;
  price: string | null;
  prices: string[];
  photoPrice: string | null;
  sizes: string[];
  designs: string[];
  message: string;
  permalink: string | null;
  image: FacebookImportImage | null;
  aiFields: string[];
}

/** FC-22, FC-55: one post left out, with its reason. */
export interface FacebookSkippedView {
  postId: string;
  reason: FacebookSkipReason | null;
  notProductReason: string | null;
  message: string;
  permalink: string | null;
}

/** FC-28: what an undo will do, for its confirm sheet. */
export interface FacebookUndoPreview {
  deleting: number;
  keptWithOrders: { productId: string; name: string }[];
  edited: number;
  bytes: number;
}

/** FC-28: what an undo did. */
export interface FacebookUndoResult {
  deleted: number;
  bytes: number;
  kept: { productId: string; name: string }[];
}

/** FC-35, FC-37: a product made from a post, and the fields still holding the AI's value. */
export interface FacebookProductMarks {
  fromFacebook: boolean;
  permalink: string | null;
  aiFields: string[];
}

/** FC-42, FC-65: the console's AI import settings, with this month's spend against the cap. */
export interface AiImportSettingsView {
  enabled: boolean;
  provider: string;
  model: string;
  usdPerMillionIn: number;
  usdPerMillionOut: number;
  bdtPerUsd: number;
  priceBdt: number;
  monthlyCapUsd: number;
  spentThisMonthUsd: number;
}

// GET console reports/ai-import (FC-44): one month, Asia/Dhaka.
export const aiImportReportQuerySchema = z.object({
  month: z
    .string()
    .max(7)
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
});

/** FC-44: the spend report, per shop for one month. */
export interface AiImportReportView {
  month: string;
  capUsd: number;
  rows: {
    tenantId: string;
    shopName: string;
    slug: string;
    planName: string | null;
    posts: number;
    costUsd: string;
    costBdt: string;
    fromAllowanceBdt: string;
    fromBalanceBdt: string;
  }[];
  totals: {
    posts: number;
    costUsd: string;
    costBdt: string;
    fromAllowanceBdt: string;
    fromBalanceBdt: string;
  };
}
