import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { TenantState } from '@lytronix/validators';
import {
  GeminiPostReader,
  POST_PROMPT,
  StandInPostReader,
} from '../src/modules/facebook-import/providers/gemini-post-reader';
import { postReaderFor } from '../src/modules/facebook-import/providers/post-reader-choice';
import {
  costOf,
  estimateOf,
  paymentFor,
  type AiShopFigures,
} from '../src/modules/facebook-import/rules/ai-spend';
import {
  checkPost,
  draftReasonOf,
  type AiPostAnswer,
} from '../src/modules/facebook-import/rules/answer-check';
import {
  descriptionOf,
  nameOf,
  priceCandidates,
  samePhotos,
  sizesOf,
  skipReasonOf,
  textHashOf,
} from '../src/modules/facebook-import/rules/post-rules';
import {
  banglaNumber,
  designsOf,
} from '../src/modules/facebook-import/services/facebook-import-runner';
import { fingerprintOf } from '../src/modules/facebook-import/services/post-media';

// FACEBOOK-CONNECT-PLAN §5, FC-22 to FC-29, FC-50 to FC-78: the free rules, Lytro's checks of the AI's answer, and the
// spend rules, as plain functions; the Gemini reader against a fake fetch. No network, no database.

const GEORGETTE =
  'জর্জেট থ্রি-পিস\nদাম ১৮৫০ টাকা\nসাইজ M L XL\nডেলিভারি চার্জ ৮০ টাকা\nঅর্ডার করতে ইনবক্স করুন 01711234567';

const ai = (answer: Partial<AiPostAnswer>): AiPostAnswer => ({
  isProduct: true,
  notProductReason: null,
  name: null,
  price: null,
  priceQuote: null,
  photoPrice: null,
  sizes: [],
  designs: [],
  category: null,
  ...answer,
});

describe('the free pre-filter (FC-22, FC-54)', () => {
  const post = (
    message: string,
    extra: Partial<{ photoCount: number; isShare: boolean; hasVideo: boolean }> = {},
  ) => skipReasonOf({ message, photoCount: 2, hasVideo: false, isShare: false, ...extra });

  it('leaves out shares, words-only posts and the skip words', () => {
    expect(post('দারুণ জামা', { isShare: true })).toBe('share');
    expect(post('দারুণ জামা', { photoCount: 0 })).toBe('text_only');
    expect(post('স্টক শেষ! আবার আসবে')).toBe('sold_out');
    expect(post('আজকের ডেলিভারি সম্পন্ন')).toBe('delivery_proof');
    expect(post('কাস্টমার রিভিউ')).toBe('review');
    expect(post('ঈদ মোবারক সবাইকে')).toBe('notice');
  });

  it('keeps a review or notice post that has a price (it becomes a draft), and a video-only post', () => {
    expect(post('কাস্টমার রিভিউ — দাম ৯৯০ টাকা')).toBeNull();
    expect(post('নতুন শাড়ি', { photoCount: 0, hasVideo: true })).toBeNull();
    expect(post(GEORGETTE)).toBeNull();
  });
});

describe('the rules read a post (§5)', () => {
  it('finds the price, never the delivery charge or the phone number', () => {
    expect(priceCandidates(GEORGETTE)).toEqual([1850]);
    expect(priceCandidates('দাম: ১,২৫০/-')).toEqual([1250]);
  });

  it('sees two prices as two, to ask rather than guess (FC-27)', () => {
    expect(priceCandidates('রেগুলার ৳১২৫০ · অফার ৳৯৯০').sort()).toEqual([1250, 990].sort());
  });

  it('reads sizes, a range and free size', () => {
    expect(sizesOf(GEORGETTE)).toEqual(['M', 'L', 'XL']);
    expect(sizesOf('ফ্রি সাইজ')).toEqual(['ফ্রি সাইজ']);
  });

  it('names the product from its first line, and describes it without phones, links or the inbox line', () => {
    expect(nameOf(GEORGETTE)).toBe('জর্জেট থ্রি-পিস');
    expect(nameOf('লিনেন পাঞ্জাবি দাম ১২০০ টাকা')).toBe('লিনেন পাঞ্জাবি');
    const description = descriptionOf(GEORGETTE);
    expect(description).not.toContain('01711234567');
    expect(description).not.toContain('ইনবক্স');
  });

  it('hashes the cleaned words alike, so a re-post with the same text is one product (FC-23)', () => {
    expect(textHashOf(`${GEORGETTE} #offer`)).toBe(textHashOf(GEORGETTE));
    expect(textHashOf('হাই')).toBeNull();
  });

  it('counts a re-post when half or more of the photos match (FC-23)', () => {
    expect(samePhotos(['a', 'b', 'c', 'd'], ['a', 'b', 'x', 'y'])).toBe(true);
    expect(samePhotos(['a', 'b', 'c', 'd'], ['a', 'x', 'y', 'z'])).toBe(false);
  });
});

describe("Lytro's checks of the AI's answer (FC-70 to FC-78)", () => {
  const context = (message: string, photoCount = 4) => ({
    message,
    photoCount,
    categories: [{ id: 'c1', name: 'থ্রি-পিস' }],
  });

  it('the worked example: 2 designs × 3 sizes, ৳1,850 from its quote, live by itself (FC-78)', () => {
    const checked = checkPost(
      ai({
        name: 'জর্জেট থ্রি-পিস',
        price: 1850,
        priceQuote: 'দাম ১৮৫০ টাকা',
        sizes: ['M', 'L', 'XL'],
        designs: [
          { colour: 'লাল', photos: [0, 1] },
          { colour: 'নীল', photos: [2, 3] },
        ],
        category: 'থ্রি-পিস',
      }),
      context(GEORGETTE),
      true,
    );
    expect(checked.draftReason).toBeNull();
    expect(checked.answer.price).toBe('1850.00');
    expect(checked.answer.designs).toEqual([
      { name: 'লাল', photos: [0, 1] },
      { name: 'নীল', photos: [2, 3] },
    ]);
    expect(checked.answer.sizes).toEqual(['M', 'L', 'XL']);
    expect(checked.answer.categoryId).toBe('c1');
    expect(checked.answer.aiFields).toEqual(
      expect.arrayContaining(['name', 'price', 'sizes', 'designs', 'category']),
    );
  });

  it('refuses a price whose quote is not in the words, or is the delivery charge (FC-71)', () => {
    const made = checkPost(
      ai({ price: 1999, priceQuote: 'দাম ১৯৯৯ টাকা' }),
      context('নতুন শাড়ি'),
      true,
    );
    expect(made.answer.price).toBeNull();
    expect(made.draftReason).toBe('no_price');
    const delivery = checkPost(
      ai({ price: 80, priceQuote: 'ডেলিভারি চার্জ ৮০ টাকা' }),
      context('ডেলিভারি চার্জ ৮০ টাকা'),
      true,
    );
    expect(delivery.answer.price).toBeNull();
  });

  it('makes two prices a draft with chips, never a guess (FC-27)', () => {
    const checked = checkPost(
      ai({ price: 990, priceQuote: 'অফার ৳৯৯০' }),
      context('রেগুলার ৳১২৫০ · অফার ৳৯৯০'),
      true,
    );
    expect(checked.draftReason).toBe('two_prices');
    expect(checked.answer.price).toBeNull();
    expect(checked.answer.prices.sort()).toEqual(['1250.00', '990.00'].sort());
  });

  it('keeps a price read only from a photo as a suggestion, never live (FC-72)', () => {
    const checked = checkPost(
      ai({ name: 'জামদানি শাড়ি', photoPrice: 2450 }),
      context('জামদানি শাড়ি'),
      true,
    );
    expect(checked.draftReason).toBe('photo_price');
    expect(checked.answer.photoPrice).toBe('2450.00');
    expect(checked.answer.price).toBeNull();
  });

  it('drops a size the words never name, and a colour off the list or a photo used twice (FC-73, FC-74)', () => {
    const checked = checkPost(
      ai({
        sizes: ['M', 'XXL'],
        designs: [
          { colour: 'লাল', photos: [0, 1] },
          { colour: 'পিংক', photos: [2, 3] },
        ],
      }),
      context(GEORGETTE),
      true,
    );
    expect(checked.answer.sizes).toEqual(['M']);
    expect(checked.answer.designs).toEqual([]);
    const twice = checkPost(
      ai({
        designs: [
          { colour: 'লাল', photos: [0, 1] },
          { colour: 'নীল', photos: [1, 2] },
        ],
      }),
      context(GEORGETTE, 3),
      true,
    );
    expect(twice.answer.designs).toEqual([]);
  });

  it('refuses a name with a price or a phone, and a category the shop lacks (FC-75)', () => {
    const checked = checkPost(
      ai({ name: 'থ্রি-পিস ১৮৫০ টাকা 01711234567', category: 'শাড়ি' }),
      context(GEORGETTE),
      true,
    );
    expect(checked.answer.name).toBe('জর্জেট থ্রি-পিস');
    expect(checked.answer.categoryId).toBeNull();
    expect(checked.answer.aiFields).not.toContain('name');
  });

  it('reads by the rules alone with no AI, and auto-publish off makes a draft (FC-24, FC-53)', () => {
    const rules = checkPost(null, context(GEORGETTE), true);
    expect(rules.draftReason).toBeNull();
    expect(rules.answer.aiFields).toEqual([]);
    expect(checkPost(null, context(GEORGETTE), false).draftReason).toBe('auto_off');
    expect(draftReasonOf({ price: '10.00', prices: [], photoPrice: null, name: null }, true)).toBe(
      'no_name',
    );
  });
});

describe('designs from photos (FC-29)', () => {
  it("uses the AI's colours when they passed, else every photo is a design, numbered in Bangla", () => {
    expect(
      designsOf(
        {
          designs: [
            { name: 'লাল', photos: [0] },
            { name: 'নীল', photos: [1] },
          ],
        },
        2,
      ),
    ).toHaveLength(2);
    expect(designsOf({ designs: [] }, 3).map((design) => design.name)).toEqual([
      'ডিজাইন ১',
      'ডিজাইন ২',
      'ডিজাইন ৩',
    ]);
    expect(banglaNumber(12)).toBe('১২');
  });

  it('fingerprints the same photo alike and a different one apart (FC-23)', async () => {
    const red = await sharp({
      create: { width: 64, height: 64, channels: 3, background: '#ff0000' },
    })
      .composite([
        {
          input: Buffer.from(
            '<svg width="32" height="64"><rect width="32" height="64" fill="#fff"/></svg>',
          ),
          left: 0,
          top: 0,
        },
      ])
      .jpeg()
      .toBuffer();
    const flipped = await sharp(red).flop().jpeg().toBuffer();
    expect(await fingerprintOf(red)).toBe(
      await fingerprintOf(await sharp(red).resize(200, 200).jpeg().toBuffer()),
    );
    expect(await fingerprintOf(red)).not.toBe(await fingerprintOf(flipped));
  });
});

describe('spend (FC-60 to FC-68)', () => {
  const shop = (figures: Partial<AiShopFigures>): AiShopFigures => ({
    state: TenantState.Active,
    monthlyAllowanceBdt: 50,
    usedThisMonthBdt: 0,
    postsAllowed: null,
    postsRead: 0,
    balanceBdt: 0,
    lytroCapReached: false,
    aiOn: true,
    ...figures,
  });

  it("meters the real cost from the response's counts, thinking billed as output (FC-60)", () => {
    const cost = costOf(
      { promptTokens: 1500, outputTokens: 100, thinkingTokens: 50 },
      {
        usdPerMillionIn: 0.3,
        usdPerMillionOut: 2.5,
        bdtPerUsd: 120,
        priceBdt: 0.5,
        monthlyCapUsd: 20,
      },
    );
    expect(cost.usd).toBeCloseTo(0.000825, 9);
    expect(cost.bdt).toBeCloseTo(0.099, 6);
  });

  it("pays from the plan's free taka, then the balance, then pauses (FC-62, FC-64)", () => {
    expect(paymentFor(shop({}), 0.5)).toEqual({ kind: 'allowance', bdt: 0.5 });
    expect(paymentFor(shop({ usedThisMonthBdt: 50, balanceBdt: 10 }), 0.5)).toEqual({
      kind: 'balance',
      bdt: 0.5,
    });
    expect(paymentFor(shop({ usedThisMonthBdt: 50, balanceBdt: 0.2 }), 0.5)).toEqual({
      kind: 'pause',
    });
  });

  it('gives a trial one AI post, then the rules, free (FC-63)', () => {
    expect(paymentFor(shop({ state: TenantState.Trial }), 0.5)).toEqual({ kind: 'trial' });
    expect(paymentFor(shop({ state: TenantState.Trial, postsRead: 1 }), 0.5)).toEqual({
      kind: 'rules',
      why: 'trial_used',
    });
  });

  it('charges pay-as-you-go from the first post (FC-68)', () => {
    expect(paymentFor(shop({ state: TenantState.PayAsYouGo, balanceBdt: 5 }), 0.5)).toEqual({
      kind: 'balance',
      bdt: 0.5,
    });
  });

  it("reads by the rules when the AI is off, Lytro's cap is reached or the shop is frozen (FC-53, FC-65, FC-68)", () => {
    expect(paymentFor(shop({ aiOn: false }), 0.5)).toEqual({ kind: 'rules', why: 'off' });
    expect(paymentFor(shop({ lytroCapReached: true }), 0.5)).toEqual({ kind: 'rules', why: 'cap' });
    expect(paymentFor(shop({ state: TenantState.Locked }), 0.5)).toEqual({
      kind: 'rules',
      why: 'frozen',
    });
  });

  it('estimates the posts × the price, from the free part first (FC-65)', () => {
    expect(estimateOf(84, 0.5, 50)).toEqual({ totalBdt: 42, fromFreeBdt: 42, fromBalanceBdt: 0 });
    expect(estimateOf(120, 0.5, 50)).toEqual({ totalBdt: 60, fromFreeBdt: 50, fromBalanceBdt: 10 });
  });
});

describe('the AI that reads a post (FC-50, FC-70)', () => {
  it('asks Gemini with the key in a header, a strict schema, temperature 0 and thinking off; reads its usage', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const reader = new GeminiPostReader(
      { baseUrl: 'https://gemini.test/v1beta', apiKey: 'test-key' },
      (url, init) => {
        calls.push({ url, init });
        return Promise.resolve(
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      { text: JSON.stringify(ai({ name: 'শাড়ি', sizes: [], designs: [] })) },
                    ],
                  },
                },
              ],
              usageMetadata: {
                promptTokenCount: 900,
                candidatesTokenCount: 60,
                thoughtsTokenCount: 0,
              },
            }),
          ),
        );
      },
    );
    const read = await reader.read(
      {
        message: 'শাড়ি',
        photos: [Buffer.from('x')],
        shopType: 'clothing',
        allowedSizes: ['M'],
        categories: [],
        colours: ['লাল'],
      },
      'gemini-3.5-flash-lite',
    );
    expect(read.answer?.name).toBe('শাড়ি');
    expect(read.usage).toEqual({ promptTokens: 900, outputTokens: 60, thinkingTokens: 0 });
    expect(calls[0]?.url).toBe(
      'https://gemini.test/v1beta/models/gemini-3.5-flash-lite:generateContent',
    );
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe('test-key');
    expect(calls[0]?.url).not.toContain('test-key');
    const sent = calls[0]?.init.body;
    const body = JSON.parse(typeof sent === 'string' ? sent : '{}') as {
      generationConfig: {
        temperature: number;
        thinkingConfig: { thinkingBudget: number };
        responseSchema: unknown;
      };
      systemInstruction: { parts: { text: string }[] };
    };
    expect(body.generationConfig.temperature).toBe(0);
    expect(body.generationConfig.thinkingConfig.thinkingBudget).toBe(0);
    expect(body.generationConfig.responseSchema).toBeDefined();
    expect(body.systemInstruction.parts[0]?.text).toBe(POST_PROMPT);
  });

  it('takes an answer out of shape as none (the rules read the post), and an error as a failure to retry', async () => {
    const odd = new GeminiPostReader({ baseUrl: 'https://gemini.test', apiKey: 'k' }, () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"isProduct":"maybe"}' }] } }],
          }),
        ),
      ),
    );
    expect(
      (
        await odd.read(
          {
            message: '',
            photos: [],
            shopType: null,
            allowedSizes: [],
            categories: [],
            colours: [],
          },
          'm',
        )
      ).answer,
    ).toBeNull();
    const down = new GeminiPostReader({ baseUrl: 'https://gemini.test', apiKey: 'k' }, () =>
      Promise.resolve(new Response('busy', { status: 503 })),
    );
    await expect(
      down.read(
        { message: '', photos: [], shopType: null, allowedSizes: [], categories: [], colours: [] },
        'm',
      ),
    ).rejects.toThrow('503');
  });

  it('uses the stand-in in tests and development, Gemini in production (D7-22)', () => {
    const fetchAi = () => Promise.reject(new Error('no network'));
    const base = { GEMINI_BASE_URL: 'https://gemini.test', AI_FORCE_REAL: false };
    expect(
      postReaderFor({ ...base, NODE_ENV: 'test', GEMINI_API_KEY: undefined }, fetchAi),
    ).toBeInstanceOf(StandInPostReader);
    expect(
      postReaderFor({ ...base, NODE_ENV: 'production', GEMINI_API_KEY: 'k' }, fetchAi),
    ).toBeInstanceOf(GeminiPostReader);
    expect(() =>
      postReaderFor({ ...base, NODE_ENV: 'production', GEMINI_API_KEY: undefined }, fetchAi),
    ).toThrow('GEMINI_API_KEY');
  });
});
