import type { VisitChannel, VisitPageKind, VisitStep } from '@lytronix/validators';

/** One page view, or one Facebook preview, as the counter keeps it: no address, user agent or visitor of its own. */
export interface VisitHit {
  tenantId: string;
  /** The Asia/Dhaka day it counts on. */
  day: string;
  pageKind: VisitPageKind;
  channel: VisitChannel;
  productId: string | null;
  /** The visitor's mark, already hashed with the day's salt (VC-4); null counts the view but no person. */
  person: string | null;
  at: Date;
  /** VC-7: Facebook fetched the page's preview; counted apart, never as a view. */
  preview: boolean;
}

/** MO-6: a step after the visit, by a person already hashed with the day's salt. */
export interface VisitStepHit {
  tenantId: string;
  day: string;
  step: VisitStep;
  person: string;
}

/** A shop's day's counts not yet in the database, or one flush's share of them. */
export interface VisitCounts {
  views: number;
  kinds: Partial<Record<VisitPageKind, number>>;
  channels: Partial<Record<VisitChannel, number>>;
  previews: number;
  lastVisitAt: Date | null;
  lastPreviewAt: Date | null;
  products: Map<string, number>;
}

/** One flush's share of a shop's day, taken out of the live counts in one step (§3). */
export interface TakenCounts {
  /** Names the taken counts until they are written, or kept for the next flush. */
  id: string;
  tenantId: string;
  day: string;
  counts: VisitCounts;
}

/**
 * VC-5, §3: where visits are counted between flushes. Redis in every deployed server; this process's memory where Redis
 * isn't set (development, tests). A count the store can't take is dropped silently: the page never waits on it.
 */
export interface VisitStore {
  record(hit: VisitHit): Promise<void>;
  /** The shops and days with counts waiting for the flush. */
  waiting(): Promise<{ tenantId: string; day: string }[]>;
  /** A shop's day's waiting counts, taken out; visits after this start new ones. Null when nothing was waiting. */
  take(tenantId: string, day: string, runId: string): Promise<TakenCounts | null>;
  /** Taken counts a failed flush kept, for this one to write. */
  kept(): Promise<TakenCounts[]>;
  /** The taken counts are in the database. */
  written(taken: TakenCounts): Promise<void>;
  /** The database refused the taken counts: the next flush writes them. */
  keep(taken: TakenCounts): Promise<void>;
  /** Different people across the days, each counted once (VC-4); null when the store has no sketch to ask. */
  people(tenantId: string, days: readonly string[]): Promise<number | null>;
  /** The counts not yet flushed, per shop, summed over the days. */
  live(tenantIds: readonly string[], days: readonly string[]): Promise<Map<string, VisitCounts>>;
  /** The shops with views not yet flushed on any of the days. */
  liveShops(days: readonly string[]): Promise<Set<string>>;
  /** MO-6: one person reached a step after the visit that day; waits for the flush like a visit. */
  step(hit: VisitStepHit): Promise<void>;
  /** MO-6: different people who reached the step that day; null when the store has no sketch to ask. */
  stepPeople(tenantId: string, day: string, step: VisitStep): Promise<number | null>;
}

export function emptyCounts(): VisitCounts {
  return {
    views: 0,
    kinds: {},
    channels: {},
    previews: 0,
    lastVisitAt: null,
    lastPreviewAt: null,
    products: new Map(),
  };
}

/** Two counts added, the later of each last time kept. */
export function addCounts(into: VisitCounts, more: VisitCounts): VisitCounts {
  into.views += more.views;
  for (const [kind, n] of Object.entries(more.kinds) as [VisitPageKind, number][]) {
    into.kinds[kind] = (into.kinds[kind] ?? 0) + n;
  }
  for (const [channel, n] of Object.entries(more.channels) as [VisitChannel, number][]) {
    into.channels[channel] = (into.channels[channel] ?? 0) + n;
  }
  into.previews += more.previews;
  into.lastVisitAt = later(into.lastVisitAt, more.lastVisitAt);
  into.lastPreviewAt = later(into.lastPreviewAt, more.lastPreviewAt);
  for (const [product, n] of more.products) {
    into.products.set(product, (into.products.get(product) ?? 0) + n);
  }
  return into;
}

export function later(a: Date | null, b: Date | null): Date | null {
  if (a === null) return b;
  if (b === null) return a;
  return a.getTime() >= b.getTime() ? a : b;
}
