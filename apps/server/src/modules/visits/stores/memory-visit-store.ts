import type { VisitStep } from '@lytronix/validators';
import {
  addCounts,
  emptyCounts,
  type TakenCounts,
  type VisitCounts,
  type VisitHit,
  type VisitStepHit,
  type VisitStore,
} from '../ports/visit-store';

const member = (day: string, tenantId: string): string => `${day}|${tenantId}`;

/**
 * VC-5: the counter in this process's memory, where REDIS_URL isn't set (development, the tests). The same rules as
 * Redis's: counts wait here until a flush takes them; people are each shop's day's set of hashed marks.
 */
export class MemoryVisitStore implements VisitStore {
  private readonly counts = new Map<string, VisitCounts>();
  private readonly people_ = new Map<string, Set<string>>();
  private readonly taken = new Map<string, TakenCounts>();
  private readonly keptIds = new Set<string>();
  // MO-6: each step's people, by step, day and shop.
  private readonly steps = new Map<string, Set<string>>();

  record(hit: VisitHit): Promise<void> {
    const key = member(hit.day, hit.tenantId);
    const counts = this.counts.get(key) ?? emptyCounts();
    this.counts.set(key, counts);
    if (hit.preview) {
      counts.previews += 1;
      counts.lastPreviewAt = hit.at;
      return Promise.resolve();
    }
    counts.views += 1;
    counts.kinds[hit.pageKind] = (counts.kinds[hit.pageKind] ?? 0) + 1;
    counts.channels[hit.channel] = (counts.channels[hit.channel] ?? 0) + 1;
    counts.lastVisitAt = hit.at;
    if (hit.productId !== null) {
      counts.products.set(hit.productId, (counts.products.get(hit.productId) ?? 0) + 1);
    }
    if (hit.person !== null) {
      const people = this.people_.get(key) ?? new Set<string>();
      people.add(hit.person);
      this.people_.set(key, people);
    }
    return Promise.resolve();
  }

  waiting(): Promise<{ tenantId: string; day: string }[]> {
    return Promise.resolve(
      [...this.counts.keys()].map((key) => {
        const [day = '', tenantId = ''] = key.split('|');
        return { day, tenantId };
      }),
    );
  }

  take(tenantId: string, day: string, runId: string): Promise<TakenCounts | null> {
    const key = member(day, tenantId);
    const counts = this.counts.get(key);
    this.counts.delete(key);
    if (counts === undefined) return Promise.resolve(null);
    const taken = { id: `${runId}|${key}`, tenantId, day, counts };
    this.taken.set(taken.id, taken);
    return Promise.resolve(taken);
  }

  kept(): Promise<TakenCounts[]> {
    return Promise.resolve(
      [...this.keptIds].flatMap((id) => {
        const taken = this.taken.get(id);
        return taken ? [taken] : [];
      }),
    );
  }

  written(taken: TakenCounts): Promise<void> {
    this.taken.delete(taken.id);
    this.keptIds.delete(taken.id);
    return Promise.resolve();
  }

  keep(taken: TakenCounts): Promise<void> {
    this.keptIds.add(taken.id);
    return Promise.resolve();
  }

  people(tenantId: string, days: readonly string[]): Promise<number | null> {
    const all = new Set<string>();
    for (const day of days) {
      for (const person of this.people_.get(member(day, tenantId)) ?? []) all.add(person);
    }
    return Promise.resolve(all.size);
  }

  live(tenantIds: readonly string[], days: readonly string[]): Promise<Map<string, VisitCounts>> {
    const found = new Map<string, VisitCounts>();
    for (const tenantId of tenantIds) {
      for (const day of days) {
        const counts = this.counts.get(member(day, tenantId));
        if (counts === undefined) continue;
        found.set(tenantId, addCounts(found.get(tenantId) ?? emptyCounts(), counts));
      }
    }
    return Promise.resolve(found);
  }

  step(hit: VisitStepHit): Promise<void> {
    const key = member(hit.day, hit.tenantId);
    // A day with steps only is still waiting, so the flush writes its people.
    if (!this.counts.has(key)) this.counts.set(key, emptyCounts());
    const stepKey = `${hit.step}|${key}`;
    const people = this.steps.get(stepKey) ?? new Set<string>();
    people.add(hit.person);
    this.steps.set(stepKey, people);
    return Promise.resolve();
  }

  stepPeople(tenantId: string, day: string, step: VisitStep): Promise<number | null> {
    return Promise.resolve(this.steps.get(`${step}|${member(day, tenantId)}`)?.size ?? 0);
  }

  liveShops(days: readonly string[]): Promise<Set<string>> {
    const wanted = new Set(days);
    const shops = new Set<string>();
    for (const [key, counts] of this.counts) {
      const [day = '', tenantId = ''] = key.split('|');
      if (wanted.has(day) && counts.views > 0) shops.add(tenantId);
    }
    return Promise.resolve(shops);
  }
}
