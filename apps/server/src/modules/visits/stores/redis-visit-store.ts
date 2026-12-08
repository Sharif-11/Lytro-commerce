import type { Redis } from 'ioredis';
import { VISIT_CHANNELS, VISIT_PAGE_KINDS, type VisitStep } from '@lytronix/validators';
import { DAY_MS } from '../../../common/time';
import {
  addCounts,
  emptyCounts,
  type TakenCounts,
  type VisitCounts,
  type VisitHit,
  type VisitStepHit,
  type VisitStore,
} from '../ports/visit-store';

// VISIT-COUNTER-PLAN §3. Every key starts "vc:". The counts waiting for the flush -- the live hashes, the waiting set and
// the kept set -- have no expiry, so the production Redis (volatile-lru) never evicts them; the flush deletes them once
// they are in the database. The daily sketches of people live 15 days, enough for the 14-day card. A taken share lives
// 7 days at most, so one a crash left behind goes by itself.
const WAITING = 'vc:waiting';
const KEPT = 'vc:kept';
const PEOPLE_DAYS = 15;
const TAKEN_DAYS = 7;

const countsKey = (day: string, tenantId: string): string => `vc:c:${day}:${tenantId}`;
const productsKey = (day: string, tenantId: string): string => `vc:p:${day}:${tenantId}`;
const peopleKey = (day: string, tenantId: string): string => `vc:u:${day}:${tenantId}`;
// MO-6: each step's people that day, a sketch like the visit's own, kept as long.
const stepKey = (step: VisitStep, day: string, tenantId: string): string =>
  `vc:f:${step}:${day}:${tenantId}`;
const member = (day: string, tenantId: string): string => `${day}|${tenantId}`;

// The live hash's fields: views, by kind (k:), by channel (s:), previews, and the last of each, in milliseconds.
const VIEWS = 'v';
const PREVIEWS = 'pv';
const LAST_VISIT = 'lv';
const LAST_PREVIEW = 'lp';
// MO-6: the steps since the last flush, so a day with steps only is still taken and written.
const STEPS = 'st';

/** A hash's fields as counts. */
function countsOf(fields: Record<string, string>, products: Record<string, string>): VisitCounts {
  const counts = emptyCounts();
  counts.views = Number(fields[VIEWS] ?? 0);
  counts.previews = Number(fields[PREVIEWS] ?? 0);
  for (const kind of VISIT_PAGE_KINDS) {
    const n = Number(fields[`k:${kind}`] ?? 0);
    if (n > 0) counts.kinds[kind] = n;
  }
  for (const channel of VISIT_CHANNELS) {
    const n = Number(fields[`s:${channel}`] ?? 0);
    if (n > 0) counts.channels[channel] = n;
  }
  const lastVisit = Number(fields[LAST_VISIT] ?? 0);
  const lastPreview = Number(fields[LAST_PREVIEW] ?? 0);
  counts.lastVisitAt = lastVisit > 0 ? new Date(lastVisit) : null;
  counts.lastPreviewAt = lastPreview > 0 ? new Date(lastPreview) : null;
  for (const [product, n] of Object.entries(products)) counts.products.set(product, Number(n));
  return counts;
}

/** VC-4, VC-5, §3: the counts in the shared Redis, in one pipeline a visit. */
export class RedisVisitStore implements VisitStore {
  constructor(private readonly redis: Redis) {}

  async record(hit: VisitHit): Promise<void> {
    const counts = countsKey(hit.day, hit.tenantId);
    const at = String(hit.at.getTime());
    const pipe = this.redis.pipeline();
    if (hit.preview) {
      pipe.hincrby(counts, PREVIEWS, 1).hset(counts, LAST_PREVIEW, at);
    } else {
      pipe
        .hincrby(counts, VIEWS, 1)
        .hincrby(counts, `k:${hit.pageKind}`, 1)
        .hincrby(counts, `s:${hit.channel}`, 1)
        .hset(counts, LAST_VISIT, at);
      if (hit.productId !== null) {
        pipe.hincrby(productsKey(hit.day, hit.tenantId), hit.productId, 1);
      }
      if (hit.person !== null) {
        const people = peopleKey(hit.day, hit.tenantId);
        pipe.pfadd(people, hit.person).expire(people, (PEOPLE_DAYS * DAY_MS) / 1000);
      }
    }
    pipe.sadd(WAITING, member(hit.day, hit.tenantId));
    await pipe.exec();
  }

  async waiting(): Promise<{ tenantId: string; day: string }[]> {
    const members = await this.redis.smembers(WAITING);
    return members.flatMap((each) => {
      const [day, tenantId] = each.split('|');
      return day && tenantId ? [{ day, tenantId }] : [];
    });
  }

  async take(tenantId: string, day: string, runId: string): Promise<TakenCounts | null> {
    // Off the waiting list first: a visit after this puts the shop back, with counts of its own.
    await this.redis.srem(WAITING, member(day, tenantId));
    const id = `${runId}|${day}|${tenantId}`;
    const taken = {
      counts: `${countsKey(day, tenantId)}:${runId}`,
      products: `${productsKey(day, tenantId)}:${runId}`,
    };
    const counts = await this.moved(countsKey(day, tenantId), taken.counts);
    const products = await this.moved(productsKey(day, tenantId), taken.products);
    if (!counts && !products) return null;
    return { id, tenantId, day, counts: await this.read(taken.counts, taken.products) };
  }

  async kept(): Promise<TakenCounts[]> {
    const ids = await this.redis.smembers(KEPT);
    const found: TakenCounts[] = [];
    for (const id of ids) {
      const [runId, day, tenantId] = id.split('|');
      if (!runId || !day || !tenantId) {
        await this.redis.srem(KEPT, id);
        continue;
      }
      const counts = await this.read(
        `${countsKey(day, tenantId)}:${runId}`,
        `${productsKey(day, tenantId)}:${runId}`,
      );
      found.push({ id, tenantId, day, counts });
    }
    return found;
  }

  async written(taken: TakenCounts): Promise<void> {
    const runId = taken.id.split('|')[0] ?? '';
    await this.redis
      .pipeline()
      .del(`${countsKey(taken.day, taken.tenantId)}:${runId}`)
      .del(`${productsKey(taken.day, taken.tenantId)}:${runId}`)
      .srem(KEPT, taken.id)
      .exec();
  }

  async keep(taken: TakenCounts): Promise<void> {
    await this.redis.sadd(KEPT, taken.id);
  }

  async people(tenantId: string, days: readonly string[]): Promise<number | null> {
    if (days.length === 0) return 0;
    return this.redis.pfcount(...days.map((day) => peopleKey(day, tenantId)));
  }

  async live(
    tenantIds: readonly string[],
    days: readonly string[],
  ): Promise<Map<string, VisitCounts>> {
    const found = new Map<string, VisitCounts>();
    const waiting = new Set(await this.redis.smembers(WAITING));
    const asks = tenantIds.flatMap((tenantId) =>
      days.filter((day) => waiting.has(member(day, tenantId))).map((day) => ({ tenantId, day })),
    );
    if (asks.length === 0) return found;
    const pipe = this.redis.pipeline();
    for (const ask of asks) {
      pipe.hgetall(countsKey(ask.day, ask.tenantId)).hgetall(productsKey(ask.day, ask.tenantId));
    }
    const answers = (await pipe.exec()) ?? [];
    asks.forEach((ask, index) => {
      const fields = (answers[index * 2]?.[1] ?? {}) as Record<string, string>;
      const products = (answers[index * 2 + 1]?.[1] ?? {}) as Record<string, string>;
      const counts = countsOf(fields, products);
      const into = found.get(ask.tenantId);
      if (into === undefined) found.set(ask.tenantId, counts);
      else addCounts(into, counts);
    });
    return found;
  }

  async liveShops(days: readonly string[]): Promise<Set<string>> {
    const wanted = new Set(days);
    const asks = (await this.waiting()).filter((each) => wanted.has(each.day));
    const shops = new Set<string>();
    if (asks.length === 0) return shops;
    const pipe = this.redis.pipeline();
    for (const ask of asks) pipe.hget(countsKey(ask.day, ask.tenantId), VIEWS);
    const answers = (await pipe.exec()) ?? [];
    asks.forEach((ask, index) => {
      // A shop waiting with Facebook previews only has had no visit.
      if (Number(answers[index]?.[1] ?? 0) > 0) shops.add(ask.tenantId);
    });
    return shops;
  }

  async step(hit: VisitStepHit): Promise<void> {
    const people = stepKey(hit.step, hit.day, hit.tenantId);
    await this.redis
      .pipeline()
      .pfadd(people, hit.person)
      .expire(people, (PEOPLE_DAYS * DAY_MS) / 1000)
      .hincrby(countsKey(hit.day, hit.tenantId), STEPS, 1)
      .sadd(WAITING, member(hit.day, hit.tenantId))
      .exec();
  }

  async stepPeople(tenantId: string, day: string, step: VisitStep): Promise<number | null> {
    return this.redis.pfcount(stepKey(step, day, tenantId));
  }

  /** The key renamed to its taken name, given 7 days; false when there was nothing to take. */
  private async moved(from: string, to: string): Promise<boolean> {
    try {
      await this.redis.rename(from, to);
    } catch (error) {
      if ((error as Error).message.includes('no such key')) return false;
      throw error;
    }
    await this.redis.expire(to, (TAKEN_DAYS * DAY_MS) / 1000);
    return true;
  }

  private async read(counts: string, products: string): Promise<VisitCounts> {
    const [fields, items] = await Promise.all([
      this.redis.hgetall(counts),
      this.redis.hgetall(products),
    ]);
    return countsOf(fields, items);
  }
}
