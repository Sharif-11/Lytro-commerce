import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app/app.module';
import {
  FACEBOOK_PAGE_POSTS,
  type FacebookPagePosts,
  type PagePost,
  POST_READER,
  type PostReader,
  type PostReadInput,
  type PostReadResult,
} from '../src/modules/facebook-import/ports/facebook-import-ports';
import type { AiPostAnswer } from '../src/modules/facebook-import/rules/answer-check';
import { FacebookImportRunner } from '../src/modules/facebook-import/services/facebook-import-runner';
import { MEDIA_STORAGE } from '../src/modules/media/tokens';
import { TenantCache } from '../src/modules/tenancy/services/tenant-cache';
import { MetaConnectService } from '../src/modules/meta-connect/services/meta-connect.service';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase, seedBalance } from './support/database';
import { seedOrderFor } from './support/orders';
import { MemoryStorage } from './support/memory-storage';
import { errorOf, openShop, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// FACEBOOK-CONNECT-PLAN PR 2 (the owner, 2026-12-02): products from a shop's own Facebook page posts, read by the AI
// where the shop's plan, balance and Lytro's cap allow, checked in code, and by the free rules otherwise (FC-20 to
// FC-83). Facebook and the AI are fakes here: nothing reaches the network. Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_facebook_import_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;

/** A photo with its own pattern, so each has its own fingerprint (FC-23). */
async function photo(seed: number): Promise<Buffer> {
  const size = 64;
  const pixels = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const on = ((x >> (seed % 4)) + (y >> ((seed >> 2) % 4)) + seed) % 2 === 0;
      const offset = (y * size + x) * 3;
      pixels[offset] = on ? 240 : 20;
      pixels[offset + 1] = on ? (seed * 37) % 255 : 30;
      pixels[offset + 2] = on ? 60 : 200;
    }
  }
  return sharp(pixels, { raw: { width: size, height: size, channels: 3 } })
    .resize(400, 400, { kernel: 'nearest' })
    .jpeg()
    .toBuffer();
}

/** The seller's page as the tests need it: posts per page ID, and each photo's file by its link. */
class FakePagePosts implements FacebookPagePosts {
  pages = new Map<string, PagePost[]>();
  files = new Map<string, Buffer>();

  posts(
    pageId: string,
    _token: string,
    since: Date,
  ): Promise<{ posts: PagePost[]; next: string | null }> {
    // As Graph's `since` does: only the posts made since.
    const posts = (this.pages.get(pageId) ?? []).filter((post) => post.createdAt >= since);
    return Promise.resolve({ posts, next: null });
  }

  post(postId: string): Promise<PagePost | null> {
    for (const posts of this.pages.values()) {
      const found = posts.find((post) => post.id === postId);
      if (found) return Promise.resolve(found);
    }
    return Promise.resolve(null);
  }

  download(url: string): Promise<{ body: Buffer; contentType: string } | null> {
    const body = this.files.get(url);
    return Promise.resolve(body ? { body, contentType: 'image/jpeg' } : null);
  }

  async add(
    pageId: string,
    post: Omit<PagePost, 'photoUrls'> & { photos: number[] },
  ): Promise<void> {
    const photoUrls = [];
    for (const seed of post.photos) {
      const url = `https://scontent.test/${post.id}/${String(seed)}.jpg`;
      this.files.set(url, await photo(seed));
      photoUrls.push(url);
    }
    const posts = this.pages.get(pageId) ?? [];
    posts.push({ ...post, photoUrls });
    posts.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    this.pages.set(pageId, posts);
  }
}

/** The AI as the tests need it: an answer per post, by a word in its message; every call counted. */
class FakeReader implements PostReader {
  answers: { word: string; answer: Partial<AiPostAnswer> }[] = [];
  calls: string[] = [];

  // FC-66: posts whose read fails, by a word in their message.
  failing = new Set<string>();

  read(input: PostReadInput): Promise<PostReadResult> {
    this.calls.push(input.message);
    if ([...this.failing].some((word) => input.message.includes(word))) {
      return Promise.reject(new Error('Gemini answered HTTP 503'));
    }
    const scripted = this.answers.find((entry) => input.message.includes(entry.word));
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
        ...scripted?.answer,
      },
      usage: { promptTokens: 1500, outputTokens: 150, thinkingTokens: 0 },
    });
  }
}

const pages = new FakePagePosts();
const reader = new FakeReader();
const storage = new MemoryStorage();
const texts = new SmsCapture();
let app: INestApplication;
let port: number;
let admin: pg.Client;
const connected = new Map<string, string>();

const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(Date.now() - days * DAY);
const GEORGETTE = 'জর্জেট থ্রি-পিস\nদাম ১৮৫০ টাকা\nসাইজ M L XL';

interface RunView {
  id: string;
  status: string;
  pausedReason: string | null;
  counts: Record<string, number>;
  spend: { aiRead: number; chargedBdt: string; fromAllowanceBdt: string; fromBalanceBdt: string };
  liveProducts: { productId: string; name: string; price: string }[];
  undoable: boolean;
}

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'facebook-import-e2e-otp-secret-0123456789abcd';
  process.env['PLATFORM_DOMAIN'] = 'localhost';
  process.env['MEDIA_PUBLIC_BASE_URL'] = 'https://media.example.test';
  process.env['DATA_ENCRYPTION_KEY'] = Buffer.alloc(32, 9).toString('base64');
  admin = new pg.Client({ connectionString: urls.adminDbUrl });
  await admin.connect();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SMS_PROVIDER)
    .useValue(texts.provider)
    .overrideProvider(MEDIA_STORAGE)
    .useValue(storage)
    .overrideProvider(FACEBOOK_PAGE_POSTS)
    .useValue(pages)
    .overrideProvider(POST_READER)
    .useValue(reader)
    .compile();
  ({ app, port } = await listenOn(moduleRef));
  // FC-1: a shop's connection with post reading allowed, as PR 1's connect leaves it; the key is a fake.
  vi.spyOn(app.get(MetaConnectService), 'pageAccess').mockImplementation((tenantId: string) => {
    const pageId = connected.get(tenantId);
    return Promise.resolve(pageId ? { pageId, token: `key-${pageId}` } : null);
  });
});

afterAll(async () => {
  if (!ADMIN_URL) return;
  await app.close();
  await admin.end();
});

/**
 * The import job's steps, run here one after another as the worker sends them, until the job stops or waits (the
 * queue's relay doesn't run by itself in tests); then the run as its card reads it.
 */
async function finished(shop: ShopClient, runId: string): Promise<RunView> {
  const runner = app.get(FacebookImportRunner);
  for (let steps = 0; steps < 100; steps += 1) {
    if ((await runner.step({ tenantId: shop.tenantId, runId })) !== 'continue') break;
  }
  const read = await shop.get(`/facebook-import/runs/${runId}`);
  expect(read.status, JSON.stringify(read.body)).toBe(200);
  return read.body as RunView;
}

async function calls(tenantId: string): Promise<{ charged_from: string; charged_bdt: string }[]> {
  const rows = await admin.query<{ charged_from: string; charged_bdt: string }>(
    'SELECT charged_from, charged_bdt FROM control.ai_import_calls WHERE tenant_id = $1 ORDER BY created_at, id',
    [tenantId],
  );
  return rows.rows;
}

describeIfDatabase('Facebook import (FACEBOOK-CONNECT-PLAN PR 2)', () => {
  let trial: ShopClient;
  let other: ShopClient;
  let firstRun: RunView;

  beforeAll(async () => {
    trial = await openShop(port, texts, 'fbi');
    other = await openShop(port, texts, 'fbo');
    connected.set(trial.tenantId, 'page-trial');
    const page = 'page-trial';
    await pages.add(page, {
      id: 'p-georgette',
      message: GEORGETTE,
      createdAt: ago(1),
      permalink: 'https://facebook.test/p1',
      isShare: false,
      videoUrl: null,
      photos: [1, 2, 3, 4],
    });
    await pages.add(page, {
      id: 'p-shirt',
      message: 'পাম প্রিন্ট শার্ট\nসাইজ M L',
      createdAt: ago(2),
      permalink: null,
      isShare: false,
      videoUrl: null,
      photos: [5, 6],
    });
    await pages.add(page, {
      id: 'p-eid',
      message: 'ঈদ মোবারক সবাইকে',
      createdAt: ago(3),
      permalink: null,
      isShare: false,
      videoUrl: null,
      photos: [7],
    });
    await pages.add(page, {
      id: 'p-share',
      message: 'দেখুন',
      createdAt: ago(4),
      permalink: null,
      isShare: true,
      videoUrl: null,
      photos: [8],
    });
    await pages.add(page, {
      id: 'p-words',
      message: 'আজ দোকান খোলা',
      createdAt: ago(5),
      permalink: null,
      isShare: false,
      videoUrl: null,
      photos: [],
    });
    await pages.add(page, {
      id: 'p-repost',
      message: GEORGETTE,
      createdAt: ago(6),
      permalink: null,
      isShare: false,
      videoUrl: null,
      photos: [1, 2, 3, 4],
    });
    await pages.add(page, {
      id: 'p-old',
      message: 'পুরনো জামা দাম ৫০০ টাকা',
      createdAt: ago(200),
      permalink: null,
      isShare: false,
      videoUrl: null,
      photos: [9],
    });
    reader.answers.push({
      word: 'জর্জেট',
      answer: {
        name: 'জর্জেট থ্রি-পিস',
        price: 1850,
        priceQuote: 'দাম ১৮৫০ টাকা',
        sizes: ['M', 'L', 'XL'],
        designs: [
          { colour: 'লাল', photos: [0, 1] },
          { colour: 'নীল', photos: [2, 3] },
        ],
      },
    });
  });

  it('refuses to start without a connected page with post reading (FC-1)', async () => {
    const card = await other.get('/facebook-import');
    expect(card.status).toBe(200);
    expect((card.body as { connected: boolean }).connected).toBe(false);
    const started = await other.post('/facebook-import', { periodDays: 90, autoPublish: true });
    expect(started.status).toBe(409);
    expect(errorOf(started).message).toBeTruthy();
  });

  it('shows a trial its one AI post and estimates the posts the free pre-filter leaves (FC-20, FC-63, FC-65)', async () => {
    const card = (await trial.get('/facebook-import')).body as {
      connected: boolean;
      ai: { trialPosts: number; trialPostsLeft: number };
    };
    expect(card.connected).toBe(true);
    expect(card.ai.trialPosts).toBe(1);
    expect(card.ai.trialPostsLeft).toBe(1);
    const estimate = await trial.get('/facebook-import/estimate?periodDays=90');
    expect(estimate.status, JSON.stringify(estimate.body)).toBe(200);
    // The two product posts and the re-post (found a duplicate only once its words are compared); the notice, the
    // share, the words-only post and the one older than 90 days are left out for free.
    expect((estimate.body as { posts: number; aiPosts: number }).posts).toBe(3);
    expect((estimate.body as { aiPosts: number }).aiPosts).toBe(1);
  });

  it('imports: the worked example live with 2 designs × 3 sizes, the rest by the rules, the rest left out (FC-21 to FC-29, FC-63, FC-78)', async () => {
    const started = await trial.post('/facebook-import', { periodDays: 90, autoPublish: true });
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    firstRun = await finished(trial, (started.body as RunView).id);
    expect(firstRun.status).toBe('done');
    expect(firstRun.counts).toMatchObject({
      live: 1,
      drafts: 1,
      skipped: 3,
      duplicates: 1,
      products: 2,
    });
    // FC-63: one post read by the AI, free; the shirt by the rules.
    expect(reader.calls).toHaveLength(1);
    expect(await calls(trial.tenantId)).toEqual([{ charged_from: 'trial', charged_bdt: '0.00' }]);

    const live = firstRun.liveProducts[0];
    expect(live?.name).toBe('জর্জেট থ্রি-পিস');
    expect(live?.price).toBe('1850.00');
    const product = (await trial.get(`/products/${live?.productId ?? ''}`)).body as {
      active: boolean;
      basePrice: string;
      designs: { name: string; photoIds: string[] }[];
      variants: unknown[];
      stockTracking: string;
    };
    expect(product.active).toBe(true);
    expect(product.designs.map((design) => design.name)).toEqual(['লাল', 'নীল']);
    expect(product.designs.map((design) => design.photoIds.length)).toEqual([2, 2]);
    expect(product.variants).toHaveLength(6);
    expect(product.stockTracking).toBe('not_tracked');

    const marks = (await trial.get(`/facebook-import/products/${live?.productId ?? ''}`)).body as {
      fromFacebook: boolean;
      aiFields: string[];
    };
    expect(marks.fromFacebook).toBe(true);
    expect(marks.aiFields).toEqual(expect.arrayContaining(['name', 'price', 'designs']));

    const skipped = (await trial.get(`/facebook-import/runs/${firstRun.id}/skipped`)).body as {
      postId: string;
      reason: string;
    }[];
    expect(Object.fromEntries(skipped.map((post) => [post.postId, post.reason]))).toEqual({
      'p-eid': 'notice',
      'p-share': 'share',
      'p-words': 'text_only',
    });
  });

  it('prices a draft into a live product with every photo a design (FC-27, FC-29)', async () => {
    const drafts = (await trial.get('/facebook-import/drafts')).body as {
      postId: string;
      reason: string;
      designs: string[];
    }[];
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      postId: 'p-shirt',
      reason: 'no_price',
      designs: ['ডিজাইন ১', 'ডিজাইন ২'],
    });
    const priced = await trial.post('/facebook-import/posts/p-shirt/price', {
      price: 650,
      name: 'পাম প্রিন্ট শার্ট',
    });
    expect(priced.status, JSON.stringify(priced.body)).toBe(201);
    const product = (
      await trial.get(`/products/${(priced.body as { productId: string }).productId}`)
    ).body as {
      active: boolean;
      variants: unknown[];
    };
    expect(product.active).toBe(true);
    expect(product.variants).toHaveLength(4);
    expect((await trial.get('/facebook-import/drafts')).body).toEqual([]);
    const again = await trial.post('/facebook-import/posts/p-shirt/price', {
      price: 650,
      name: 'পাম প্রিন্ট শার্ট',
    });
    expect(again.status).toBe(409);
  });

  it("keeps another shop out of this shop's imports and posts (SEC-02)", async () => {
    expect((await other.get(`/facebook-import/runs/${firstRun.id}`)).status).toBe(404);
    expect((await other.get(`/facebook-import/runs/${firstRun.id}/undo`)).status).toBe(404);
    expect((await other.post(`/facebook-import/runs/${firstRun.id}/undo`, {})).status).toBe(404);
    expect((await other.post('/facebook-import/posts/p-eid/product', {})).status).toBe(404);
    expect((await other.get('/facebook-import/drafts')).body).toEqual([]);
  });

  it('undo deletes the products and their photos, and a re-import reuses the stored answer free (FC-28, FC-66)', async () => {
    const preview = (await trial.get(`/facebook-import/runs/${firstRun.id}/undo`)).body as {
      deleting: number;
      keptWithOrders: unknown[];
      bytes: number;
    };
    expect(preview.deleting).toBe(2);
    expect(preview.keptWithOrders).toEqual([]);
    expect(preview.bytes).toBeGreaterThan(0);
    const undone = await trial.post(`/facebook-import/runs/${firstRun.id}/undo`, {});
    expect(undone.status, JSON.stringify(undone.body)).toBe(200);
    expect(undone.body).toMatchObject({ deleted: 2, kept: [] });
    const products = await admin.query('SELECT 1 FROM tenant.products WHERE tenant_id = $1', [
      trial.tenantId,
    ]);
    expect(products.rowCount).toBe(0);
    const media = await admin.query('SELECT 1 FROM tenant.media WHERE tenant_id = $1', [
      trial.tenantId,
    ]);
    expect(media.rowCount).toBe(0);
    expect((await trial.get(`/facebook-import/runs/${firstRun.id}`)).body).toMatchObject({
      status: 'undone',
      undoable: false,
    });

    const restarted = await trial.post('/facebook-import', { periodDays: 90, autoPublish: true });
    expect(restarted.status, JSON.stringify(restarted.body)).toBe(201);
    const rerun = await finished(trial, (restarted.body as RunView).id);
    expect(rerun.counts.live).toBe(1);
    expect(reader.calls).toHaveLength(1);
    expect((await calls(trial.tenantId)).map((call) => call.charged_from)).toEqual([
      'trial',
      'reused',
    ]);

    const activity = await admin.query<{ action: string }>(
      "SELECT action FROM tenant.activity_log WHERE tenant_id = $1 AND action LIKE 'facebook_import_%' ORDER BY created_at",
      [trial.tenantId],
    );
    expect(activity.rows.map((row) => row.action)).toEqual([
      'facebook_import_started',
      'facebook_import_undone',
      'facebook_import_started',
    ]);
  });

  it("pays from the plan's free taka, then the balance, pauses when it's empty, and goes on by the rules for free (FC-62, FC-64, FC-81)", async () => {
    const paid = await openShop(port, texts, 'fbp');
    connected.set(paid.tenantId, 'page-paid');
    await admin.query(
      `UPDATE control.tenants SET state = 'active', period_start = now(),
         plan_snapshot = coalesce(plan_snapshot, '{}'::jsonb) || '{"ai_import_monthly_bdt": 0.5, "products": 100}'::jsonb
       WHERE id = $1`,
      [paid.tenantId],
    );
    app.get(TenantCache).invalidateTenant(paid.tenantId);
    await pages.add('page-paid', {
      id: 'q-1',
      message: 'লিনেন পাঞ্জাবি দাম ১২০০ টাকা',
      createdAt: ago(1),
      permalink: null,
      isShare: false,
      videoUrl: null,
      photos: [21],
    });
    await pages.add('page-paid', {
      id: 'q-2',
      message: 'সুতি শাড়ি দাম ৯০০ টাকা',
      createdAt: ago(2),
      permalink: null,
      isShare: false,
      videoUrl: null,
      photos: [22],
    });
    await pages.add('page-paid', {
      id: 'q-3',
      message: 'কটন কুর্তি দাম ৭৫০ টাকা',
      createdAt: ago(3),
      permalink: null,
      isShare: false,
      videoUrl: null,
      photos: [23],
    });
    const before = reader.calls.length;

    const started = await paid.post('/facebook-import', { periodDays: 30, autoPublish: true });
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    const runId = (started.body as RunView).id;
    const paused = await finished(paid, runId);
    expect(paused.status).toBe('paused');
    expect(paused.pausedReason).toBe('balance');
    const why = JSON.stringify({
      counts: paused.counts,
      drafts: (await paid.get('/facebook-import/drafts')).body,
      calls: await calls(paid.tenantId),
    });
    expect(paused.counts.live, why).toBe(1);

    // A top-up lands (a balance changes only through a ledger entry).
    await seedBalance(admin, paid.tenantId, '0.50');
    const resumed = await paid.post(`/facebook-import/runs/${runId}/resume`, {});
    expect(resumed.status, JSON.stringify(resumed.body)).toBe(200);
    const pausedAgain = await finished(paid, runId);
    expect(pausedAgain).toMatchObject({ status: 'paused', counts: { live: 2 } });
    expect(pausedAgain.spend).toMatchObject({ fromAllowanceBdt: '0.50', fromBalanceBdt: '0.50' });

    const free = await paid.post(`/facebook-import/runs/${runId}/without-ai`, {});
    expect(free.status).toBe(200);
    const last = await finished(paid, runId);
    expect(last.status).toBe('done');
    expect(last.counts.live).toBe(3);
    expect(reader.calls.length - before).toBe(2);
    expect((await calls(paid.tenantId)).map((call) => call.charged_from)).toEqual([
      'allowance',
      'balance',
    ]);
    const ledger = await admin.query<{
      type: string;
      amount: string;
      reference: { kind: string; runId: string };
    }>(
      "SELECT type, amount, reference FROM tenant.balance_ledger WHERE tenant_id = $1 AND type = 'ai'",
      [paid.tenantId],
    );
    expect(ledger.rows).toHaveLength(1);
    expect(ledger.rows[0]?.amount).toBe('-0.50');
    expect(ledger.rows[0]?.reference).toMatchObject({ kind: 'facebook_import', runId });
  });
});

describeIfDatabase('Facebook import: the cases of FACEBOOK-CONNECT-PLAN §6', () => {
  /** A paid shop with its page connected, the plan's free ৳50 and room for products. */
  async function paidShop(prefix: string, page: string): Promise<ShopClient> {
    const shop = await openShop(port, texts, prefix);
    connected.set(shop.tenantId, page);
    await admin.query(
      `UPDATE control.tenants SET state = 'active', period_start = now(),
         plan_snapshot = coalesce(plan_snapshot, '{}'::jsonb) || '{"products": 100, "storage_mb": 500}'::jsonb
       WHERE id = $1`,
      [shop.tenantId],
    );
    app.get(TenantCache).invalidateTenant(shop.tenantId);
    return shop;
  }

  async function start(shop: ShopClient, autoPublish = true): Promise<string> {
    const started = await shop.post('/facebook-import', { periodDays: 30, autoPublish });
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    return (started.body as RunView).id;
  }

  it('keeps a price read only from a photo as a prefilled draft, never live; two prices ask (FC-27, FC-72)', async () => {
    const shop = await paidShop('fbq', 'page-prices');
    await pages.add('page-prices', {
      id: 'r-photo',
      message: 'জামদানি শাড়ি\nইনবক্সে দাম জানুন',
      createdAt: ago(1),
      permalink: null,
      isShare: false,
      videoUrl: null,
      photos: [31],
    });
    await pages.add('page-prices', {
      id: 'r-two',
      message: 'সুতি থ্রি-পিস\nরেগুলার ৳১২৫০ · অফার ৳৯৯০',
      createdAt: ago(2),
      permalink: null,
      isShare: false,
      videoUrl: null,
      photos: [32],
    });
    reader.answers.push({ word: 'জামদানি', answer: { name: 'জামদানি শাড়ি', photoPrice: 2450 } });
    reader.answers.push({
      word: 'সুতি থ্রি-পিস',
      answer: { name: 'সুতি থ্রি-পিস', price: 990, priceQuote: 'অফার ৳৯৯০' },
    });
    const run = await finished(shop, await start(shop));
    expect(run.counts).toMatchObject({ live: 0, drafts: 2 });
    const drafts = (await shop.get('/facebook-import/drafts')).body as {
      postId: string;
      reason: string;
      price: string | null;
      prices: string[];
      photoPrice: string | null;
      aiFields: string[];
    }[];
    const photo = drafts.find((draft) => draft.postId === 'r-photo');
    expect(photo).toMatchObject({ reason: 'photo_price', price: null, photoPrice: '2450.00' });
    expect(photo?.aiFields).toContain('price');
    const two = drafts.find((draft) => draft.postId === 'r-two');
    expect(two).toMatchObject({ reason: 'two_prices', price: null });
    expect([...(two?.prices ?? [])].sort()).toEqual(['1250.00', '990.00']);
    const products = await admin.query('SELECT 1 FROM tenant.products WHERE tenant_id = $1', [
      shop.tenantId,
    ]);
    expect(products.rowCount).toBe(0);
    // The seller's one tap on the photo's price makes it live.
    const confirmed = await shop.post('/facebook-import/posts/r-photo/price', {
      price: 2450,
      name: 'জামদানি শাড়ি',
    });
    expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(201);
  });

  it('undo keeps a product that has an order, and names it (FC-28)', async () => {
    const shop = await paidShop('fbu', 'page-orders');
    await pages.add('page-orders', {
      id: 's-1',
      message: 'খাদি পাঞ্জাবি দাম ১৪০০ টাকা',
      createdAt: ago(1),
      permalink: null,
      isShare: false,
      videoUrl: null,
      photos: [41],
    });
    await pages.add('page-orders', {
      id: 's-2',
      message: 'লিনেন শার্ট দাম ৯৫০ টাকা',
      createdAt: ago(2),
      permalink: null,
      isShare: false,
      videoUrl: null,
      photos: [42],
    });
    const runId = await start(shop);
    const run = await finished(shop, runId);
    expect(run.counts.live).toBe(2);
    const ordered = run.liveProducts.find((product) => product.name === 'খাদি পাঞ্জাবি');
    expect(ordered).toBeDefined();
    const orderId = randomUUID();
    const lineId = randomUUID();
    await seedOrderFor(admin, shop.tenantId, orderId, [lineId]);
    await admin.query('UPDATE tenant.order_lines SET product_id = $1 WHERE id = $2', [
      ordered?.productId,
      lineId,
    ]);

    const preview = (await shop.get(`/facebook-import/runs/${runId}/undo`)).body as {
      deleting: number;
      keptWithOrders: { productId: string }[];
    };
    expect(preview.deleting).toBe(1);
    expect(preview.keptWithOrders.map((row) => row.productId)).toEqual([ordered?.productId]);
    const undone = await shop.post(`/facebook-import/runs/${runId}/undo`, {});
    expect(undone.status, JSON.stringify(undone.body)).toBe(200);
    expect(undone.body).toMatchObject({
      deleted: 1,
      kept: [{ productId: ordered?.productId, name: 'খাদি পাঞ্জাবি' }],
    });
    const left = await admin.query<{ id: string }>(
      'SELECT id FROM tenant.products WHERE tenant_id = $1',
      [shop.tenantId],
    );
    expect(left.rows.map((row) => row.id)).toEqual([ordered?.productId]);
    // Undo stays on the summary while a kept product remains.
    expect((await shop.get(`/facebook-import/runs/${runId}`)).body).toMatchObject({
      status: 'done',
      undoable: true,
    });
  });

  it("goes on when storage is ফুল mid-import: a product its photos can't be paid for with stays a draft (FC-32, OQ-P8)", async () => {
    const shop = await paidShop('fbs', 'page-storage');
    for (const [index, name] of ['এক', 'দুই', 'তিন', 'চার'].entries()) {
      await pages.add('page-storage', {
        id: `t-${String(index)}`,
        message: `${name} নম্বর কুর্তি দাম ৮০০ টাকা`,
        createdAt: ago(index + 1),
        permalink: null,
        isShare: false,
        videoUrl: null,
        photos: [50 + index],
      });
    }
    const runId = await start(shop);
    const runner = app.get(FacebookImportRunner);
    // The listing, then the first few posts.
    expect(await runner.step({ tenantId: shop.tenantId, runId })).toBe('continue');
    expect(await runner.step({ tenantId: shop.tenantId, runId })).toBe('continue');
    await admin.query(
      `UPDATE control.tenants SET plan_snapshot = plan_snapshot || '{"storage_mb": 0}'::jsonb WHERE id = $1`,
      [shop.tenantId],
    );
    app.get(TenantCache).invalidateTenant(shop.tenantId);
    // OVER-QUOTA-ORDERS-DESIGN OQ-S1, OQ-P8: storage past the plan no longer stops the import (it used to stop it,
    // FC-32): the photos are kept, and the product they'd be paid for with is a draft, saying why -- nothing charged
    // without the seller's yes on the import's one total (OQ-P3).
    const done = await finished(shop, runId);
    expect(done).toMatchObject({ status: 'done', counts: { live: 3, drafts: 1, waiting: 0 } });
    const charged = await admin.query(
      "SELECT 1 FROM tenant.balance_ledger WHERE tenant_id = $1 AND type IN ('storage_over', 'product_fee')",
      [shop.tenantId],
    );
    expect(charged.rowCount).toBe(0);
  });

  it('reads a post by the rules, free, when its AI call keeps failing (FC-53, FC-66)', async () => {
    const shop = await paidShop('fbf', 'page-failing');
    await pages.add('page-failing', {
      id: 'u-1',
      message: 'ভাঙা লিংকের ব্যাগ দাম ১১০০ টাকা',
      createdAt: ago(1),
      permalink: null,
      isShare: false,
      videoUrl: null,
      photos: [61],
    });
    reader.failing.add('ভাঙা লিংকের');
    const runId = await start(shop);
    const runner = app.get(FacebookImportRunner);
    expect(await runner.step({ tenantId: shop.tenantId, runId })).toBe('continue');
    // The job's first two tries fail and are retried; the third reads the post by the rules.
    await expect(runner.step({ tenantId: shop.tenantId, runId })).rejects.toThrow('503');
    await expect(runner.step({ tenantId: shop.tenantId, runId })).rejects.toThrow('503');
    const run = await finished(shop, runId);
    expect(run).toMatchObject({ status: 'done', counts: { live: 1 } });
    expect(await calls(shop.tenantId)).toEqual([{ charged_from: 'failed', charged_bdt: '0.00' }]);
    const ledger = await admin.query(
      "SELECT 1 FROM tenant.balance_ledger WHERE tenant_id = $1 AND type = 'ai'",
      [shop.tenantId],
    );
    expect(ledger.rowCount).toBe(0);
  });
  it('reaches the one sheet: the total past the plan first, then each product charged as it is made, never past the yes; the rest stay drafts (OQ-P3)', async () => {
    const shop = await paidShop('fbt', 'page-total');
    for (const [index, name] of ['এক', 'দুই', 'তিন', 'চার'].entries()) {
      await pages.add('page-total', {
        id: `oq-total-${String(index)}`,
        message: `${name} নম্বর পাঞ্জাবি দাম ৯০০ টাকা`,
        createdAt: ago(index + 1),
        permalink: null,
        isShare: false,
        videoUrl: null,
        photos: [90 + index],
      });
    }
    // The plan holds 1 product; storage has room.
    await admin.query(
      `UPDATE control.tenants SET plan_snapshot = plan_snapshot || '{"products": 1}'::jsonb WHERE id = $1`,
      [shop.tenantId],
    );
    app.get(TenantCache).invalidateTenant(shop.tenantId);
    await seedBalance(admin, shop.tenantId, '20.00');
    const estimate = await shop.get('/facebook-import/estimate?periodDays=30');
    expect(estimate.status, JSON.stringify(estimate.body)).toBe(200);
    // "3টা প্রোডাক্ট · 750 ক্রেডিট": the four posts, one fits; 250 credits each past it.
    expect((estimate.body as { overLimit: unknown }).overLimit).toEqual({
      limit: 1,
      products: 3,
      product: 750,
      storageMb: 0,
      storage: 0,
      limitMb: 500,
      total: 750,
      balance: 2000,
    });
    // The seller says yes to 500 credits' worth: two products past the plan are charged as they are made; the third
    // would take more than is left of the yes, so it stays a draft, saying why.
    const started = await shop.post('/facebook-import', {
      periodDays: 30,
      autoPublish: true,
      overLimit: { credits: 500 },
    });
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    const done = await finished(shop, (started.body as RunView).id);
    expect(done).toMatchObject({ status: 'done', counts: { live: 3, drafts: 1, waiting: 0 } });
    const charges = await admin.query<{ amount: string; reference: { kind: string } }>(
      "SELECT amount, reference FROM tenant.balance_ledger WHERE tenant_id = $1 AND type = 'product_fee' ORDER BY id",
      [shop.tenantId],
    );
    expect(charges.rows.map((row) => [row.amount, row.reference.kind])).toEqual([
      ['-2.50', 'over_limit'],
      ['-2.50', 'over_limit'],
    ]);
    const drafts = (await shop.get('/facebook-import/drafts')).body as {
      postId: string;
      reason: string;
    }[];
    expect(drafts.map((draft) => draft.reason)).toEqual(['limit']);
    const postId = drafts[0]?.postId ?? '';

    // OQ-P1, OQ-P3: pricing that draft reaches the product's own sheet; with the seller's yes it is made and charged.
    const asked = await shop.post(`/facebook-import/posts/${postId}/price`, {
      price: 900,
      name: 'পাঞ্জাবি',
    });
    expect(asked.status, JSON.stringify(asked.body)).toBe(402);
    expect(errorOf(asked)).toMatchObject({ code: 'plan_limit_reached' });
    const priced = await shop.post(`/facebook-import/posts/${postId}/price`, {
      price: 900,
      name: 'পাঞ্জাবি',
      overLimit: { credits: 250 },
    });
    expect(priced.status, JSON.stringify(priced.body)).toBe(201);
    const after = await admin.query(
      "SELECT 1 FROM tenant.balance_ledger WHERE tenant_id = $1 AND type = 'product_fee'",
      [shop.tenantId],
    );
    expect(after.rowCount).toBe(3);
  });
});
