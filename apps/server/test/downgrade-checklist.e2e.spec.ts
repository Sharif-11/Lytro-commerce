import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TenantState } from '@lytronix/validators';
import pg from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app/app.module';
import { DAY_MS } from '../src/common/time';
import { DowngradeService } from '../src/modules/billing/services/downgrade.service';
import { TenantService } from '../src/modules/tenancy/services/tenant.service';
import { MediaProcessor } from '../src/modules/media/services/media-processor';
import { MEDIA_STORAGE } from '../src/modules/media/tokens';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { sendExact } from './support/http';
import { MemoryStorage } from './support/memory-storage';
import { errorOf, openShop, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// Phase 3 Slice 10's done-when: a shop with 340 products downgraded to a plan of 100 keeps all 340 listed, public and
// for sale. The preview counts products and storage with the seats (DWN-03, DWN-07, LIM-03). OVER-QUOTA-ORDERS-DESIGN
// OQ-D1 (the owner, 2026-12-21) replaced the rest: past the smaller plan a 341st product and a new photo cost credits
// instead of being refused, and every renewal's fee pays for what stays past it -- so products and storage leave
// DWN-12's 30-day checklist and DWN-14's final warning. Runs only when DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_downgrade_checklist_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const SITE = 'https://myshop.com';
const PRODUCTS = 340;

interface Checklist {
  downgradedAt: string;
  endsAt: string;
  items: { key: string; used: number; limit: number; fixed: boolean }[];
  finalWarningAt: string | null;
}

let app: INestApplication;
let port: number;
let admin: pg.Client;
const texts = new SmsCapture();
const storage = new MemoryStorage();
let largePlanId = '';
let smallPlanId = '';

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'downgrade-checklist-e2e-otp-secret-0123456789ab';
  process.env['PLATFORM_DOMAIN'] = 'localhost';
  admin = new pg.Client({ connectionString: urls.adminDbUrl });
  await admin.connect();
  const plan = async (name: string, rank: number, limits: object): Promise<string> =>
    (
      await admin.query<{ id: string }>(
        `INSERT INTO control.plans (name, rank, for_sale, limits) VALUES ($1, $2, true, $3) RETURNING id`,
        [name, rank, JSON.stringify(limits)],
      )
    ).rows[0]?.id ?? '';
  largePlanId = await plan('Large', 900, { products: 1000, staff: 5, storage_mb: 1000 });
  // No storage at all, so the one photo the shop holds is over it.
  smallPlanId = await plan('Small', 899, { products: 100, staff: 5, storage_mb: 0 });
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

/** Puts the shop on the large plan for a running period, as a purchase would (snapshot and all). */
async function onLargePlan(shop: ShopClient): Promise<void> {
  await admin.query(
    `UPDATE control.tenants SET state = 'active', plan_id = $1,
       plan_snapshot = (SELECT limits FROM control.plans WHERE id = $1),
       period_start = now() - interval '10 days', period_end = now() + interval '20 days'
     WHERE id = $2`,
    [largePlanId, shop.tenantId],
  );
}

async function downgradeNow(shop: ShopClient, now: Date): Promise<void> {
  const service = app.get(DowngradeService);
  await service.schedule(shop.tenantId, smallPlanId);
  const change = await service.getScheduled(shop.tenantId);
  if (!change) throw new Error('no downgrade scheduled');
  await service.apply(change, now);
}

async function checklistOf(shop: ShopClient): Promise<Checklist | null> {
  const answer = await shop.get('/billing/downgrade/checklist');
  expect(answer.status, JSON.stringify(answer.body)).toBe(200);
  return (answer.body as { checklist: Checklist | null }).checklist;
}

async function uploadPhoto(shop: ShopClient): Promise<{ status: number; id: string | null }> {
  const photo = await sharp(randomBytes(400 * 300 * 3), {
    raw: { width: 400, height: 300, channels: 3 },
  })
    .jpeg()
    .toBuffer();
  const started = await shop.post('/media/uploads', {
    kind: 'image',
    contentType: 'image/jpeg',
    bytes: photo.length,
    purpose: 'product_image',
  });
  if (started.status !== 201) return { status: started.status, id: null };
  const { media, upload } = started.body as { media: { id: string }; upload: { url: string } };
  expect(storage.send(upload.url, photo, 'image/jpeg')).toBe(200);
  expect((await shop.post(`/media/${media.id}/finish`, {})).status).toBe(201);
  await app.get(MediaProcessor).process(shop.tenantId, media.id);
  return { status: 201, id: media.id };
}

/** Every product a shopper can see, page by page through the public catalogue (PRD-09). */
async function publicCount(key: string): Promise<number> {
  let count = 0;
  let cursor: string | null = null;
  do {
    const path: string = `/v1/catalogue/products?limit=60${cursor ? `&cursor=${cursor}` : ''}`;
    const page = await sendExact(port, 'GET', path, undefined, {
      host: 'api.localhost',
      authorization: `Bearer ${key}`,
      origin: SITE,
    });
    expect(page.status, JSON.stringify(page.body)).toBe(200);
    const body = page.body as { products: unknown[]; nextCursor: string | null };
    count += body.products.length;
    cursor = body.nextCursor;
  } while (cursor !== null);
  return count;
}

function override(shop: ShopClient, key: string, value: number): Promise<unknown> {
  return admin.query(
    `INSERT INTO control.plan_limit_overrides (tenant_id, limit_key, value, reason, set_by)
     VALUES ($1, $2, $3, 'downgrade checklist test', gen_random_uuid())
     ON CONFLICT (tenant_id, limit_key) DO UPDATE SET value = EXCLUDED.value`,
    [shop.tenantId, key, JSON.stringify(value)],
  );
}

describeIfDatabase(
  'a downgrade that leaves a shop past its limits (DWN-03, DWN-07, OQ-D1, OQ-P1, OQ-P8)',
  () => {
    it('keeps 340 products listed, public and for sale on a plan of 100; the 341st and a new photo are paid for, never refused', async () => {
      const shop = await openShop(port, texts, 'downgrade');
      await onLargePlan(shop);
      const photo = await uploadPhoto(shop);
      expect(photo.status).toBe(201);
      for (let index = 1; index <= PRODUCTS; index += 1) {
        const made = await shop.post('/products', {
          name: `Product ${String(index)}`,
          basePrice: 100 + index,
          variants: [{ optionIds: [] }],
        });
        expect(made.status, JSON.stringify(made.body)).toBe(201);
      }

      // DWN-03: the preview counts what the smaller plan would leave over, beside the seats it already counted.
      const preview = await shop.post('/billing/downgrade/preview', { planId: smallPlanId });
      expect(preview.status, JSON.stringify(preview.body)).toBe(201);
      expect(preview.body).toEqual([
        { key: 'products', used: PRODUCTS, limit: 100 },
        { key: 'storage_mb', used: 1, limit: 0 },
      ]);

      const now = new Date();
      await downgradeNow(shop, now);

      // DWN-07, LIM-03: every product stays, in the dashboard and on the public catalogue.
      const listed = await shop.get('/products');
      expect((listed.body as { total: number }).total).toBe(PRODUCTS);
      const { key } = (await shop.post('/api-keys', { name: 'Website', websites: [SITE] }))
        .body as {
        key: string;
      };
      expect(await publicCount(key)).toBe(PRODUCTS);
      // OQ-P1: a new one asks for its credits (it used to be refused until the shop was within its limit).
      const asked = await shop.post('/products', { name: 'One more', basePrice: 100 });
      expect(asked.status).toBe(402);
      expect(errorOf(asked)).toMatchObject({
        code: 'plan_limit_reached',
        details: { products: 100, product: 250 },
      });

      // DWN-09: the photo is still there; OQ-P8: a new product photo is kept, its product's save paying for it.
      const library = (await shop.get('/media')).body as {
        media: { id: string; status: string }[];
      };
      expect(library.media).toContainEqual(
        expect.objectContaining({ id: photo.id, status: 'ready' }),
      );
      expect((await uploadPhoto(shop)).status).toBe(201);

      // OQ-D1: no 30-day checklist for products or storage -- each renewal's fee pays for them.
      expect(await checklistOf(shop)).toBeNull();
    }, 300_000);

    it('past the 30 days: nothing deleted or hidden, and no final warning for products or storage (OQ-D1, OQ-D6)', async () => {
      const shop = await openShop(port, texts, 'downgrade-after');
      await onLargePlan(shop);
      const email = `${shop.slug}@example.com`;
      await admin.query(
        `UPDATE tenant.users SET email = $2, language = 'en' WHERE tenant_id = $1 AND is_owner`,
        [shop.tenantId, email],
      );
      const photo = await uploadPhoto(shop);
      expect(photo.status).toBe(201);
      for (let index = 1; index <= 3; index += 1) {
        expect(
          (await shop.post('/products', { name: `P${String(index)}`, basePrice: 100 })).status,
        ).toBe(201);
      }
      await override(shop, 'products', 2);
      await downgradeNow(shop, new Date());
      const { key } = (await shop.post('/api-keys', { name: 'Website', websites: [SITE] }))
        .body as { key: string };
      const read = async () => ({
        products: ((await shop.get('/products')).body as { products: { id: string }[] }).products
          .map((row) => row.id)
          .sort(),
        media: (
          (await shop.get('/media')).body as { media: { id: string; status: string }[] }
        ).media.map((row) => [row.id, row.status]),
      });
      const before = await read();
      expect(before.products).toHaveLength(3);
      expect(before.media).toEqual([[photo.id, 'ready']]);

      // The 30 days go by.
      await admin.query(
        "UPDATE control.tenants SET downgraded_at = now() - interval '31 days' WHERE id = $1",
        [shop.tenantId],
      );
      await app.get(DowngradeService).sendFinalWarnings(new Date());
      expect(await checklistOf(shop)).toBeNull();
      const mails = await admin.query<{ body: string }>(
        `SELECT body FROM control.mail_outbox WHERE to_email = $1 AND kind = 'lifecycle_notice'`,
        [email],
      );
      expect(mails.rows).toEqual([]);
      // Nothing deleted or hidden, in the dashboard or on the public catalogue.
      expect(await read()).toEqual(before);
      expect(await publicCount(key)).toBe(3);
    });

    it('leaves no checklist whether the smaller plan fits or not, nor after a new plan', async () => {
      const fits = await openShop(port, texts, 'downgrade-fits');
      await onLargePlan(fits);
      await downgradeNow(fits, new Date());
      expect(await checklistOf(fits)).toBeNull();

      const over = await openShop(port, texts, 'downgrade-then-buy');
      await onLargePlan(over);
      expect((await uploadPhoto(over)).status).toBe(201);
      await downgradeNow(over, new Date());
      // OQ-D1: storage past the smaller plan is paid at each renewal, not fixed against a checklist.
      expect(await checklistOf(over)).toBeNull();
      const tenants = app.get(TenantService);
      await tenants.runStandalone((tx) =>
        tenants.applyPlanAssignment(tx, over.tenantId, {
          planId: largePlanId,
          planSnapshot: { products: 1000, staff: 5, storage_mb: 1000 },
          planVersionSnapshot: 1,
          featureSnapshot: {},
          periodStart: new Date(),
          periodEnd: new Date(Date.now() + 30 * DAY_MS),
          state: TenantState.Active,
        }),
      );
      expect(await checklistOf(over)).toBeNull();
    });
  },
);
