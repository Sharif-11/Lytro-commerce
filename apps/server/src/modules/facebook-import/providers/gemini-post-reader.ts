import { z } from 'zod';
import { CircuitBreaker } from '../../../common/circuit-breaker';
import type { AiFetch, GeminiSettings } from '../../address-reads/providers/gemini-address-reader';
import type { PostReader, PostReadInput, PostReadResult } from '../ports/facebook-import-ports';

// FACEBOOK-CONNECT-PLAN FC-70 (the owner accepted, 2026-12-02): the instructions. Lytro checks every answer in code
// (answer-check.ts); these only make a good answer likely.
export const POST_PROMPT = `You read one post from a Bangladeshi online shop's own Facebook page and say what product it sells.
Answer with JSON by the schema, nothing else. Never invent anything that is not in the post's words or photos.
- isProduct: true when the post offers a product for sale; false for delivery proof, reviews, notices, greetings.
- notProductReason: a few Bangla words when isProduct is false, else null.
- name: the product's name as a shopper would search it, in the post's language, at most 60 characters, no emoji, no
  price, no phone number. null if the post doesn't name it.
- price: the selling price in taka as a whole number, only if the post's WORDS state it; null otherwise.
- priceQuote: the exact words of the post the price came from, copied character for character; null with no price.
- photoPrice: a price printed on a photo, only when the words state none; null otherwise.
- sizes: the sizes the words name, from the allowed list only; [] if none.
- designs: one entry per colour the photos show, using only the colour names given. List the photos of each colour by
  their numbers starting at 0 (ছবি ১ is 0). Front, back and close-up photos of one colour are the SAME design. Every photo
  belongs to exactly one design. [] if the photos are all one colour or you can't tell.
- category: one of the shop's category names exactly as given, or null.
Delivery charges, phone numbers, discounts and order counts are never the price.`;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isProduct: { type: 'BOOLEAN' },
    notProductReason: { type: 'STRING', nullable: true },
    name: { type: 'STRING', nullable: true },
    price: { type: 'NUMBER', nullable: true },
    priceQuote: { type: 'STRING', nullable: true },
    photoPrice: { type: 'NUMBER', nullable: true },
    sizes: { type: 'ARRAY', items: { type: 'STRING' } },
    designs: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          colour: { type: 'STRING' },
          photos: { type: 'ARRAY', items: { type: 'INTEGER' } },
        },
        required: ['colour', 'photos'],
      },
    },
    category: { type: 'STRING', nullable: true },
  },
  required: [
    'isProduct',
    'notProductReason',
    'name',
    'price',
    'priceQuote',
    'photoPrice',
    'sizes',
    'designs',
    'category',
  ],
};

const text = z
  .string()
  .nullable()
  .transform((value) => (value === null || value.trim() === '' ? null : value.trim()));
const amount = z
  .number()
  .nullable()
  .transform((value) => (value === null || !Number.isFinite(value) ? null : value));
const answerSchema = z.object({
  isProduct: z.boolean(),
  notProductReason: text,
  name: text,
  price: amount,
  priceQuote: text,
  photoPrice: amount,
  sizes: z.array(z.string()).max(30),
  designs: z
    .array(z.object({ colour: z.string(), photos: z.array(z.number().int()).max(50) }))
    .max(50),
  category: text,
});

const responseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string() })).min(1) }).optional(),
      }),
    )
    .optional(),
  usageMetadata: z
    .object({
      promptTokenCount: z.number().optional(),
      candidatesTokenCount: z.number().optional(),
      thoughtsTokenCount: z.number().optional(),
    })
    .optional(),
});

// A post with its photos is read in a few seconds; past this the job tries again later (FC-66).
const TIMEOUT_MS = 45_000;
const CIRCUIT = 'ai:gemini-posts';

/**
 * FACEBOOK-CONNECT-PLAN FC-50, FC-60, FC-70: Google Gemini reads one post -- its words and its small photos -- over
 * HTTPS, with the key in a header, a strict response schema, temperature 0 and thinking off. The response's own usage
 * counts come back for metering (FC-60). An answer not in the shape asked for is "none it could read" (FC-53: the rules
 * then read the post); an error or no answer in time is thrown, for the circuit and the job's retry. Nothing is logged.
 */
export class GeminiPostReader implements PostReader {
  private readonly breaker: CircuitBreaker;

  constructor(
    private readonly settings: GeminiSettings,
    private readonly fetchAi: AiFetch,
    breaker: CircuitBreaker = new CircuitBreaker({ service: 'gemini' }),
  ) {
    if (!settings.baseUrl.startsWith('https://'))
      throw new Error('Gemini is only called over HTTPS');
    this.breaker = breaker;
  }

  read(input: PostReadInput, model: string): Promise<PostReadResult> {
    return this.breaker.call(CIRCUIT, () => this.ask(input, model));
  }

  private async ask(input: PostReadInput, model: string): Promise<PostReadResult> {
    const context = [
      `Shop type: ${input.shopType ?? 'unknown'}`,
      `Allowed sizes: ${input.allowedSizes.join(', ')}`,
      `Colour names: ${input.colours.join(', ')}`,
      `The shop's categories: ${input.categories.length > 0 ? input.categories.join(' | ') : 'none'}`,
      `Photos: ${String(input.photos.length)} (numbered 0 to ${String(Math.max(0, input.photos.length - 1))})`,
      'The post:',
      input.message,
    ].join('\n');
    const response = await this.fetchAi(
      `${this.settings.baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.settings.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: POST_PROMPT }] },
          contents: [
            {
              role: 'user',
              parts: [
                { text: context },
                ...input.photos.map((photo) => ({
                  inline_data: { mime_type: 'image/jpeg', data: photo.toString('base64') },
                })),
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
            temperature: 0,
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (!response.ok) throw new Error(`Gemini answered HTTP ${String(response.status)}`);
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { answer: null, usage: { promptTokens: 0, outputTokens: 0, thinkingTokens: 0 } };
    }
    const parsed = responseSchema.safeParse(body);
    const usage = {
      promptTokens: parsed.success ? (parsed.data.usageMetadata?.promptTokenCount ?? 0) : 0,
      outputTokens: parsed.success ? (parsed.data.usageMetadata?.candidatesTokenCount ?? 0) : 0,
      thinkingTokens: parsed.success ? (parsed.data.usageMetadata?.thoughtsTokenCount ?? 0) : 0,
    };
    const written = parsed.success
      ? parsed.data.candidates?.[0]?.content?.parts[0]?.text
      : undefined;
    if (written === undefined) return { answer: null, usage };
    try {
      const answer = answerSchema.safeParse(JSON.parse(written));
      return { answer: answer.success ? answer.data : null, usage };
    } catch {
      return { answer: null, usage };
    }
  }
}

/**
 * D7-22: tests and development read posts with this stand-in, never Gemini: it answers "a product" with nothing filled
 * in, so the rules decide, and reports a small fixed usage so metering can be seen working.
 */
export class StandInPostReader implements PostReader {
  read(input: PostReadInput): Promise<PostReadResult> {
    return Promise.resolve({
      answer: {
        isProduct: true,
        notProductReason: null,
        name: null,
        price: null,
        priceQuote: null,
        photoPrice: null,
        sizes: [],
        designs: [],
        category: null,
      },
      usage: { promptTokens: 300 + 258 * input.photos.length, outputTokens: 80, thinkingTokens: 0 },
    });
  }
}
