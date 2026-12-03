import type { Redis } from 'ioredis';
import type { HandOffGrant, HandOffStore } from '../ports/hand-off-store';

const PREFIX = 'hand-off:';

/**
 * ONBOARDING-FLOW-DESIGN §7.7: hand-off grants in the shared Redis, so the API's processes agree on each one. The key
 * expires with the link, and GETDEL reads and removes it in one step: two Chromes racing for one token can't both win.
 * A grant Redis lost (a restart, an eviction) is a link that no longer works: Chrome falls back to the normal sign-in.
 */
export class RedisHandOffStore implements HandOffStore {
  constructor(private readonly redis: Redis) {}

  async put(key: string, grant: HandOffGrant, ttlMs: number): Promise<void> {
    await this.redis.set(`${PREFIX}${key}`, JSON.stringify(grant), 'PX', ttlMs);
  }

  async take(key: string): Promise<HandOffGrant | null> {
    const kept = await this.redis.getdel(`${PREFIX}${key}`);
    if (kept === null) return null;
    try {
      return JSON.parse(kept) as HandOffGrant;
    } catch {
      return null;
    }
  }
}

/**
 * §7.7: the same in this process's memory, where REDIS_URL isn't set (development and the tests, one process each).
 * `clock` is the store's own, so a test can let two minutes pass.
 */
export class MemoryHandOffStore implements HandOffStore {
  private readonly grants = new Map<string, { grant: HandOffGrant; until: number }>();

  constructor(private readonly clock: () => number = Date.now) {}

  put(key: string, grant: HandOffGrant, ttlMs: number): Promise<void> {
    this.grants.set(key, { grant, until: this.clock() + ttlMs });
    return Promise.resolve();
  }

  take(key: string): Promise<HandOffGrant | null> {
    const kept = this.grants.get(key);
    this.grants.delete(key);
    if (!kept || kept.until <= this.clock()) return Promise.resolve(null);
    return Promise.resolve(kept.grant);
  }
}
