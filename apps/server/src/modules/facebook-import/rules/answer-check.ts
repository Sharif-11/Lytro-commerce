import { AI_IMPORT_COLOURS, type FacebookDraftReason } from '@lytronix/validators';
import type { FacebookPostAnswer } from '@lytronix/db';
import {
  aiNameAllowed,
  LETTER_SIZES,
  FREE_SIZE,
  nameOf,
  normaliseDigits,
  priceCandidates,
  sizesOf,
} from './post-rules';

// FACEBOOK-CONNECT-PLAN FC-70 to FC-76 (the owner accepted, 2026-12-02): Lytro never trusts the AI. Every field it
// gives is checked in code against the post's own words; a field that fails is replaced by the rule's value or left
// empty, field by field (FC-76), and the draft rules then decide live or draft (FC-24, FC-25).

/** What the AI answered, after its schema; numbers as it gave them. */
export interface AiPostAnswer {
  isProduct: boolean;
  notProductReason: string | null;
  name: string | null;
  price: number | null;
  priceQuote: string | null;
  photoPrice: number | null;
  sizes: string[];
  designs: { colour: string; photos: number[] }[];
  category: string | null;
}

/** What the checks read the answer against. */
export interface PostContext {
  message: string;
  photoCount: number;
  categories: readonly { id: string; name: string }[];
}

/** FC-24, FC-25: the checked answer, and whether it may go live by itself. */
export interface CheckedPost {
  answer: FacebookPostAnswer;
  draftReason: FacebookDraftReason | null;
}

const squash = (text: string) => normaliseDigits(text).replace(/\s+/g, ' ').trim().toLowerCase();
const money = (value: number) => value.toFixed(2);

/** FC-71: the AI's price stands only if its quote is in the post's words, its number is the price, and it is a price. */
function checkedPrice(ai: AiPostAnswer, message: string, rulePrices: number[]): number | null {
  if (ai.price === null || ai.priceQuote === null) return null;
  const quote = squash(ai.priceQuote);
  if (quote === '' || !squash(message).includes(quote)) return null;
  const inQuote = (normaliseDigits(ai.priceQuote).match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  if (!inQuote.includes(ai.price)) return null;
  // A delivery charge or a phone number is never a price: the rules' own reading of the post must agree, or, when the
  // rules found none, the quote must not be about delivery and the number must be in a price's range.
  if (rulePrices.length > 0) return rulePrices.includes(ai.price) ? ai.price : null;
  if (/ডেলিভারি|ডেলিভারী|delivery|চার্জ|charge|কুরিয়ার|courier/i.test(ai.priceQuote)) return null;
  return ai.price >= 50 && ai.price <= 500_000 && Number.isInteger(ai.price) ? ai.price : null;
}

/** FC-73: a size stands only when it is an allowed size and the post's words name it (ranges included). */
function checkedSizes(ai: AiPostAnswer, message: string): string[] {
  const inText = new Set(sizesOf(message));
  const allowed = new Set<string>([...LETTER_SIZES, FREE_SIZE]);
  for (let size = 28; size <= 46; size += 1) allowed.add(String(size));
  const sizes: string[] = [];
  for (const raw of ai.sizes) {
    const size = raw.trim().toUpperCase() === 'FREE SIZE' ? FREE_SIZE : raw.trim().toUpperCase();
    if (allowed.has(size) && inText.has(size) && !sizes.includes(size)) sizes.push(size);
  }
  return sizes;
}

/** FC-74: each photo in exactly one design, colours only from the list; otherwise none (every photo a design). */
function checkedDesigns(
  ai: AiPostAnswer,
  photoCount: number,
): { name: string; photos: number[] }[] {
  if (ai.designs.length < 2 || photoCount < 2) return [];
  const colours = new Set<string>(AI_IMPORT_COLOURS);
  const seen = new Set<number>();
  const names = new Set<string>();
  for (const design of ai.designs) {
    if (!colours.has(design.colour) || names.has(design.colour) || design.photos.length === 0)
      return [];
    names.add(design.colour);
    for (const photo of design.photos) {
      if (!Number.isInteger(photo) || photo < 0 || photo >= photoCount || seen.has(photo))
        return [];
      seen.add(photo);
    }
  }
  if (seen.size !== photoCount) return [];
  return ai.designs.map((design) => ({
    name: design.colour,
    photos: [...design.photos].sort((a, b) => a - b),
  }));
}

/**
 * FC-70 to FC-76: the AI's answer checked field by field. `ai` null means the rules read the post alone (FC-53): the
 * AI is off, over Lytro's cap, failed, or it is a trial's later post.
 */
export function checkPost(
  ai: AiPostAnswer | null,
  post: PostContext,
  autoPublish: boolean,
): CheckedPost {
  const rulePrices = priceCandidates(post.message);
  const ruleName = nameOf(post.message);
  const aiFields: FacebookPostAnswer['aiFields'] = [];

  let name = ruleName;
  if (ai?.name && aiNameAllowed(ai.name)) {
    name = ai.name.trim();
    aiFields.push('name');
  }

  let price: number | null = null;
  let photoPrice: number | null = null;
  if (rulePrices.length === 1) price = rulePrices[0] ?? null;
  if (ai) {
    const checked = rulePrices.length > 1 ? null : checkedPrice(ai, post.message, rulePrices);
    if (checked !== null) {
      price = checked;
      aiFields.push('price');
    }
    // FC-72: a price on a photo only when the words give none; a suggestion, never published by itself.
    if (
      rulePrices.length === 0 &&
      ai.photoPrice !== null &&
      ai.photoPrice >= 50 &&
      ai.photoPrice <= 500_000
    ) {
      photoPrice = ai.photoPrice;
      aiFields.push('price');
    }
  }

  const sizes = ai ? checkedSizes(ai, post.message) : sizesOf(post.message);
  if (ai && sizes.length > 0) aiFields.push('sizes');
  // FC-73 with no AI, and as the floor with one: the rules' own sizes are always in the words.
  const finalSizes = sizes.length > 0 ? sizes : sizesOf(post.message);

  const designs = ai ? checkedDesigns(ai, post.photoCount) : [];
  if (designs.length > 0) aiFields.push('designs');

  let categoryId: string | null = null;
  if (ai?.category) {
    const wanted = ai.category.trim().toLowerCase();
    const match = post.categories.find((category) => category.name.trim().toLowerCase() === wanted);
    if (match) {
      categoryId = match.id;
      aiFields.push('category');
    }
  }

  const isProduct = ai ? ai.isProduct : true;
  const answer: FacebookPostAnswer = {
    isProduct,
    notProductReason: ai && !ai.isProduct ? (ai.notProductReason ?? null) : null,
    name,
    price: price === null ? null : money(price),
    photoPrice: photoPrice === null ? null : money(photoPrice),
    prices: rulePrices.length > 1 ? rulePrices.map(money) : [],
    sizes: finalSizes,
    designs,
    categoryId,
    aiFields: [...new Set(aiFields)],
  };

  return { answer, draftReason: draftReasonOf(answer, autoPublish) };
}

/**
 * FC-24, FC-25, FC-72: live only with one price quoted from the words and a good name, with auto-publish on; two
 * prices, a price on a photo alone, none, or no name make a hidden draft, saying why.
 */
export function draftReasonOf(
  answer: Pick<FacebookPostAnswer, 'price' | 'prices' | 'photoPrice' | 'name'>,
  autoPublish: boolean,
): FacebookDraftReason | null {
  if (answer.prices.length > 1) return 'two_prices';
  if (answer.price === null && answer.photoPrice !== null) return 'photo_price';
  if (answer.price === null) return 'no_price';
  if (answer.name === null) return 'no_name';
  return autoPublish ? null : 'auto_off';
}
