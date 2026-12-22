import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app/app.module';
import { SMS_PROVIDER } from '../src/modules/shared/messaging/tokens';
import { listenOn } from './support/bootstrap';
import { prepareTestDatabase } from './support/database';
import { postJson, sendExact, type HttpResult } from './support/http';
import { errorOf, fieldsOf, openShop, type ShopClient } from './support/shop-client';
import { SmsCapture } from './support/sms-capture';

// Phase 4 Slice 4.6b, read agreed 2026-10-30: a product's modifier groups (MNU-01) -- "Spice level", exactly 1;
// "Extras", 0 to 3 -- never on a combo; chosen on an order line by staff and shoppers alike, a group not named taking its
// defaults, each held to its least and most (MNU-03), snapshotted with their price changes already in the unit price
// (MNU-02), never below zero. A price staff set by hand is final; edited choices take today's prices. Runs only when
// DATABASE_TEST_ADMIN_URL is set.
const ADMIN_URL = process.env['DATABASE_TEST_ADMIN_URL'];
const DB_NAME = 'lytronix_modifiers_test';
const describeIfDatabase = ADMIN_URL ? describe : describe.skip;
const SITE = 'https://myshop.com';
const STOREFRONT_SECRET = 'modifiers-e2e-storefront-secret-0123456789abcdef';

let app: INestApplication;
let port: number;
let admin: pg.Client;
const texts = new SmsCapture();

beforeAll(async () => {
  if (!ADMIN_URL) return;
  const urls = await prepareTestDatabase(ADMIN_URL, DB_NAME);
  process.env['DATABASE_URL'] = urls.appDbUrl;
  process.env['OTP_SECRET'] = 'modifiers-e2e-otp-secret-0123456789abcdefghi';
  process.env['PLATFORM_DOMAIN'] = 'localhost';
  process.env['STOREFRONT_SECRET'] = STOREFRONT_SECRET;
  admin = new pg.Client({ connectionString: urls.adminDbUrl });
  await admin.connect();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SMS_PROVIDER)
    .useValue(texts.provider)
    .compile();
  ({ app, port } = await listenOn(moduleRef));
});

afterAll(async () => {
  if (!ADMIN_URL) return;
  delete process.env['STOREFRONT_SECRET'];
  await app.close();
  await admin.end();
});

interface Group {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: { id: string; name: string; priceChange: string; isDefault: boolean }[];
}

interface Burger {
  id: string;
  variantId: string;
  groups: Group[];
}

interface Line {
  id: string;
  unitPrice: string;
  itemTotal: string;
  modifiers: { groupName: string; optionName: string; priceChange: string }[];
}

const GROUPS = [
  {
    name: 'Spice level',
    minSelect: 1,
    maxSelect: 1,
    options: [
      { name: 'Mild', priceChange: 0, isDefault: true },
      { name: 'Hot', priceChange: 0 },
      { name: 'Extra hot', priceChange: 10 },
    ],
  },
  {
    name: 'Extras',
    minSelect: 0,
    maxSelect: 3,
    options: [
      { name: 'Cheese', priceChange: 30 },
      { name: 'Egg', priceChange: 20 },
      { name: 'Bacon', priceChange: 40 },
      { name: 'No onion', priceChange: -10 },
    ],
  },
];

async function burger(shop: ShopClient, price = 250, groups: unknown[] = GROUPS): Promise<Burger> {
  const made = await shop.post('/products', {
    name: 'Burger',
    basePrice: price,
    variants: [{ optionIds: [], openingStock: 50 }],
    modifierGroups: groups,
  });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  const body = made.body as { id: string; variants: { id: string }[]; modifierGroups: Group[] };
  return { id: body.id, variantId: body.variants[0]?.id ?? '', groups: body.modifierGroups };
}

function option(product: Burger, group: string, name: string): string {
  const found = product.groups
    .find((row) => row.name === group)
    ?.options.find((row) => row.name === name);
  if (!found) throw new Error(`no ${group}/${name}`);
  return found.id;
}

function groupId(product: Burger, name: string): string {
  return product.groups.find((row) => row.name === name)?.id ?? '';
}

function order(shop: ShopClient, items: unknown[]): Promise<HttpResult> {
  return postJson(
    port,
    '/orders',
    { customerName: 'Rahima', phone: texts.freshPhone(), fulfilmentType: 'takeaway', items },
    shop.headers({ 'idempotency-key': randomUUID() }),
  );
}

async function placed(shop: ShopClient, items: unknown[]): Promise<{ id: string; items: Line[] }> {
  const made = await order(shop, items);
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  return made.body as { id: string; items: Line[] };
}

describeIfDatabase("a product's modifier groups (MNU-01)", () => {
  it('keeps the groups and options in order, each with its price change and default', async () => {
    const shop = await openShop(port, texts, 'mod');
    const made = await burger(shop);
    expect(made.groups.map((group) => [group.name, group.minSelect, group.maxSelect])).toEqual([
      ['Spice level', 1, 1],
      ['Extras', 0, 3],
    ]);
    expect(
      made.groups[1]?.options.map((row) => [row.name, row.priceChange, row.isDefault]),
    ).toEqual([
      ['Cheese', '30.00', false],
      ['Egg', '20.00', false],
      ['Bacon', '40.00', false],
      ['No onion', '-10.00', false],
    ]);
    const replaced = await shop.patch(`/products/${made.id}`, { modifierGroups: [GROUPS[0]] });
    expect(
      (replaced.body as { modifierGroups: Group[] }).modifierGroups.map((row) => row.name),
    ).toEqual(['Spice level']);
    const copy = await shop.post(`/products/${made.id}/duplicate`, {});
    expect(
      (copy.body as { modifierGroups: Group[] }).modifierGroups.map((row) => row.name),
    ).toEqual(['Spice level']);
    const cleared = await shop.patch(`/products/${made.id}`, { modifierGroups: [] });
    expect((cleared.body as { modifierGroups: Group[] }).modifierGroups).toEqual([]);
  });

  it('refuses a group whose least is over its most, whose most is over its options, or with too many defaults', async () => {
    const shop = await openShop(port, texts, 'mod');
    const bad = (group: Record<string, unknown>) =>
      shop.post('/products', {
        name: 'Burger',
        basePrice: 250,
        variants: [{ optionIds: [] }],
        modifierGroups: [
          {
            name: 'G',
            minSelect: 0,
            maxSelect: 1,
            options: [{ name: 'A', priceChange: 0 }],
            ...group,
          },
        ],
      });
    expect(fieldsOf(await bad({ minSelect: 2, maxSelect: 1 }))).toMatchObject({
      'modifierGroups.0.minSelect': 'too_large',
    });
    expect(fieldsOf(await bad({ maxSelect: 2 }))).toMatchObject({
      'modifierGroups.0.maxSelect': 'too_large',
    });
    expect(
      fieldsOf(
        await bad({
          options: [
            { name: 'A', priceChange: 0, isDefault: true },
            { name: 'B', priceChange: 0, isDefault: true },
          ],
        }),
      ),
    ).toMatchObject({ 'modifierGroups.0.options': 'too_many' });
    const eleven = Array.from({ length: 11 }, (_, n) => ({
      name: `G${String(n)}`,
      minSelect: 0,
      maxSelect: 1,
      options: [{ name: 'A', priceChange: 0 }],
    }));
    expect(
      (
        await shop.post('/products', {
          name: 'Burger',
          basePrice: 250,
          variants: [{ optionIds: [] }],
          modifierGroups: eleven,
        })
      ).status,
    ).toBe(400);
  });

  it('never puts modifiers on a combo', async () => {
    const shop = await openShop(port, texts, 'mod');
    const part = await burger(shop, 250, []);
    const combo = {
      name: 'Meal deal',
      basePrice: 300,
      kind: 'combo',
      parts: [{ quantity: 1, variantIds: [part.variantId] }],
    };
    const refused = await shop.post('/products', { ...combo, modifierGroups: [GROUPS[0]] });
    expect(refused.status).toBe(400);
    expect(fieldsOf(refused)).toMatchObject({ modifierGroups: 'not_allowed' });
    const made = await shop.post('/products', combo);
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const later = await shop.patch(`/products/${(made.body as { id: string }).id}`, {
      modifierGroups: [GROUPS[0]],
    });
    expect(fieldsOf(later)).toEqual({ modifierGroups: 'not_allowed' });
  });
});

describeIfDatabase('choosing modifiers on an order (MNU-02, MNU-03)', () => {
  it('prices the choices into the unit price and keeps them on the line', async () => {
    const shop = await openShop(port, texts, 'mod');
    const made = await burger(shop);
    const order = await placed(shop, [
      {
        variantId: made.variantId,
        quantity: 2,
        modifiers: [
          {
            groupId: groupId(made, 'Spice level'),
            optionIds: [option(made, 'Spice level', 'Extra hot')],
          },
          {
            groupId: groupId(made, 'Extras'),
            optionIds: [option(made, 'Extras', 'Cheese'), option(made, 'Extras', 'No onion')],
          },
        ],
      },
    ]);
    const [line] = order.items;
    expect(line).toMatchObject({ unitPrice: '280.00', itemTotal: '560.00' });
    expect(line?.modifiers.map((row) => [row.groupName, row.optionName, row.priceChange])).toEqual([
      ['Spice level', 'Extra hot', '10.00'],
      ['Extras', 'Cheese', '30.00'],
      ['Extras', 'No onion', '-10.00'],
    ]);
  });

  it("takes a group's defaults when the line names nothing of it, and refuses a required group left empty", async () => {
    const shop = await openShop(port, texts, 'mod');
    const made = await burger(shop);
    const plain = await placed(shop, [{ variantId: made.variantId, quantity: 1 }]);
    expect(plain.items[0]?.modifiers.map((row) => row.optionName)).toEqual(['Mild']);
    expect(plain.items[0]?.unitPrice).toBe('250.00');
    const sized = await burger(shop, 250, [
      { name: 'Size', minSelect: 1, maxSelect: 1, options: [{ name: 'Small', priceChange: 0 }] },
    ]);
    const refused = await order(shop, [{ variantId: sized.variantId, quantity: 1 }]);
    expect(refused.status).toBe(400);
    expect(fieldsOf(refused)).toEqual({ 'items.0.modifiers': 'out_of_range' });
    expect(errorOf(refused).message).toContain('Size');
  });

  it('refuses too many choices, a group or option not of the product, and a price below zero', async () => {
    const shop = await openShop(port, texts, 'mod');
    const made = await burger(shop);
    const extras = groupId(made, 'Extras');
    const every =
      made.groups.find((row) => row.name === 'Extras')?.options.map((row) => row.id) ?? [];
    const tooMany = await order(shop, [
      {
        variantId: made.variantId,
        quantity: 1,
        modifiers: [{ groupId: extras, optionIds: every }],
      },
    ]);
    expect(fieldsOf(tooMany)).toEqual({ 'items.0.modifiers': 'out_of_range' });
    const strange = await order(shop, [
      {
        variantId: made.variantId,
        quantity: 1,
        modifiers: [{ groupId: randomUUID(), optionIds: [] }],
      },
    ]);
    expect(fieldsOf(strange)).toEqual({ 'items.0.modifiers.0.groupId': 'not_found' });
    const wrongOption = await order(shop, [
      {
        variantId: made.variantId,
        quantity: 1,
        modifiers: [{ groupId: extras, optionIds: [option(made, 'Spice level', 'Hot')] }],
      },
    ]);
    expect(fieldsOf(wrongOption)).toEqual({ 'items.0.modifiers.0.optionIds.0': 'not_found' });
    const twice = await order(shop, [
      {
        variantId: made.variantId,
        quantity: 1,
        modifiers: [
          { groupId: extras, optionIds: [option(made, 'Extras', 'Cheese')] },
          { groupId: extras, optionIds: [] },
        ],
      },
    ]);
    expect(fieldsOf(twice)).toEqual({ 'items.0.modifiers.1.groupId': 'not_allowed' });
    const cheap = await burger(shop, 5);
    const below = await order(shop, [
      {
        variantId: cheap.variantId,
        quantity: 1,
        modifiers: [
          { groupId: groupId(cheap, 'Extras'), optionIds: [option(cheap, 'Extras', 'No onion')] },
        ],
      },
    ]);
    expect(fieldsOf(below)).toEqual({ 'items.0.modifiers': 'out_of_range' });
  });

  it('keeps a price staff set by hand, choices and all, and records only that in the history', async () => {
    const shop = await openShop(port, texts, 'mod');
    const made = await burger(shop);
    const cheese = {
      groupId: groupId(made, 'Extras'),
      optionIds: [option(made, 'Extras', 'Cheese')],
    };
    const handSet = await placed(shop, [
      { variantId: made.variantId, quantity: 1, unitPrice: 260, modifiers: [cheese] },
    ]);
    expect(handSet.items[0]).toMatchObject({ unitPrice: '260.00' });
    expect(handSet.items[0]?.modifiers.map((row) => row.optionName)).toEqual(['Mild', 'Cheese']);
    const worked = await placed(shop, [
      { variantId: made.variantId, quantity: 1, modifiers: [cheese] },
    ]);
    const history = async (id: string) =>
      (
        (await shop.get(`/orders/${id}`)).body as {
          history: { field: string; from: string | null; to: string | null }[];
        }
      ).history.filter((row) => row.field === 'unit_price');
    expect(await history(handSet.id)).toEqual([
      expect.objectContaining({ from: '280.00', to: '260.00' }) as unknown,
    ]);
    expect(await history(worked.id)).toEqual([]);
  });

  it("keeps a line's choices and price on an edit, and prices choices sent again at today's prices", async () => {
    const shop = await openShop(port, texts, 'mod');
    const made = await burger(shop);
    const cheese = {
      groupId: groupId(made, 'Extras'),
      optionIds: [option(made, 'Extras', 'Cheese')],
    };
    const ordered = await placed(shop, [
      { variantId: made.variantId, quantity: 1, modifiers: [cheese] },
    ]);
    expect(ordered.items[0]?.unitPrice).toBe('280.00');
    const dearer = GROUPS.map((group) =>
      group.name === 'Extras'
        ? {
            ...group,
            options: group.options.map((row) =>
              row.name === 'Cheese' ? { ...row, priceChange: 50 } : row,
            ),
          }
        : group,
    );
    const now = (
      (await shop.patch(`/products/${made.id}`, { modifierGroups: dearer })).body as {
        modifierGroups: Group[];
      }
    ).modifierGroups;
    const line = ordered.items[0]?.id;
    const kept = await shop.patch(`/orders/${ordered.id}`, {
      items: [{ lineId: line, variantId: made.variantId, quantity: 2 }],
    });
    expect((kept.body as { items: Line[] }).items[0]).toMatchObject({
      unitPrice: '280.00',
      itemTotal: '560.00',
    });
    const newCheese = now
      .find((row) => row.name === 'Extras')
      ?.options.find((row) => row.name === 'Cheese')?.id;
    const extrasId = now.find((row) => row.name === 'Extras')?.id;
    const chosen = await shop.patch(`/orders/${ordered.id}`, {
      items: [
        {
          lineId: line,
          variantId: made.variantId,
          quantity: 1,
          modifiers: [{ groupId: extrasId, optionIds: [newCheese] }],
        },
      ],
    });
    expect(chosen.status, JSON.stringify(chosen.body)).toBe(200);
    expect((chosen.body as { items: Line[] }).items[0]).toMatchObject({ unitPrice: '300.00' });
    // Moved by its choices, not by hand: nothing for the history (ORD-06).
    const history = (
      (await shop.get(`/orders/${ordered.id}`)).body as { history: { field: string }[] }
    ).history.filter((row) => row.field === 'unit_price');
    expect(history).toEqual([]);
  });
});

describeIfDatabase('modifiers for shoppers (MNU-02, agreed 2026-10-30)', () => {
  it('prices the add-ons into the estimate as the order does, and says when they no longer fit (Slice 4.8e)', async () => {
    const shop = await openShop(port, texts, 'mod');
    const made = await burger(shop);
    const key = (
      (await shop.post('/api-keys', { name: 'Website', websites: [SITE] })).body as { key: string }
    ).key;
    const headers = {
      host: 'api.localhost',
      authorization: `Bearer ${key}`,
      origin: SITE,
      'content-type': 'application/json',
    };
    const estimate = (variantId: string, modifiers?: unknown[]) =>
      sendExact(
        port,
        'POST',
        '/v1/delivery-estimate',
        { items: [{ variantId, quantity: 2, ...(modifiers ? { modifiers } : {}) }] },
        headers,
      );
    expect((await estimate(made.variantId)).body).toMatchObject({
      lines: [{ price: '250.00', itemTotal: '500.00', choicesFit: true }],
      subtotal: '500.00',
    });
    const egg = [{ groupId: groupId(made, 'Extras'), optionIds: [option(made, 'Extras', 'Egg')] }];
    expect((await estimate(made.variantId, egg)).body).toMatchObject({
      // The list price stays the variant's, so a cart can tell a shop's change of price.
      lines: [{ price: '250.00', itemTotal: '540.00', choicesFit: true }],
      subtotal: '540.00',
    });

    // The same line, placed, comes to what the estimate said.
    const locations = (await shop.get('/locations')).body as {
      zillas: { nameEn: string; thanas: { id: number; nameEn: string }[] }[];
    };
    const mirpur = locations.zillas
      .find((row) => row.nameEn === 'Dhaka')
      ?.thanas.find((row) => row.nameEn === 'Mirpur');
    const ordered = await sendExact(
      port,
      'POST',
      '/v1/orders',
      {
        customerName: 'Rahima',
        phone: texts.freshPhone(),
        locationId: mirpur?.id,
        deliveryAddress: 'House 12',
        items: [{ variantId: made.variantId, quantity: 2, modifiers: egg }],
      },
      { ...headers, 'idempotency-key': randomUUID() },
    );
    expect(ordered.status, JSON.stringify(ordered.body)).toBe(201);
    expect((ordered.body as { subtotal: string }).subtotal).toBe('540.00');

    // What an order would refuse, the estimate only marks: a cart must still open.
    const emptied = [{ groupId: groupId(made, 'Spice level'), optionIds: [] }];
    expect((await estimate(made.variantId, emptied)).body).toMatchObject({
      lines: [{ onSale: true, available: true, choicesFit: false }],
    });
    const notOurs = [{ groupId: made.id, optionIds: [] }];
    expect((await estimate(made.variantId, notOurs)).body).toMatchObject({
      lines: [{ onSale: true, available: true, choicesFit: false }],
    });
    const cheap = await burger(shop, 5);
    const below = [
      { groupId: groupId(cheap, 'Extras'), optionIds: [option(cheap, 'Extras', 'No onion')] },
    ];
    expect((await estimate(cheap.variantId, below)).body).toMatchObject({
      lines: [{ itemTotal: '10.00', choicesFit: false }],
    });
  });

  // The owner, 2026-12-21: "customer needs to choose each one explicitly so that he knows what he orders".
  it("never charges a storefront shopper for a default they did not tick, while the shop's own key keeps its defaults", async () => {
    const shop = await openShop(port, texts, 'mod');
    const wrapped = await burger(shop, 250, [
      {
        name: 'Extras',
        minSelect: 0,
        maxSelect: 2,
        options: [
          { name: 'Gift wrap', priceChange: 50, isDefault: true },
          { name: 'Card', priceChange: 20 },
        ],
      },
    ]);
    const thana = (
      (await shop.get('/locations')).body as {
        zillas: { nameEn: string; thanas: { id: number; nameEn: string }[] }[];
      }
    ).zillas
      .find((row) => row.nameEn === 'Dhaka')
      ?.thanas.find((row) => row.nameEn === 'Mirpur')?.id;
    const own = (
      (await shop.post('/api-keys', { name: 'Website', websites: [SITE] })).body as { key: string }
    ).key;
    const context = await sendExact(
      port,
      'GET',
      `/api/v1/internal/storefront/context?host=${encodeURIComponent(`${shop.slug}.localhost`)}`,
      undefined,
      { host: 'localhost', 'x-lytro-storefront': STOREFRONT_SECRET },
    );
    const lytro = (context.body as { shop: { key: string; origin: string } }).shop;
    const callers = {
      own: { authorization: `Bearer ${own}`, origin: SITE },
      storefront: { authorization: `Bearer ${lytro.key}`, origin: lytro.origin },
    };
    const send = (who: keyof typeof callers, path: string, body: unknown) =>
      sendExact(port, 'POST', path, body, {
        host: 'api.localhost',
        'content-type': 'application/json',
        ...callers[who],
        ...(path === '/v1/orders' ? { 'idempotency-key': randomUUID() } : {}),
      });
    const both = async (who: keyof typeof callers, item: Record<string, unknown>) => {
      const items = [{ quantity: 1, ...item }];
      const estimate = (await send(who, '/v1/delivery-estimate', { items })).body as {
        subtotal: string;
        lines: { choicesFit: boolean }[];
      };
      const order = await send(who, '/v1/orders', {
        customerName: 'Rahima',
        phone: texts.freshPhone(),
        locationId: thana,
        deliveryAddress: 'House 12',
        items,
      });
      return { estimate, order };
    };
    const comesTo = async (who: keyof typeof callers, item: Record<string, unknown>) => {
      const { estimate, order } = await both(who, item);
      expect(order.status, JSON.stringify(order.body)).toBe(201);
      const made = order.body as { subtotal: string; items: Line[] };
      expect(made.subtotal, 'the order comes to what its estimate said').toBe(estimate.subtotal);
      return [made.subtotal, made.items[0]?.modifiers.map((row) => row.optionName)];
    };
    const extras = groupId(wrapped, 'Extras');
    const gift = option(wrapped, 'Extras', 'Gift wrap');

    // A key the shop made: a group left out takes its defaults, as before; named empty, it stays empty.
    expect(await comesTo('own', { variantId: wrapped.variantId })).toEqual([
      '300.00',
      ['Gift wrap'],
    ]);
    expect(
      await comesTo('own', {
        variantId: wrapped.variantId,
        modifiers: [{ groupId: extras, optionIds: [] }],
      }),
    ).toEqual(['250.00', []]);

    // The storefront: named empty as its page does, or not named at all (a group added after the page opened or the cart
    // was filled), nothing is added; ticked, it is.
    expect(await comesTo('storefront', { variantId: wrapped.variantId })).toEqual(['250.00', []]);
    expect(
      await comesTo('storefront', {
        variantId: wrapped.variantId,
        modifiers: [{ groupId: extras, optionIds: [] }],
      }),
    ).toEqual(['250.00', []]);
    expect(
      await comesTo('storefront', {
        variantId: wrapped.variantId,
        modifiers: [{ groupId: extras, optionIds: [gift] }],
      }),
    ).toEqual(['300.00', ['Gift wrap']]);

    // A group that must be picked is never picked for them: the cart is told, and the order is refused by its field.
    const spiced = await burger(shop);
    const unasked = await both('storefront', { variantId: spiced.variantId });
    expect(unasked.estimate.lines[0]?.choicesFit).toBe(false);
    expect(unasked.order.status).toBe(400);
    expect(fieldsOf(unasked.order)).toEqual({ 'items.0.modifiers': 'out_of_range' });
  });

  it('shows the groups on the public product, takes the choices on an order, and shows them back', async () => {
    const shop = await openShop(port, texts, 'mod');
    const made = await burger(shop);
    const key = (
      (await shop.post('/api-keys', { name: 'Website', websites: [SITE] })).body as { key: string }
    ).key;
    const headers = { host: 'api.localhost', authorization: `Bearer ${key}`, origin: SITE };
    const slug = ((await shop.get(`/products/${made.id}`)).body as { slug: string }).slug;
    const detail = await sendExact(
      port,
      'GET',
      `/v1/catalogue/products/${encodeURIComponent(slug)}`,
      undefined,
      headers,
    );
    expect(
      (detail.body as { modifierGroups: Group[] }).modifierGroups.map((row) => row.name),
    ).toEqual(['Spice level', 'Extras']);
    const locations = (await shop.get('/locations')).body as {
      zillas: { nameEn: string; thanas: { id: number; nameEn: string }[] }[];
    };
    const mirpur = locations.zillas
      .find((row) => row.nameEn === 'Dhaka')
      ?.thanas.find((row) => row.nameEn === 'Mirpur');
    const placedOnline = await sendExact(
      port,
      'POST',
      '/v1/orders',
      {
        customerName: 'Rahima',
        phone: texts.freshPhone(),
        locationId: mirpur?.id,
        deliveryAddress: 'House 12',
        items: [
          {
            variantId: made.variantId,
            quantity: 1,
            modifiers: [
              { groupId: groupId(made, 'Extras'), optionIds: [option(made, 'Extras', 'Egg')] },
            ],
          },
        ],
      },
      { ...headers, 'content-type': 'application/json', 'idempotency-key': randomUUID() },
    );
    expect(placedOnline.status, JSON.stringify(placedOnline.body)).toBe(201);
    const body = placedOnline.body as { trackingId: string; items: Line[] };
    expect(body.items[0]).toMatchObject({ unitPrice: '270.00' });
    expect(body.items[0]?.modifiers.map((row) => row.optionName)).toEqual(['Mild', 'Egg']);
    const tracked = await sendExact(
      port,
      'GET',
      `/v1/track/${body.trackingId}`,
      undefined,
      headers,
    );
    expect((tracked.body as { items: Line[] }).items[0]?.modifiers).toEqual(
      body.items[0]?.modifiers,
    );
  });
});

// The product form v2, PF-08 (the owner approved 2026-12-15, migration 0171): an add-on may show a picture, one of the
// shop's ready images; the product, its copy and the public product read it with its links, and deleting the image
// leaves the add-on without one.
const API_HOST = 'api.localhost';

interface Pictured {
  id: string;
  slug: string;
  modifierGroups: {
    name: string;
    options: { name: string; image: { id: string; urls: { thumbnail: string } } | null }[];
  }[];
}

/** An image of the shop's at the stage named, moved as an upload moves it (media_ready_check: when and its hash). */
async function image(
  tenantId: string,
  stage: 'uploading' | 'ready' = 'ready',
  kind: 'image' | 'video' = 'image',
): Promise<string> {
  const made = await admin.query<{ id: string }>(
    `INSERT INTO tenant.media (tenant_id, kind, purpose, content_type, declared_bytes)
     VALUES ($1, $2, $3, $4, 2048) RETURNING id`,
    [
      tenantId,
      kind,
      kind === 'image' ? 'product_image' : 'product_video',
      kind === 'image' ? 'image/jpeg' : 'video/mp4',
    ],
  );
  const id = made.rows[0]?.id ?? '';
  if (stage === 'ready') {
    await admin.query("UPDATE tenant.media SET status = 'processing' WHERE id = $1", [id]);
    await admin.query(
      `UPDATE tenant.media SET status = 'ready', ready_at = now(),
         hash = encode(sha256(convert_to(id::text, 'UTF8')), 'hex')
       WHERE id = $1`,
      [id],
    );
  }
  return id;
}

const addOns = (niqab: string | null) => [
  {
    name: 'অ্যাড-অন',
    minSelect: 0,
    maxSelect: 2,
    options: [
      { name: 'নিকাব', priceChange: 150, ...(niqab === null ? {} : { imageId: niqab }) },
      { name: 'পিন সেট', priceChange: 60, imageId: null },
    ],
  },
];

const pictures = (product: Pictured) =>
  product.modifierGroups.flatMap((group) =>
    group.options.map((option) => [option.name, option.image?.id ?? null]),
  );

async function hijab(shop: ShopClient, niqab: string | null): Promise<HttpResult> {
  return shop.post('/products', {
    name: 'হিজাব সেট',
    basePrice: 850,
    stockTracking: 'not_tracked',
    modifierGroups: addOns(niqab),
  });
}

describeIfDatabase("an add-on's picture (PF-08)", () => {
  it('keeps it with its links, on the product, its copy and an edit; the image deleted, the add-on stays', async () => {
    const shop = await openShop(port, texts, 'mod-pic');
    const niqab = await image(shop.tenantId);
    const made = await hijab(shop, niqab);
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const product = made.body as Pictured;
    expect(pictures(product)).toEqual([
      ['নিকাব', niqab],
      ['পিন সেট', null],
    ]);
    expect(product.modifierGroups[0]?.options[0]?.image?.urls.thumbnail).toContain(niqab);

    const read = await shop.get(`/products/${product.id}`);
    expect(pictures(read.body as Pictured)).toEqual(pictures(product));
    // The library says which add-ons show it (MED-09).
    const media = await shop.get(`/media/${niqab}`);
    expect((media.body as { uses: { addOns: number } }).uses.addOns).toBe(1);

    const copy = await shop.post(`/products/${product.id}/duplicate`, {});
    expect(copy.status, JSON.stringify(copy.body)).toBe(201);
    expect(pictures(copy.body as Pictured)).toEqual(pictures(product));

    const taken = await shop.patch(`/products/${product.id}`, { modifierGroups: addOns(null) });
    expect(taken.status, JSON.stringify(taken.body)).toBe(200);
    expect(pictures(taken.body as Pictured)).toEqual([
      ['নিকাব', null],
      ['পিন সেট', null],
    ]);

    // The copy still shows it until the image goes; then its add-on stays, with no picture.
    await admin.query('DELETE FROM tenant.media WHERE id = $1', [niqab]);
    const after = await shop.get(`/products/${(copy.body as Pictured).id}`);
    expect(pictures(after.body as Pictured)).toEqual([
      ['নিকাব', null],
      ['পিন সেট', null],
    ]);
  });

  it("refuses another shop's image, a video and one not ready, by its field, changing nothing", async () => {
    const shop = await openShop(port, texts, 'mod-pic-own');
    const other = await openShop(port, texts, 'mod-pic-other');
    for (const refused of [
      await image(other.tenantId),
      await image(shop.tenantId, 'ready', 'video'),
      await image(shop.tenantId, 'uploading'),
      randomUUID(),
    ]) {
      const made = await hijab(shop, refused);
      expect(made.status, JSON.stringify(made.body)).toBe(400);
      expect(fieldsOf(made)).toEqual({ modifierGroups: 'not_found' });
    }
    const saved = await hijab(shop, null);
    const id = (saved.body as Pictured).id;
    const edit = await shop.patch(`/products/${id}`, {
      name: 'হিজাব সেট – জর্জেট',
      modifierGroups: addOns(await image(other.tenantId)),
    });
    expect(edit.status, JSON.stringify(edit.body)).toBe(400);
    expect(fieldsOf(edit)).toEqual({ modifierGroups: 'not_found' });
    const kept = (await shop.get(`/products/${id}`)).body as Pictured & { name: string };
    expect(kept.name).toBe('হিজাব সেট');
    expect(pictures(kept)).toEqual([
      ['নিকাব', null],
      ['পিন সেট', null],
    ]);
  });

  it('gives the public product each add-on with its picture, or none', async () => {
    const shop = await openShop(port, texts, 'mod-pic-public');
    const key = await shop.post('/api-keys', { name: 'Website', websites: [SITE] });
    expect(key.status, JSON.stringify(key.body)).toBe(201);
    const niqab = await image(shop.tenantId);
    const made = (await hijab(shop, niqab)).body as Pictured;
    // By its ID, as its links name it (a Bangla name's slug would need escaping).
    const path = `/v1/catalogue/products/${made.id}`;
    const shown = await sendExact(port, 'GET', path, undefined, {
      host: API_HOST,
      authorization: `Bearer ${(key.body as { key: string }).key}`,
      origin: SITE,
    });
    expect(shown.status, JSON.stringify(shown.body)).toBe(200);
    const options = (shown.body as Pictured).modifierGroups[0]?.options ?? [];
    expect(options.map((option) => [option.name, option.image?.id ?? null])).toEqual([
      ['নিকাব', niqab],
      ['পিন সেট', null],
    ]);
    expect(Object.keys(options[0]?.image?.urls ?? {}).sort()).toEqual(['main', 'thumbnail']);
  });
});
