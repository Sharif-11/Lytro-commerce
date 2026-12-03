import { createHash } from 'node:crypto';
import { FACEBOOK_NAME_MAX_LENGTH, type FacebookSkipReason } from '@lytronix/validators';

// FACEBOOK-CONNECT-PLAN §5 (the owner, 2026-12-02): the free rules. They pre-filter a post before any AI call (FC-54),
// check what the AI says against the post's own words (FC-71, FC-73), and read a post by themselves when there is no AI
// for it (FC-53). Plain functions over text: no state, no I/O.

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

/** §5: Bangla digits read as 0-9, and commas inside numbers dropped ("১,২৫০" → "1250"). */
export function normaliseDigits(text: string): string {
  const latin = text.replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)));
  return latin.replace(/(\d),(?=\d{3}\b)/g, '$1');
}

const LINK = /https?:\/\/\S+|www\.\S+/gi;
const HASHTAG = /#[\p{L}\p{N}_]+/gu;
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;
const PHONE = /(?:\+?88)?0?1[3-9]\d{8}\b/g;

/** FC-22: the skip words, by kind, in one list (the owner adds more here). */
export const SKIP_WORDS: Readonly<
  Record<'delivery_proof' | 'review' | 'notice' | 'sold_out', readonly string[]>
> = {
  delivery_proof: [
    'ডেলিভারি দেওয়া',
    'ডেলিভারি দেয়া',
    'ডেলিভারি সম্পন্ন',
    'আজকের ডেলিভারি',
    'delivered',
    'পার্সেল',
  ],
  review: ['রিভিউ', 'ফিডব্যাক', 'review', 'feedback', 'মতামত'],
  notice: ['নোটিশ', 'অফিস বন্ধ', 'ছুটি', 'অর্ডার বন্ধ', 'ঈদ মোবারক', 'শুভ'],
  sold_out: ['স্টক শেষ', 'sold out', 'আউট অফ স্টক', 'out of stock'],
};

/** §5 step 1: the openers a name never comes from (the owner adds more here). */
export const GENERIC_OPENERS: readonly string[] = [
  'নতুন কালেকশন',
  'নতুন এসেছে',
  'অফার',
  'হট ডিল',
  'আলহামদুলিল্লাহ',
  'ঈদ কালেকশন',
  'new collection',
  'new arrival',
];

const DELIVERY_WORDS = /ডেলিভারি|ডেলিভারী|delivery|চার্জ|charge|কুরিয়ার|courier/i;
const PRICE_BEFORE = /(৳|দাম|মূল্য|মুল্য|price|প্রাইস|রেট|rate)[\s:=\-–]*$/i;
const PRICE_AFTER = /^\s*(৳|টাকা|tk\b|taka|\/-|bdt)/i;
const SIZE_WORDS = /সাইজ|size/i;
// §5 step 2: a price phrase in a name line -- "দাম ১২০০ টাকা", "৳950", "1250/-".
const PRICE_PHRASE =
  /(?:দাম|মূল্য|মুল্য|price|প্রাইস|রেট|rate)?[\s:=\-–]*৳?\s*\d[\d,]*(?:\.\d+)?\s*(?:৳|টাকা|tk|taka|\/-|bdt)?/giu;
const ORDER_LINE = /ইনবক্স|inbox|মেসেজ দিন|message|কল করুন|call|whatsapp|হোয়াটসঅ্যাপ/i;

/** A post as the pre-filter sees it. */
export interface PostShape {
  message: string;
  photoCount: number;
  hasVideo: boolean;
  isShare: boolean;
}

/** FC-22: whether the free pre-filter leaves the post out, and why; a review or notice with a price stays (a draft). */
export function skipReasonOf(post: PostShape): FacebookSkipReason | null {
  if (post.isShare) return 'share';
  if (post.photoCount === 0 && !post.hasVideo) return 'text_only';
  const lower = post.message.toLowerCase();
  const has = (words: readonly string[]) =>
    words.some((word) => lower.includes(word.toLowerCase()));
  if (has(SKIP_WORDS.sold_out)) return 'sold_out';
  const priced = priceCandidates(post.message).length > 0;
  if (has(SKIP_WORDS.delivery_proof) && !priced) return 'delivery_proof';
  if (has(SKIP_WORDS.review) && !priced) return 'review';
  if (has(SKIP_WORDS.notice) && !priced) return 'notice';
  return null;
}

/**
 * §5: the post's prices -- a whole number from 50 to 500,000 with ৳, টাকা, tk or /- after it, or ৳, দাম, মূল্য or price
 * just before it. Delivery charges, phone numbers, sizes, percentages and counts never count. Distinct, in order.
 */
export function priceCandidates(message: string): number[] {
  const text = normaliseDigits(message).replace(PHONE, ' ');
  const found: number[] = [];
  const number = /\d+(?:\.\d+)?/g;
  let match: RegExpExecArray | null;
  const ranges = new Map<number, number>();
  while ((match = number.exec(text)) !== null) {
    const value = Number(match[0]);
    const start = match.index;
    const end = start + match[0].length;
    const before = text.slice(Math.max(0, start - 24), start);
    const after = text.slice(end, end + 12);
    // A range "১২০০-১৫০০ টাকা": the first number counts when the second does.
    const rangeNext = /^\s*[-–]\s*(\d+)/.exec(after);
    const second = rangeNext?.[1];
    if (rangeNext && second)
      ranges.set(end + rangeNext.index + rangeNext[0].length - second.length, value);
    if (value < 50 || value > 500_000) continue;
    if (/^\s*%/.test(after) || /^\s*\+/.test(after) || /^\s*(অর্ডার|পিস|টি|জন|order)/i.test(after))
      continue;
    if (/^[/.]\d/.test(after) || /\d[/.]$/.test(before)) continue;
    const lineStart = text.lastIndexOf('\n', start) + 1;
    const lineBefore = text.slice(lineStart, start);
    if (DELIVERY_WORDS.test(lineBefore) || DELIVERY_WORDS.test(after)) continue;
    if (value >= 28 && value <= 46 && SIZE_WORDS.test(lineBefore)) continue;
    const priced = PRICE_AFTER.test(after) || PRICE_BEFORE.test(before);
    if (priced) {
      if (!found.includes(value)) found.push(value);
      const first = ranges.get(start);
      if (first !== undefined && first >= 50 && !found.includes(first)) found.unshift(first);
    }
  }
  return found;
}

/** §5: letter sizes in their order; 2XL and 3XL are XXL and XXXL. */
export const LETTER_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '4XL', '5XL'] as const;
export const FREE_SIZE = 'ফ্রি সাইজ';

function letterSize(token: string): string | null {
  const upper = token.toUpperCase();
  if (upper === '2XL') return 'XXL';
  if (upper === '3XL') return 'XXXL';
  return (LETTER_SIZES as readonly string[]).includes(upper) ? upper : null;
}

/** §5: the post's sizes -- letters, ফ্রি সাইজ, and 28-46 within a size phrase; ranges filled in steps. */
export function sizesOf(message: string): string[] {
  const text = normaliseDigits(message);
  const sizes = new Set<string>();
  if (/ফ্রি\s*সাইজ|free\s*size/i.test(text)) sizes.add(FREE_SIZE);
  const letters =
    /(?<![\p{L}\p{N}])((?:[2-5]XL)|XXXL|XXL|XL|XS|S|M|L)(?:\s*(?:-|–|to|থেকে)\s*((?:[2-5]XL)|XXXL|XXL|XL|XS|S|M|L))?(?![\p{L}\p{N}])/giu;
  let match: RegExpExecArray | null;
  while ((match = letters.exec(text)) !== null) {
    const first = match[1] ? letterSize(match[1]) : null;
    const last = match[2] ? letterSize(match[2]) : null;
    if (!first) continue;
    // A lone "S", "M" or "L" counts only near a size word or beside another size, so "M" in a sentence is not one.
    const lineStart = text.lastIndexOf('\n', match.index) + 1;
    const line = text.slice(
      lineStart,
      text.indexOf('\n', match.index) === -1 ? undefined : text.indexOf('\n', match.index),
    );
    const single = !last && ['S', 'M', 'L'].includes(first);
    if (
      single &&
      !SIZE_WORDS.test(line) &&
      !/(XL|XS|XXL)/i.test(line) &&
      !/[,/]\s*(S|M|L)\b|\b(S|M|L)\s*[,/]/i.test(line)
    )
      continue;
    if (last) {
      const from = LETTER_SIZES.indexOf(first as (typeof LETTER_SIZES)[number]);
      const to = LETTER_SIZES.indexOf(last as (typeof LETTER_SIZES)[number]);
      if (from >= 0 && to >= from)
        LETTER_SIZES.slice(from, to + 1).forEach((size) => sizes.add(size));
    } else {
      sizes.add(first);
    }
  }
  for (const line of text.split('\n')) {
    const at = line.search(SIZE_WORDS);
    if (at < 0) continue;
    const rest = line.slice(at);
    const numbers = /(\d{2})(?:\s*(?:-|–|to|থেকে)\s*(\d{2}))?/g;
    let each: RegExpExecArray | null;
    while ((each = numbers.exec(rest)) !== null) {
      const from = Number(each[1]);
      const to = each[2] ? Number(each[2]) : from;
      if (from < 28 || to > 46 || to < from) continue;
      const step = from % 2 === 0 && to % 2 === 0 ? 2 : 1;
      for (let size = from; size <= to; size += step) sizes.add(String(size));
    }
  }
  const order = (size: string) => {
    const letter = LETTER_SIZES.indexOf(size as (typeof LETTER_SIZES)[number]);
    if (letter >= 0) return letter;
    if (size === FREE_SIZE) return 100;
    return 200 + Number(size);
  };
  return [...sizes].sort((a, b) => order(a) - order(b));
}

/** Words that make a line a price, size, colour, delivery or contact line, never a name (§5 step 1). */
function isNotANameLine(line: string): boolean {
  return (
    priceCandidates(line).length > 0 ||
    SIZE_WORDS.test(line) ||
    DELIVERY_WORDS.test(line) ||
    ORDER_LINE.test(line) ||
    /কালার|রং|colou?r/i.test(line) ||
    PHONE.test(normaliseDigits(line))
  );
}

function stripped(line: string): string {
  return normaliseDigits(line)
    .replace(LINK, ' ')
    .replace(HASHTAG, ' ')
    .replace(EMOJI, ' ')
    .replace(PHONE, ' ')
    .replace(/(?:[*_~|•►▶✓]|✔️?)+/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–:।.,!?]+|[\s\-–:।,!?]+$/g, '')
    .trim();
}

/** §5 steps 1-4: the post's name -- its first line that is not an opener or a price, size or contact line. */
export function nameOf(message: string): string | null {
  for (const raw of message.split('\n')) {
    PHONE.lastIndex = 0;
    if (isNotANameLine(raw)) continue;
    const line = stripped(raw);
    if (line === '') continue;
    const lower = line.toLowerCase();
    if (
      GENERIC_OPENERS.some(
        (opener) =>
          lower === opener.toLowerCase() ||
          (lower.startsWith(`${opener.toLowerCase()} `) && lower.length - opener.length < 3),
      )
    )
      continue;
    if (GENERIC_OPENERS.some((opener) => lower === opener.toLowerCase())) continue;
    return isUsableName(line) ? cutToLength(line) : null;
  }
  // §5 step 2: a post whose only words-line is "name + price" is named by that line with the price phrase removed.
  for (const raw of message.split('\n')) {
    const notName =
      priceCandidates(raw).length === 0 ||
      SIZE_WORDS.test(raw) ||
      DELIVERY_WORDS.test(raw) ||
      ORDER_LINE.test(raw);
    if (notName) continue;
    const line = stripped(normaliseDigits(raw).replace(PRICE_PHRASE, ' '));
    if (line !== '' && isUsableName(line)) return cutToLength(line);
  }
  return null;
}

/** FC-75: at most 60 characters, cut at a word. */
export function cutToLength(name: string): string {
  if (name.length <= FACEBOOK_NAME_MAX_LENGTH) return name;
  const cut = name.slice(0, FACEBOOK_NAME_MAX_LENGTH);
  const space = cut.lastIndexOf(' ');
  return (space > 20 ? cut.slice(0, space) : cut).trim();
}

/** §5 step 4: three letters or more. */
export function isUsableName(name: string): boolean {
  return (name.match(/\p{L}/gu) ?? []).length >= 3;
}

/** FC-75: a name the AI gave is kept only with no price, phone number or emoji, and at most 60 characters. */
export function aiNameAllowed(name: string): boolean {
  PHONE.lastIndex = 0;
  EMOJI.lastIndex = 0;
  return (
    name.trim().length > 0 &&
    name.length <= FACEBOOK_NAME_MAX_LENGTH &&
    isUsableName(name) &&
    !EMOJI.test(name) &&
    !PHONE.test(normaliseDigits(name)) &&
    priceCandidates(name).length === 0 &&
    !/৳|টাকা/.test(name)
  );
}

/** §5: the description -- the post's words without hashtags, links, phone numbers, delivery or "inbox us" lines. */
export function descriptionOf(message: string): string {
  return message
    .split('\n')
    .filter((line) => !DELIVERY_WORDS.test(line) && !ORDER_LINE.test(line))
    .map((line) =>
      line
        .replace(LINK, '')
        .replace(HASHTAG, '')
        .replace(PHONE, '')
        .replace(/[ \t]+/g, ' ')
        .trimEnd(),
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** FC-23: the post's cleaned words, hashed, so a re-post with the same text is found. Empty text has no hash. */
export function textHashOf(message: string): string | null {
  const clean = stripped(message.replace(/\n/g, ' ')).toLowerCase();
  if (clean.length < 8) return null;
  return createHash('sha256').update(clean).digest('hex').slice(0, 32);
}

/** FC-23: a re-post when half or more of either post's photo fingerprints match. */
export function samePhotos(a: readonly string[], b: readonly string[]): boolean {
  if (a.length === 0 || b.length === 0) return false;
  const other = new Set(b);
  const shared = a.filter((print) => other.has(print)).length;
  return shared * 2 >= Math.min(a.length, b.length);
}
