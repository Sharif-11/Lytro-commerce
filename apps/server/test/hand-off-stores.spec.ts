import type { Redis } from 'ioredis';
import { describe, expect, it } from 'vitest';
import type { HandOffGrant } from '../src/modules/identity/ports/hand-off-store';
import {
  MemoryHandOffStore,
  RedisHandOffStore,
} from '../src/modules/identity/stores/hand-off-stores';

// ONBOARDING-FLOW-DESIGN §7.7: a hand-off grant is good once, until its time ends, in memory and in Redis alike.

const GRANT: HandOffGrant = {
  sessionId: 's-1',
  subscriberId: 'p-1',
  tenantId: 't-1',
  slug: 'megh',
  userId: null,
  to: 'install',
};

/** Redis as the store uses it: SET with PX, and GETDEL. */
class FakeRedis {
  readonly kept = new Map<string, { value: string; ttl: number }>();
  set(key: string, value: string, unit: string, ttl: number): Promise<'OK'> {
    expect(unit).toBe('PX');
    this.kept.set(key, { value, ttl });
    return Promise.resolve('OK');
  }
  getdel(key: string): Promise<string | null> {
    const found = this.kept.get(key);
    this.kept.delete(key);
    return Promise.resolve(found?.value ?? null);
  }
}

describe('hand-off grants in memory', () => {
  it('gives a grant once', async () => {
    const store = new MemoryHandOffStore(() => 1_000);
    await store.put('k', GRANT, 120_000);
    expect(await store.take('k')).toEqual(GRANT);
    expect(await store.take('k')).toBeNull();
  });

  it('gives nothing once its time is over, and nothing for a key never put', async () => {
    let now = 1_000;
    const store = new MemoryHandOffStore(() => now);
    await store.put('k', GRANT, 120_000);
    now += 120_000;
    expect(await store.take('k')).toBeNull();
    expect(await store.take('never')).toBeNull();
  });
});

describe('hand-off grants in Redis', () => {
  it('keeps a grant under its own prefix for its time, and reads it with one GETDEL', async () => {
    const redis = new FakeRedis();
    const store = new RedisHandOffStore(redis as unknown as Redis);
    await store.put('k', GRANT, 120_000);
    expect(redis.kept.get('hand-off:k')?.ttl).toBe(120_000);
    expect(await store.take('k')).toEqual(GRANT);
    expect(await store.take('k')).toBeNull();
  });

  it('treats a value it cannot read as no grant', async () => {
    const redis = new FakeRedis();
    redis.kept.set('hand-off:k', { value: 'not json', ttl: 1 });
    expect(await new RedisHandOffStore(redis as unknown as Redis).take('k')).toBeNull();
  });
});
