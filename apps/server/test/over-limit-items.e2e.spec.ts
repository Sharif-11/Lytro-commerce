import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app/app.module';
import { BalanceService } from '../src/modules/balance/services/balance.service';
import { PlanLimitOverridesService } from '../src/modules/billing/services/plan-limit-overrides.service';
import { MediaProcessor } from '../src/modules/media/services/media-processor';
import { MEDIA_STORAGE } from '../src/modules/media/tokens';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { MemoryStorage } from './support/memory-storage';
import { prepareTestDatabase, seedBalance } from './support/database';
import { postJson, sendExact, type HttpResult } from './support/http';
import { errorOf, openShop, staffWith, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// OVER-QUOTA-ORDERS-DESIGN §3a-§3c, decision 22 (approved by the owner 2026-12-22): products, MB and staff seats past a
// plan are never refused -- each costs credits with the seller's yes on one sheet (a product 250, an MB 50 rounded up, a
// seat 4,900), from any credits (the plan's first, decision 23), and staff who may not spend them are asked to tell the
// owner. Archived products keep counting; restoring one charges nothing; a product's photos past the storage are paid
// with its save; uploads elsewhere ask at their start, unless the shop's switch pays them; the biggest files are listed
// first. Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_over_limit_items_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const OPERATOR_ID = randomUUID();

// Image work on one thread here, so this file leaves the other spec files their share of the machine.
sharp.concurrency(1);

let app: INestApplication;
let port: number;
let admin: pg.Client;
const texts = new SmsCapture();
const storage = new MemoryStorage();

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'over-limit-items-e2e-otp-secret-0123456789';
  process.env['PLATFORM_DOMAIN'] = 'localhost';
  process.env['MEDIA_PUBLIC_BASE_URL'] = 'https://media.example.test';
  admin = new pg.Client({ connectionString: urls.adminDbUrl });
  await admin.connect();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SMS_PROVIDER)
    .useValue(texts.provider)
    .overrideProvider(MEDIA_STORAGE)
    .useValue(storage)
    .compile();
  ({ app, port } = await listenOn(moduleRef));
});

afterAll(async () => {
  if (!ADMIN_URL) return;
  await app.close();
  await admin.end();
});

interface Limits {
  products?: number | null;
  storage_mb?: number | null;
  staff?: number | null;
}

/** A shop on a paid plan with these limits (the rest roomy), holding `balance` taka of top-up credits. */
async function limitedShop(limits: Limits, balance = '100.00'): Promise<ShopClient> {
  const shop = await openShop(port, texts, 'ol');
  await setLimits(shop, limits);
  await seedBalance(admin, shop.tenantId, balance);
  return shop;
}

async function setLimits(shop: ShopClient, limits: Limits): Promise<void> {
  await admin.query(
    `UPDATE control.tenants SET state = 'active', plan_snapshot = $2::jsonb,
       period_start = now() - interval '1 day', period_end = now() + interval '29 days'
     WHERE id = $1`,
    [shop.tenantId, JSON.stringify({ products: 1000, storage_mb: 1000, staff: 10, ...limits })],
  );
}

function newProduct(shop: ShopClient, extra: Record<string, unknown> = {}): Promise<HttpResult> {
  return shop.post('/products', {
    name: `Kurti ${randomUUID().slice(0, 6)}`,
    basePrice: 950,
    ...extra,
  });
}

async function made(shop: ShopClient, extra: Record<string, unknown> = {}): Promise<string> {
  const answer = await newProduct(shop, extra);
  expect(answer.status, JSON.stringify(answer.body)).toBe(201);
  return (answer.body as { id: string }).id;
}

interface Line {
  amount: string;
  pot: string;
  reference: Record<string, unknown>;
}

async function ledger(tenantId: string, type: string): Promise<Line[]> {
  const { rows } = await admin.query<Line>(
    'SELECT amount, pot, reference FROM tenant.balance_ledger WHERE tenant_id = $1 AND type = $2 ORDER BY id',
    [tenantId, type],
  );
  return rows;
}

async function pots(tenantId: string): Promise<{ total: string; prepaid: string }> {
  const { rows } = await admin.query<{ balance_amount: string; prepaid_amount: string }>(
    'SELECT balance_amount, prepaid_amount FROM control.tenants WHERE id = $1',
    [tenantId],
  );
  return { total: rows[0]?.balance_amount ?? '', prepaid: rows[0]?.prepaid_amount ?? '' };
}

async function productCount(tenantId: string): Promise<number> {
  const { rows } = await admin.query<{ n: string }>(
    'SELECT count(*) AS n FROM tenant.products WHERE tenant_id = $1',
    [tenantId],
  );
  return Number(rows[0]?.n ?? 0);
}

/** A flat-coloured JPEG, small and quick. */
function photo(width = 400, height = 300): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 200, g: 60, b: 90 } },
  })
    .jpeg()
    .toBuffer();
}

/** A JPEG of noise: large on disk. */
function noisyPhoto(width: number, height: number): Promise<Buffer> {
  return sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 95 })
    .toBuffer();
}

function startUpload(
  shop: ShopClient,
  file: Buffer,
  body: Record<string, unknown> = {},
  headers?: Record<string, string>,
): Promise<HttpResult> {
  const request = {
    kind: 'image',
    contentType: 'image/jpeg',
    bytes: file.length,
    purpose: 'product_image',
    ...body,
  };
  return headers
    ? postJson(port, '/media/uploads', request, headers)
    : shop.post('/media/uploads', request);
}

interface MediaRow {
  id: string;
  status: string;
  bytes: number;
  failure: string | null;
}

/** Sends a started upload's file and runs its processing, as the browser and the worker would. */
async function finish(shop: ShopClient, started: HttpResult, file: Buffer): Promise<MediaRow> {
  expect(started.status, JSON.stringify(started.body)).toBe(201);
  const { media, upload } = started.body as {
    media: { id: string };
    upload: { url: string };
  };
  expect(storage.send(upload.url, file, 'image/jpeg')).toBe(200);
  const finished = await shop.post(`/media/${media.id}/finish`, {});
  expect(finished.status, JSON.stringify(finished.body)).toBe(201);
  await app.get(MediaProcessor).process(shop.tenantId, media.id);
  return (await shop.get(`/media/${media.id}`)).body as MediaRow;
}

async function upload(
  shop: ShopClient,
  file: Buffer,
  body: Record<string, unknown> = {},
): Promise<MediaRow> {
  return finish(shop, await startUpload(shop, file, body), file);
}

async function mediaRow(
  id: string,
): Promise<{ storage_due_bytes: string | null; over_limit_credits: number | null }> {
  const { rows } = await admin.query<{
    storage_due_bytes: string | null;
    over_limit_credits: number | null;
  }>('SELECT storage_due_bytes, over_limit_credits FROM tenant.media WHERE id = $1', [id]);
  const row = rows[0];
  if (!row) throw new Error('no such media');
  return row;
}

async function storedBytes(tenantId: string): Promise<number> {
  const { rows } = await admin.query<{ n: string | null }>(
    'SELECT sum(bytes) AS n FROM tenant.media_objects WHERE tenant_id = $1',
    [tenantId],
  );
  return Number(rows[0]?.n ?? 0);
}

/** Puts a role on a new staff member through the shop's own API and signs them in; the headers to call as them. */
async function staffHolding(
  shop: ShopClient,
  permissions: string[],
): Promise<Record<string, string>> {
  await app
    .get(PlanLimitOverridesService)
    .set(shop.tenantId, 'staff', 10, 'room for the test staff', OPERATOR_ID);
  return staffWith(port, texts, admin, shop, permissions);
}

describeIfDatabase('a product past the plan (OQ-P1 to OQ-P6, OQ-P11)', () => {
  it('asks with the sheet past the limit; the yes makes it and takes 250 credits in one line', async () => {
    const shop = await limitedShop({ products: 2, storage_mb: 50 });
    await made(shop);
    await made(shop);
    expect(await ledger(shop.tenantId, 'product_fee')).toEqual([]);
    const asked = await newProduct(shop);
    expect(asked.status).toBe(402);
    expect(errorOf(asked)).toMatchObject({
      code: 'plan_limit_reached',
      details: {
        metric: 'products',
        products: 2,
        product: 250,
        storageMb: 0,
        storage: 0,
        limitMb: 50,
        total: 250,
        balance: 10000,
      },
    });
    // LIM-01: what would give the shop room (an upgrade, the +500 add-on), as every limit's refusal carries.
    expect(errorOf(asked).details['suggestions']).toBeDefined();
    expect(await productCount(shop.tenantId)).toBe(2);
    // A yes for less than it costs now is refused, nothing made or charged.
    const less = await newProduct(shop, { overLimit: { credits: 100 } });
    expect(less.status).toBe(409);
    expect(errorOf(less).details).toMatchObject({ total: 250 });
    const id = await made(shop, { overLimit: { credits: 250 } });
    const lines = await ledger(shop.tenantId, 'product_fee');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      amount: '-2.50',
      reference: { productId: id, kind: 'over_limit' },
    });
    expect((await pots(shop.tenantId)).total).toBe('97.50');
  });

  it('short of credits the yes is refused, the top-up leading, and nothing is made', async () => {
    const shop = await limitedShop({ products: 0 }, '2.00');
    const refused = await newProduct(shop, { overLimit: { credits: 250 } });
    expect(refused.status).toBe(429);
    expect(errorOf(refused)).toMatchObject({
      code: 'quota_exceeded',
      details: { balance: '2.00', needed: '2.50' },
    });
    expect(await productCount(shop.tenantId)).toBe(0);
    expect(await ledger(shop.tenantId, 'product_fee')).toEqual([]);
  });

  it('OQ-P11: archived products keep counting; restoring one is free; deleting one for good frees a place', async () => {
    const shop = await limitedShop({ products: 1 });
    const first = await made(shop);
    expect((await shop.delete(`/products/${first}`)).status).toBe(200);
    // Archived, it still holds its place.
    expect((await newProduct(shop)).status).toBe(402);
    const second = await made(shop, { overLimit: { credits: 250 } });
    const restored = await shop.post(`/products/${first}/restore`, {});
    expect(restored.status, JSON.stringify(restored.body)).toBe(201);
    expect(await ledger(shop.tenantId, 'product_fee')).toHaveLength(1);
    // OQ-P4: deleting for good frees a place, with no refund.
    expect((await shop.delete(`/products/${second}`)).status).toBe(200);
    const gone = await shop.delete(`/products/${second}?hard=true`);
    expect(gone.status, JSON.stringify(gone.body)).toBeLessThan(300);
    expect(await productCount(shop.tenantId)).toBe(1);
    expect((await newProduct(shop)).status).toBe(402);
    expect((await shop.delete(`/products/${first}`)).status).toBe(200);
    expect((await shop.delete(`/products/${first}?hard=true`)).status).toBeLessThan(300);
    expect((await newProduct(shop)).status).toBe(201);
    expect(await ledger(shop.tenantId, 'product_fee')).toHaveLength(1);
  });

  it('OQ-P3: a copy counts as adding one: the same sheet, then charged', async () => {
    const shop = await limitedShop({ products: 1 });
    const source = await made(shop);
    const asked = await shop.post(`/products/${source}/duplicate`, {});
    expect(asked.status).toBe(402);
    expect(errorOf(asked).details).toMatchObject({ products: 1, total: 250 });
    const copied = await shop.post(`/products/${source}/duplicate`, {
      overLimit: { credits: 250 },
    });
    expect(copied.status, JSON.stringify(copied.body)).toBe(201);
    const lines = await ledger(shop.tenantId, 'product_fee');
    expect(lines).toHaveLength(1);
    expect(lines[0]?.reference).toMatchObject({
      productId: (copied.body as { id: string }).id,
      kind: 'over_limit',
    });
  });

  it('OQ-P6: staff who may not spend the credits are asked to tell the owner; within the limit they add freely', async () => {
    const shop = await openShop(port, texts, 'olstaff');
    const writer = await staffHolding(shop, ['products:read', 'products:manage']);
    await setLimits(shop, { products: 1 });
    await seedBalance(admin, shop.tenantId, '100.00');
    const body = (name: string, extra: Record<string, unknown> = {}) => ({
      name,
      basePrice: 500,
      ...extra,
    });
    const fits = await postJson(port, '/products', body('First'), writer);
    expect(fits.status, JSON.stringify(fits.body)).toBe(201);
    const refused = await postJson(port, '/products', body('Second'), writer);
    expect(refused.status).toBe(403);
    expect(errorOf(refused)).toMatchObject({
      code: 'forbidden',
      details: { limit: 'products', products: 1 },
    });
    const evenWithYes = await postJson(
      port,
      '/products',
      body('Second', { overLimit: { credits: 250 } }),
      writer,
    );
    expect(evenWithYes.status).toBe(403);
    expect(await ledger(shop.tenantId, 'product_fee')).toEqual([]);
  });

  it("decision 23: a charge between renewals is paid from any credits, the plan's own first", async () => {
    const shop = await limitedShop({ products: 0 }, '10.00');
    const balance = app.get(BalanceService);
    await balance.runStandalone(shop.tenantId, (tx) =>
      balance.creditPrepaid(tx, {
        tenantId: shop.tenantId,
        amount: '5.00',
        planPaymentId: randomUUID(),
      }),
    );
    await made(shop, { overLimit: { credits: 250 } });
    const lines = await ledger(shop.tenantId, 'product_fee');
    expect(lines.map((line) => [line.pot, line.amount])).toEqual([['prepaid', '-2.50']]);
    expect(await pots(shop.tenantId)).toEqual({ total: '12.50', prepaid: '2.50' });
  });
});

describeIfDatabase(
  "a product's photos past the storage, paid with its save (OQ-P8 to OQ-P10)",
  () => {
    it('keeps the upload, then charges the product and its MB once, on one sheet', async () => {
      const shop = await limitedShop({ products: 0, storage_mb: 0 });
      // OQ-P8: a product photo past the storage is never refused at its upload.
      const pic = await upload(shop, await photo());
      expect(pic.status, JSON.stringify(pic)).toBe('ready');
      expect(Number((await mediaRow(pic.id)).storage_due_bytes)).toBeGreaterThan(0);
      expect(await ledger(shop.tenantId, 'storage_over')).toEqual([]);
      const asked = await newProduct(shop, { imageIds: [pic.id] });
      expect(asked.status).toBe(402);
      expect(errorOf(asked).details).toMatchObject({
        products: 0,
        product: 250,
        storageMb: 1,
        storage: 50,
        limitMb: 0,
        total: 300,
      });
      // OQ-P10: nothing is charged for a product never saved.
      expect(await ledger(shop.tenantId, 'storage_over')).toEqual([]);
      const id = await made(shop, { imageIds: [pic.id], overLimit: { credits: 300 } });
      expect((await ledger(shop.tenantId, 'product_fee')).map((line) => line.amount)).toEqual([
        '-2.50',
      ]);
      const mb = await ledger(shop.tenantId, 'storage_over');
      expect(mb).toHaveLength(1);
      expect(mb[0]).toMatchObject({
        amount: '-0.50',
        reference: { mb: 1, mediaIds: [pic.id], productId: id },
      });
      expect((await mediaRow(pic.id)).storage_due_bytes).toBeNull();
      expect((await pots(shop.tenantId)).total).toBe('97.00');
    });

    it('OQ-P9: new photos past the storage on a saved product: the storage line alone, at the save', async () => {
      const shop = await limitedShop({ storage_mb: 1000 });
      const id = await made(shop);
      await setLimits(shop, { storage_mb: 0 });
      const first = await upload(shop, await photo(500, 400));
      const second = await upload(shop, await photo(300, 200));
      const asked = await shop.put(`/products/${id}/images`, { mediaIds: [first.id, second.id] });
      expect(asked.status).toBe(402);
      const sheet = errorOf(asked).details;
      expect(sheet).toMatchObject({ products: null, product: 0, limitMb: 0 });
      // Two small files past the limit together: one whole MB, one line.
      expect(sheet['storageMb']).toBe(1);
      expect(sheet['total']).toBe(50);
      const saved = await shop.put(`/products/${id}/images`, {
        mediaIds: [first.id, second.id],
        overLimit: { credits: 50 },
      });
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);
      const mb = await ledger(shop.tenantId, 'storage_over');
      expect(mb.map((line) => line.amount)).toEqual(['-0.50']);
      expect((mb[0]?.reference['mediaIds'] as string[]).sort()).toEqual(
        [first.id, second.id].sort(),
      );
      // Saved again with the same photos: paid already, nothing more.
      const again = await shop.put(`/products/${id}/images`, { mediaIds: [first.id, second.id] });
      expect(again.status, JSON.stringify(again.body)).toBe(200);
      expect(await ledger(shop.tenantId, 'storage_over')).toHaveLength(1);
      expect(await ledger(shop.tenantId, 'product_fee')).toEqual([]);
    });
  },
);

describeIfDatabase('an upload past the storage outside a product (OQ-S1, OQ-S4, OQ-S5)', () => {
  it('asks at its start; the yes keeps it and charges its whole MB once it is stored', async () => {
    const shop = await limitedShop({ storage_mb: 0 });
    const file = await photo();
    const asked = await startUpload(shop, file, { purpose: 'category_image' });
    expect(asked.status).toBe(402);
    expect(errorOf(asked)).toMatchObject({
      code: 'plan_limit_reached',
      details: { metric: 'storage', storage_mb: 0, mb: 1, credits: 50, balance: 10000 },
    });
    const less = await startUpload(shop, file, {
      purpose: 'category_image',
      overLimit: { credits: 10 },
    });
    expect(less.status).toBe(409);
    const started = await startUpload(shop, file, {
      purpose: 'category_image',
      overLimit: { credits: 50 },
    });
    const kept = await finish(shop, started, file);
    expect(kept.status).toBe('ready');
    expect((await mediaRow(kept.id)).over_limit_credits).toBe(50);
    const lines = await ledger(shop.tenantId, 'storage_over');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ amount: '-0.50', reference: { mb: 1, mediaIds: [kept.id] } });
    expect(await storedBytes(shop.tenantId)).toBeGreaterThan(0);
  });

  it('short of credits the yes is refused at the start', async () => {
    const shop = await limitedShop({ storage_mb: 0 }, '0.20');
    const file = await photo();
    const refused = await startUpload(shop, file, {
      purpose: 'category_image',
      overLimit: { credits: 50 },
    });
    expect(refused.status).toBe(429);
    expect(errorOf(refused).code).toBe('quota_exceeded');
  });

  it("OQ-S4: the shop's switch pays without asking while credits last; short, the sheet comes back", async () => {
    const shop = await limitedShop({ storage_mb: 0 }, '0.60');
    const on = await shop.put('/over-quota/settings', { autoPayStorage: true });
    expect(on.status, JSON.stringify(on.body)).toBe(200);
    expect(on.body).toMatchObject({ autoPayStorage: true, autoUnlock: false });
    const file = await photo();
    const first = await finish(
      shop,
      await startUpload(shop, file, { purpose: 'category_image' }),
      file,
    );
    expect(first.status).toBe('ready');
    expect(await ledger(shop.tenantId, 'storage_over')).toHaveLength(1);
    // 0.10 left of the 0.50 an MB costs: asked again.
    const asked = await startUpload(shop, file, { purpose: 'category_image' });
    expect(asked.status).toBe(402);
    expect(errorOf(asked).details).toMatchObject({ credits: 50, balance: 10 });
  });

  it('staff who may not spend the credits are asked to tell the owner', async () => {
    const shop = await openShop(port, texts, 'olmedia');
    const uploader = await staffHolding(shop, ['products:read', 'products:manage']);
    await setLimits(shop, { storage_mb: 0 });
    await seedBalance(admin, shop.tenantId, '100.00');
    const refused = await startUpload(
      shop,
      await photo(),
      { purpose: 'category_image', overLimit: { credits: 50 } },
      uploader,
    );
    expect(refused.status).toBe(403);
    expect(errorOf(refused)).toMatchObject({ code: 'forbidden', details: { limit: 'storage' } });
  });

  it('OQ-D9: lists the biggest files first, each with its bytes and where it is used', async () => {
    const shop = await limitedShop({ storage_mb: 1000 });
    const small = await upload(shop, await photo(200, 150), { purpose: 'category_image' });
    const big = await upload(shop, await noisyPhoto(900, 700), { purpose: 'category_image' });
    const read = await shop.get('/media/biggest?limit=5');
    expect(read.status, JSON.stringify(read.body)).toBe(200);
    const files = (read.body as { media: { id: string; bytes: number; uses: unknown }[] }).media;
    expect(files.map((file) => file.id)).toEqual([big.id, small.id]);
    expect(files[0]?.bytes).toBeGreaterThan(files[1]?.bytes ?? 0);
    expect(files[0]?.uses).toBeDefined();
    const one = await shop.get('/media/biggest?limit=1');
    expect((one.body as { media: unknown[] }).media).toHaveLength(1);
  });

  it('OQ-D9: names what each file shows on -- the product and which of its photos -- and nothing for a loose one', async () => {
    const shop = await limitedShop({ storage_mb: 1000 });
    const first = await upload(shop, await photo(300, 200), { purpose: 'product_image' });
    const second = await upload(shop, await noisyPhoto(900, 700), { purpose: 'product_image' });
    const loose = await upload(shop, await photo(200, 150), { purpose: 'category_image' });
    const made = await shop.post('/products', {
      name: 'কটন পাঞ্জাবি',
      basePrice: 900,
      imageIds: [first.id, second.id],
    });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const read = await shop.get('/media/biggest?limit=5');
    expect(read.status, JSON.stringify(read.body)).toBe(200);
    const files = (read.body as { media: { id: string; usedBy: unknown }[] }).media;
    const usedBy = new Map(files.map((file) => [file.id, file.usedBy]));
    expect(usedBy.get(second.id)).toEqual({ name: 'কটন পাঞ্জাবি', photo: 2 });
    expect(usedBy.get(first.id)).toEqual({ name: 'কটন পাঞ্জাবি', photo: 1 });
    expect(usedBy.get(loose.id)).toBeNull();
  });
});

describeIfDatabase('a staff seat past the plan (decision 22)', () => {
  const STAFF_PASSWORD = 'staff-pass-2468';

  async function role(shop: ShopClient): Promise<string> {
    const made = await shop.post('/roles', { name: 'Packer', permissions: ['orders:read'] });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    return (made.body as { id: string }).id;
  }

  it('asks past the seats; the yes adds them for 4,900 credits; reactivating past the seats asks again', async () => {
    const shop = await limitedShop({ staff: 1 });
    const roleId = await role(shop);
    const member = { phone: texts.freshPhone(), password: STAFF_PASSWORD, roleIds: [roleId] };
    const asked = await shop.post('/staff', member);
    expect(asked.status).toBe(402);
    expect(errorOf(asked)).toMatchObject({
      code: 'plan_limit_reached',
      details: { metric: 'seats', credits: 4900, balance: 10000 },
    });
    expect(errorOf(asked).details['suggestions']).toBeDefined();
    const less = await shop.post('/staff', { ...member, overLimit: { credits: 1000 } });
    expect(less.status).toBe(409);
    const added = await shop.post('/staff', { ...member, overLimit: { credits: 4900 } });
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    const staffId = (added.body as { id: string }).id;
    const seats = await ledger(shop.tenantId, 'seat_over');
    expect(seats).toHaveLength(1);
    expect(seats[0]).toMatchObject({ amount: '-49.00', reference: { staffId } });
    // A seat freed is free at once; no refund.
    const off = await shop.patch(`/staff/${staffId}`, { active: false });
    expect(off.status, JSON.stringify(off.body)).toBe(200);
    expect(await ledger(shop.tenantId, 'seat_over')).toHaveLength(1);
    // Back past the seats: the same sheet, then charged again.
    const back = await shop.patch(`/staff/${staffId}`, { active: true });
    expect(back.status).toBe(402);
    const paid = await shop.patch(`/staff/${staffId}`, {
      active: true,
      overLimit: { credits: 4900 },
    });
    expect(paid.status, JSON.stringify(paid.body)).toBe(200);
    expect((paid.body as { active: boolean }).active).toBe(true);
    expect((await ledger(shop.tenantId, 'seat_over')).map((line) => line.amount)).toEqual([
      '-49.00',
      '-49.00',
    ]);
    expect((await pots(shop.tenantId)).total).toBe('2.00');
  });

  it('within the seats nothing is asked; short of credits the yes is refused and nobody is added', async () => {
    const shop = await limitedShop({ staff: 2 }, '20.00');
    const roleId = await role(shop);
    const fits = await shop.post('/staff', {
      phone: texts.freshPhone(),
      password: STAFF_PASSWORD,
      roleIds: [roleId],
    });
    expect(fits.status, JSON.stringify(fits.body)).toBe(201);
    const short = await shop.post('/staff', {
      phone: texts.freshPhone(),
      password: STAFF_PASSWORD,
      roleIds: [roleId],
      overLimit: { credits: 4900 },
    });
    expect(short.status).toBe(429);
    const { rows } = await admin.query<{ n: string }>(
      'SELECT count(*) AS n FROM tenant.users WHERE tenant_id = $1 AND NOT is_owner',
      [shop.tenantId],
    );
    expect(Number(rows[0]?.n)).toBe(1);
    expect(await ledger(shop.tenantId, 'seat_over')).toEqual([]);
  });

  it('staff who may manage staff but not spend the credits are asked to tell the owner', async () => {
    const shop = await openShop(port, texts, 'olseat');
    const manager = await staffHolding(shop, ['staff:read', 'staff:manage']);
    // The owner and the manager fill the plan's 2 seats.
    await setLimits(shop, { staff: 2 });
    await app
      .get(PlanLimitOverridesService)
      .set(shop.tenantId, 'staff', 2, 'two seats for the test', OPERATOR_ID);
    await seedBalance(admin, shop.tenantId, '100.00');
    const roleId = await role(shop);
    const refused = await postJson(
      port,
      '/staff',
      {
        phone: texts.freshPhone(),
        password: STAFF_PASSWORD,
        roleIds: [roleId],
        overLimit: { credits: 4900 },
      },
      manager,
    );
    expect(refused.status).toBe(403);
    expect(errorOf(refused)).toMatchObject({ code: 'forbidden', details: { limit: 'staff' } });
    expect(await ledger(shop.tenantId, 'seat_over')).toEqual([]);
  });
});

describeIfDatabase('the switches past the limits (OQ-8, OQ-S4)', () => {
  it('are off by default, set one at a time, and refuse an unknown field', async () => {
    const shop = await limitedShop({});
    const start = (await shop.get('/over-quota')).body as Record<string, unknown>;
    expect(start).toMatchObject({ autoUnlock: false, autoPayStorage: false, canPay: true });
    const one = await shop.put('/over-quota/settings', { autoUnlock: true });
    expect(one.body).toMatchObject({ autoUnlock: true, autoPayStorage: false });
    const other = await shop.put('/over-quota/settings', { autoPayStorage: true });
    expect(other.body).toMatchObject({ autoUnlock: true, autoPayStorage: true });
    const wrong = await shop.put('/over-quota/settings', { autoBuy: true });
    expect(wrong.status).toBe(400);
    expect(((await shop.get('/over-quota')).body as { credits: string }).credits).toBe('100.00');
  });

  it("are refused to staff without the shop's balance, who still read where the shop stands", async () => {
    const shop = await openShop(port, texts, 'olsw');
    const reader = await staffHolding(shop, ['orders:read']);
    const put = await sendExact(
      port,
      'PUT',
      '/api/v1/over-quota/settings',
      { autoPayStorage: true },
      { ...reader, 'content-type': 'application/json' },
    );
    expect(put.status).toBe(403);
    const read = await sendExact(port, 'GET', '/api/v1/over-quota', undefined, reader);
    expect(read.status).toBe(200);
    expect(read.body).toMatchObject({ canPay: false, autoPayStorage: false });
  });
});

describeIfDatabase(
  'a trial past its products, storage or seats: a plan only, never credits (§3a)',
  () => {
    const STAFF_PASSWORD = 'staff-pass-2468';
    /** What a trial's refusal never names: no credits figure of any kind. */
    const CREDITS_FIELDS = ['product', 'storage', 'storageMb', 'total', 'balance', 'credits'];

    /** A trial shop with these limits laid on its trial's own, holding 100 taka of top-up credits it may never spend here. */
    async function trialShop(limits: Limits): Promise<ShopClient> {
      const shop = await openShop(port, texts, 'oltr');
      await admin.query(
        `UPDATE control.tenants SET plan_snapshot = coalesce(plan_snapshot, '{}'::jsonb) || $2::jsonb WHERE id = $1`,
        [shop.tenantId, JSON.stringify(limits)],
      );
      await seedBalance(admin, shop.tenantId, '100.00');
      return shop;
    }

    /** OVER-QUOTA-ORDERS-DESIGN §3a (the owner, 2026-12-25): the one refusal a trial gets past a limit. */
    function expectTrialRefusal(
      answer: HttpResult,
      limit: 'products' | 'storage' | 'staff',
      figures: Record<string, unknown> = {},
    ): void {
      expect(answer.status, JSON.stringify(answer.body)).toBe(402);
      const metric = { products: 'products', storage: 'storage', staff: 'seats' }[limit];
      expect(errorOf(answer)).toMatchObject({
        code: 'plan_limit_reached',
        message: 'ট্রায়ালের লিমিট শেষ। আরও যোগ করতে একটা প্ল্যান নিন।',
        details: { trial: true, limit, metric, ...figures },
      });
      for (const field of CREDITS_FIELDS) expect(errorOf(answer).details).not.toHaveProperty(field);
    }

    async function newRole(shop: ShopClient): Promise<string> {
      const made = await shop.post('/roles', { name: 'Packer', permissions: ['orders:read'] });
      expect(made.status, JSON.stringify(made.body)).toBe(201);
      return (made.body as { id: string }).id;
    }

    it('refuses a product past the trial products, a yes sent anyway, and a copy; nothing made or charged', async () => {
      const shop = await trialShop({ products: 1 });
      const first = await made(shop);
      expectTrialRefusal(await newProduct(shop), 'products', { products: 1 });
      expectTrialRefusal(await newProduct(shop, { overLimit: { credits: 250 } }), 'products', {
        products: 1,
      });
      expectTrialRefusal(await shop.post(`/products/${first}/duplicate`, {}), 'products', {
        products: 1,
      });
      expectTrialRefusal(
        await shop.post(`/products/${first}/duplicate`, { overLimit: { credits: 250 } }),
        'products',
        { products: 1 },
      );
      expect(await productCount(shop.tenantId)).toBe(1);
      expect(await ledger(shop.tenantId, 'product_fee')).toEqual([]);
      expect((await pots(shop.tenantId)).total).toBe('100.00');
    });

    it("refuses any upload past the trial's storage at its start -- a product's photo too -- whatever was said yes to", async () => {
      const shop = await trialShop({ storage_mb: 0 });
      const file = await photo();
      // A product's photo is not left for a save to pay on a trial: refused before any file is sent.
      expectTrialRefusal(await startUpload(shop, file), 'storage', { storage_mb: 0 });
      expectTrialRefusal(await startUpload(shop, file, { purpose: 'category_image' }), 'storage', {
        storage_mb: 0,
      });
      expectTrialRefusal(
        await startUpload(shop, file, { purpose: 'category_image', overLimit: { credits: 50 } }),
        'storage',
      );
      // The shop's switch pays nothing on a trial either.
      expect((await shop.put('/over-quota/settings', { autoPayStorage: true })).status).toBe(200);
      expectTrialRefusal(await startUpload(shop, file, { purpose: 'category_image' }), 'storage');
      expect(await ledger(shop.tenantId, 'storage_over')).toEqual([]);
      expect(await storedBytes(shop.tenantId)).toBe(0);
    });

    it("refuses a seat past the trial's seats, and a reactivation past them, whatever was said yes to", async () => {
      const shop = await trialShop({ staff: 2 });
      const roleId = await newRole(shop);
      const member = () => ({
        phone: texts.freshPhone(),
        password: STAFF_PASSWORD,
        roleIds: [roleId],
      });
      const fits = await shop.post('/staff', member());
      expect(fits.status, JSON.stringify(fits.body)).toBe(201);
      const staffId = (fits.body as { id: string }).id;
      expectTrialRefusal(await shop.post('/staff', member()), 'staff', { seats: 2 });
      expectTrialRefusal(
        await shop.post('/staff', { ...member(), overLimit: { credits: 4900 } }),
        'staff',
        { seats: 2 },
      );
      expect((await shop.patch(`/staff/${staffId}`, { active: false })).status).toBe(200);
      expect((await shop.post('/staff', member())).status).toBe(201);
      expectTrialRefusal(await shop.patch(`/staff/${staffId}`, { active: true }), 'staff', {
        seats: 2,
      });
      expectTrialRefusal(
        await shop.patch(`/staff/${staffId}`, { active: true, overLimit: { credits: 4900 } }),
        'staff',
      );
      expect(await ledger(shop.tenantId, 'seat_over')).toEqual([]);
    });

    it("answers staff on a trial the same way -- taking a plan is the owner's -- never the owner-only refusal", async () => {
      const shop = await openShop(port, texts, 'oltrs');
      const writer = await staffHolding(shop, [
        'products:read',
        'products:manage',
        'staff:read',
        'staff:manage',
      ]);
      // Still on its trial (staffWith lays Starter's limits on it); its products and storage full, its seats too.
      await admin.query(
        `UPDATE control.tenants SET plan_snapshot = plan_snapshot || '{"products": 0, "storage_mb": 0}'::jsonb
       WHERE id = $1`,
        [shop.tenantId],
      );
      await app
        .get(PlanLimitOverridesService)
        .set(shop.tenantId, 'staff', 2, 'the owner and the writer fill the seats', OPERATOR_ID);
      expectTrialRefusal(
        await postJson(port, '/products', { name: 'Kurti', basePrice: 500 }, writer),
        'products',
        { products: 0 },
      );
      expectTrialRefusal(
        await startUpload(shop, await photo(), { purpose: 'category_image' }, writer),
        'storage',
        { storage_mb: 0 },
      );
      expectTrialRefusal(
        await postJson(
          port,
          '/staff',
          { phone: texts.freshPhone(), password: STAFF_PASSWORD, roleIds: [await newRole(shop)] },
          writer,
        ),
        'staff',
        { seats: 2 },
      );
    });
  },
);
