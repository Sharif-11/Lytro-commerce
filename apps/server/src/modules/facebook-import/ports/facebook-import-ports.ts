import type { AiPostAnswer } from '../rules/answer-check';
import type { AiUsage } from '../rules/ai-spend';

// FACEBOOK-CONNECT-PLAN FC-21, FC-50: the two outside things an import reaches -- the seller's page on Facebook, and
// the AI that reads a post -- behind ports, so the tests use fakes and nothing in them reaches the network.

/** One post of the page, as the import reads it (FC-21, FC-31). */
export interface PagePost {
  id: string;
  message: string;
  createdAt: Date;
  permalink: string | null;
  isShare: boolean;
  // FC-31: each photo's largest copy Facebook offers, in the post's order (expiring links, downloaded at once).
  photoUrls: string[];
  videoUrl: string | null;
}

/** A Graph call refused because the page's key no longer works; the connection ends (FC-10). */
export class PageKeyEndedError extends Error {
  constructor() {
    super('page_key_ended');
    this.name = 'PageKeyEndedError';
  }
}

/** FACEBOOK-CONNECT-PLAN FC-21, FC-31: the seller's own page's posts, and their media. */
export interface FacebookPagePosts {
  /** A page of the page's published posts since a moment, newest first; `next` continues it. */
  posts(
    pageId: string,
    token: string,
    since: Date,
    next: string | null,
  ): Promise<{ posts: PagePost[]; next: string | null }>;
  /** One post again, as it stands now; null when it is gone (FC-6 cases). */
  post(postId: string, token: string): Promise<PagePost | null>;
  /** A photo or video file from Facebook's CDN, at most `maxBytes`; null when too big or gone. */
  download(url: string, maxBytes: number): Promise<{ body: Buffer; contentType: string } | null>;
}

/** FC-70: what the AI is given for one post. */
export interface PostReadInput {
  message: string;
  // Small JPEG copies, numbered ছবি ১…N in this order.
  photos: Buffer[];
  shopType: string | null;
  allowedSizes: readonly string[];
  categories: readonly string[];
  colours: readonly string[];
}

/** FC-50, FC-60: the AI's answer (or none it could read) and the response's own usage counts. */
export interface PostReadResult {
  answer: AiPostAnswer | null;
  usage: AiUsage;
}

/** FACEBOOK-CONNECT-PLAN FC-50, FC-70: the AI that reads a post. A failure throws; the job tries again (FC-66). */
export interface PostReader {
  read(input: PostReadInput, model: string): Promise<PostReadResult>;
}

export const FACEBOOK_PAGE_POSTS = Symbol('FACEBOOK_PAGE_POSTS');
export const POST_READER = Symbol('POST_READER');
export const FACEBOOK_IMPORT_STORE = Symbol('FACEBOOK_IMPORT_STORE');
