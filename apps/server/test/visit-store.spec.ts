import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { VisitHit } from '../src/modules/visits/ports/visit-store';
import { MemoryVisitStore } from '../src/modules/visits/stores/memory-visit-store';
import { RedisVisitStore } from '../src/modules/visits/stores/redis-visit-store';

// VISIT-COUNTER-PLAN §3: the counter's store. Redis's rules: counts wait with no expiry until a flush takes them in one
// step; a visit after the take starts new counts; people are each day's sketch, merged across days; a taken share lives
// 7 days at most. The memory store, which development and the e2e specs run on, keeps the same rules.

const REDIS_URL = process.env['REDIS_TEST_URL'];

function hit(tenantId: string, day: string, extra: Partial<VisitHit> = {}): VisitHit {
  return {
    tenantId,
    day,
    pageKind: 'landing',
    channel: 'facebook',
    productId: null,
    person: `p-${randomUUID()}`,
    at: new Date('2026-12-01T05:20:00Z'),
    preview: false,
    ...extra,
  };
}

describe.skipIf(REDIS_URL === undefined)('the Redis visit store', () => {
  let redis: Redis;
  let store: RedisVisitStore;
  const tenantId = randomUUID();
  const day = '2026-11-30';

  beforeAll(() => {
    redis = new Redis(REDIS_URL ?? '', { maxRetriesPerRequest: 1 });
    store = new RedisVisitStore(redis);
  });

  afterAll(async () => {
    const keys = await redis.keys(`vc:*${tenantId}*`);
    if (keys.length > 0) await redis.del(...keys);
    await redis.srem('vc:waiting', `${day}|${tenantId}`, `2026-11-29|${tenantId}`);
    redis.disconnect();
  });

  it('keeps waiting counts with no expiry, and a day sketch of people for 15 days', async () => {
    const product = randomUUID();
    await store.record(hit(tenantId, day, { productId: product, person: 'same' }));
    await store.record(hit(tenantId, day, { pageKind: 'home', channel: 'direct', person: 'same' }));
    expect(await redis.ttl(`vc:c:${day}:${tenantId}`)).toBe(-1);
    expect(await redis.ttl(`vc:p:${day}:${tenantId}`)).toBe(-1);
    expect(await redis.ttl('vc:waiting')).toBe(-1);
    const sketch = await redis.ttl(`vc:u:${day}:${tenantId}`);
    expect(sketch).toBeGreaterThan(14 * 86_400);
    expect(sketch).toBeLessThanOrEqual(15 * 86_400);
    expect(await store.waiting()).toContainEqual({ tenantId, day });
    expect(await store.people(tenantId, [day])).toBe(1);
    const live = (await store.live([tenantId], [day])).get(tenantId);
    expect(live?.views).toBe(2);
    expect(live?.kinds).toEqual({ landing: 1, home: 1 });
    expect(live?.channels).toEqual({ facebook: 1, direct: 1 });
    expect(live?.products.get(product)).toBe(1);
  });

  it('takes the counts in one step: a visit after it starts new ones, and the share lives 7 days', async () => {
    const taken = await store.take(tenantId, day, 'run1');
    expect(taken?.counts.views).toBe(2);
    expect(await redis.exists(`vc:c:${day}:${tenantId}`)).toBe(0);
    const ttl = await redis.ttl(`vc:c:${day}:${tenantId}:run1`);
    expect(ttl).toBeGreaterThan(6 * 86_400);
    expect(await store.waiting()).not.toContainEqual({ tenantId, day });
    await store.record(hit(tenantId, day));
    expect(await store.waiting()).toContainEqual({ tenantId, day });
    expect((await store.live([tenantId], [day])).get(tenantId)?.views).toBe(1);
    if (taken === null) throw new Error('taken');
    await store.written(taken);
    expect(await redis.exists(`vc:c:${day}:${tenantId}:run1`)).toBe(0);
    // Nothing waiting is nothing taken.
    await store.take(tenantId, day, 'run2');
    expect(await store.take(tenantId, day, 'run3')).toBeNull();
  });

  it('keeps a share the database refused for the next run', async () => {
    await store.record(hit(tenantId, day));
    const taken = await store.take(tenantId, day, 'run4');
    if (taken === null) throw new Error('taken');
    await store.keep(taken);
    const kept = await store.kept();
    expect(kept.map((each) => each.id)).toContain(taken.id);
    expect(kept.find((each) => each.id === taken.id)?.counts.views).toBe(1);
    await store.written(taken);
    expect((await store.kept()).map((each) => each.id)).not.toContain(taken.id);
  });

  it('counts a person once across days, and a shop with only previews has had no visit', async () => {
    const back = randomUUID();
    await store.record(hit(back, '2026-11-29', { person: 'again' }));
    await store.record(hit(back, '2026-11-30', { person: 'again' }));
    expect(await store.people(back, ['2026-11-29', '2026-11-30'])).toBe(1);
    const shared = randomUUID();
    await store.record(hit(shared, '2026-11-30', { preview: true, person: null }));
    const shops = await store.liveShops(['2026-11-30']);
    expect(shops.has(back)).toBe(true);
    expect(shops.has(shared)).toBe(false);
    for (const id of [back, shared]) {
      const keys = await redis.keys(`vc:*${id}*`);
      if (keys.length > 0) await redis.del(...keys);
      await redis.srem('vc:waiting', `2026-11-29|${id}`, `2026-11-30|${id}`);
    }
  });
});

describe('the memory visit store', () => {
  it('keeps the same rules: take empties, people merge across days, previews are no visit', async () => {
    const store = new MemoryVisitStore();
    const tenantId = randomUUID();
    await store.record(hit(tenantId, '2026-11-29', { person: 'one' }));
    await store.record(hit(tenantId, '2026-11-30', { person: 'one' }));
    await store.record(hit(tenantId, '2026-11-30', { preview: true, person: null }));
    expect(await store.people(tenantId, ['2026-11-29', '2026-11-30'])).toBe(1);
    expect(
      (await store.live([tenantId], ['2026-11-29', '2026-11-30'])).get(tenantId),
    ).toMatchObject({
      views: 2,
      previews: 1,
    });
    const taken = await store.take(tenantId, '2026-11-30', 'run');
    expect(taken?.counts).toMatchObject({ views: 1, previews: 1 });
    expect(await store.take(tenantId, '2026-11-30', 'run')).toBeNull();
    const other = randomUUID();
    await store.record(hit(other, '2026-11-30', { preview: true, person: null }));
    expect((await store.liveShops(['2026-11-30'])).has(other)).toBe(false);
  });
});
