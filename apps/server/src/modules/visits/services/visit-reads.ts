import { Inject, Injectable } from '@nestjs/common';
import {
  VISIT_CHANNELS,
  VISIT_PAGE_KINDS,
  type VisitChannel,
  type VisitPageKind,
} from '@lytronix/validators';
import { dhakaDate } from '../../../common/time';
import type { ShopVisitDayRow, VisitDaysStore } from '../ports/visit-days-store';
import { emptyCounts, later, type VisitCounts, type VisitStore } from '../ports/visit-store';
import { VISIT_DAYS_STORE, VISIT_STORE } from '../tokens';
import { daysEnding } from './visit-days';

/** VC-10: the list's days, and the card's. */
export const LIST_DAYS = 7;
export const CARD_DAYS = 14;
/** VC-10: the most viewed products the card names. */
const TOP_PRODUCTS = 5;

/** VC-10: a shop's last 7 days in the console's list. */
export interface ShopVisitSummary {
  views: number;
  people: number;
  previews: number;
  lastVisitAt: Date | null;
}

/** MO-6: the funnel's people over some days: who opened the shop, then each step after; each day counted once a person. */
export interface FunnelFigures {
  people: number;
  form: number;
  phone: number;
  confirm: number;
}

/** MO-6: Home's card -- today's funnel and the last 7 days', and where most of the 7 days' visits came from. */
export interface ShopFunnel {
  today: FunnelFigures;
  week: FunnelFigures;
  topChannel: VisitChannel | null;
}

/** MO-6: Home's card's days. */
export const FUNNEL_DAYS = 7;

/** VC-10: a shop's last 14 days on its console page, before its orders and products' names are added. */
export interface ShopVisitFigures {
  from: string;
  to: string;
  days: { day: string; views: number; people: number }[];
  views: number;
  people: number;
  lastVisitAt: Date | null;
  previews: number;
  lastPreviewAt: Date | null;
  channels: Record<VisitChannel, number>;
  kinds: Record<VisitPageKind, number>;
  products: { productId: string; views: number }[];
  /** MO-6: the funnel over the same days. */
  funnel: FunnelFigures;
}

const KIND_COLUMNS: Record<VisitPageKind, keyof DayRowCounts> = {
  home: 'viewsHome',
  product: 'viewsProduct',
  landing: 'viewsLanding',
  category: 'viewsCategory',
  offers: 'viewsOffers',
  search: 'viewsSearch',
  other: 'viewsOther',
};
const CHANNEL_COLUMNS: Record<VisitChannel, keyof DayRowCounts> = {
  facebook: 'fromFacebook',
  messenger: 'fromMessenger',
  instagram: 'fromInstagram',
  whatsapp: 'fromWhatsapp',
  google: 'fromGoogle',
  copied: 'fromCopied',
  direct: 'fromDirect',
  other: 'fromOther',
};

type DayRowCounts = Record<
  | 'viewsHome'
  | 'viewsProduct'
  | 'viewsLanding'
  | 'viewsCategory'
  | 'viewsOffers'
  | 'viewsSearch'
  | 'viewsOther'
  | 'fromFacebook'
  | 'fromMessenger'
  | 'fromInstagram'
  | 'fromWhatsapp'
  | 'fromGoogle'
  | 'fromCopied'
  | 'fromDirect'
  | 'fromOther',
  number
>;

/**
 * VISIT-COUNTER-PLAN VC-10: what the console shows of a shop's visits -- the daily figures the hourly flush wrote, with
 * the counts still waiting in Redis added, so today's numbers are live. People over several days come from the daily
 * sketches merged (VC-4, rolling 7 days); where Redis has none, the figures' own last count stands.
 */
@Injectable()
export class VisitReads {
  constructor(
    @Inject(VISIT_STORE) private readonly store: VisitStore,
    @Inject(VISIT_DAYS_STORE) private readonly days: VisitDaysStore,
  ) {}

  /** The list's 7 days, oldest first, today last. */
  listDays(now: Date): string[] {
    return daysEnding(dhakaDate(now), LIST_DAYS);
  }

  /** The shops with views in the last 7 days that the flush hasn't written yet (VC-10's "ভিজিট আছে"). */
  liveShops(now: Date): Promise<string[]> {
    return this.store
      .liveShops(this.listDays(now))
      .then((shops) => [...shops])
      .catch(() => []);
  }

  async summaries(tenantIds: readonly string[], now: Date): Promise<Map<string, ShopVisitSummary>> {
    const found = new Map<string, ShopVisitSummary>();
    if (tenantIds.length === 0) return found;
    const days = this.listDays(now);
    const today = days[days.length - 1] ?? dhakaDate(now);
    const [spans, live] = await Promise.all([
      this.days.spans(tenantIds, days[0] ?? today),
      this.store.live(tenantIds, days).catch(() => new Map<string, VisitCounts>()),
    ]);
    const spanOf = new Map(spans.map((span) => [span.tenantId, span]));
    await Promise.all(
      tenantIds.map(async (tenantId) => {
        const span = spanOf.get(tenantId);
        const waiting = live.get(tenantId) ?? emptyCounts();
        const sketched = await this.store.people(tenantId, days).catch(() => null);
        found.set(tenantId, {
          views: (span?.views ?? 0) + waiting.views,
          // Without a sketch to ask, the figures' last 7-day count stands; never a sum of days.
          people: sketched ?? span?.people7d ?? 0,
          previews: (span?.facebookPreviews ?? 0) + waiting.previews,
          lastVisitAt: later(span?.lastVisitAt ?? null, waiting.lastVisitAt),
        });
      }),
    );
    return found;
  }

  async figures(tenantId: string, now: Date): Promise<ShopVisitFigures> {
    const days = daysEnding(dhakaDate(now), CARD_DAYS);
    const from = days[0] ?? dhakaDate(now);
    const to = days[days.length - 1] ?? from;
    const [rows, products, live] = await Promise.all([
      this.days.days(tenantId, from),
      this.days.products(tenantId, from),
      this.liveByDay(tenantId, days),
    ]);
    const rowOf = new Map(rows.map((row) => [row.day, row]));
    const channels = Object.fromEntries(VISIT_CHANNELS.map((c) => [c, 0])) as Record<
      VisitChannel,
      number
    >;
    const kinds = Object.fromEntries(VISIT_PAGE_KINDS.map((k) => [k, 0])) as Record<
      VisitPageKind,
      number
    >;
    const productViews = new Map(products.map((each) => [each.productId, each.views]));
    let lastVisitAt: Date | null = null;
    let lastPreviewAt: Date | null = null;
    let previews = 0;
    const byDay = await Promise.all(
      days.map(async (day) => {
        const row = rowOf.get(day);
        const waiting = live.get(day) ?? emptyCounts();
        for (const kind of VISIT_PAGE_KINDS) {
          kinds[kind] += (row?.[KIND_COLUMNS[kind]] ?? 0) + (waiting.kinds[kind] ?? 0);
        }
        for (const channel of VISIT_CHANNELS) {
          channels[channel] +=
            (row?.[CHANNEL_COLUMNS[channel]] ?? 0) + (waiting.channels[channel] ?? 0);
        }
        for (const [product, n] of waiting.products) {
          productViews.set(product, (productViews.get(product) ?? 0) + n);
        }
        previews += (row?.facebookPreviews ?? 0) + waiting.previews;
        lastVisitAt = later(lastVisitAt, later(row?.lastVisitAt ?? null, waiting.lastVisitAt));
        lastPreviewAt = later(
          lastPreviewAt,
          later(row?.lastPreviewAt ?? null, waiting.lastPreviewAt),
        );
        const sketched = await this.store.people(tenantId, [day]).catch(() => null);
        return {
          day,
          views: (row?.views ?? 0) + waiting.views,
          people: Math.max(sketched ?? 0, row?.people ?? 0),
        };
      }),
    );
    const sketched = await this.store.people(tenantId, days).catch(() => null);
    return {
      from,
      to,
      days: byDay,
      views: byDay.reduce((sum, each) => sum + each.views, 0),
      people: Math.max(sketched ?? 0, ...byDay.map((each) => each.people)),
      lastVisitAt,
      previews,
      lastPreviewAt,
      channels,
      kinds,
      funnel: await this.funnelOver(tenantId, days, rowOf),
      products: [...productViews]
        .map(([productId, views]) => ({ productId, views }))
        .sort((a, b) => b.views - a.views)
        .slice(0, TOP_PRODUCTS),
    };
  }

  /** MO-6: Home's card: today's funnel, the last 7 days', and the 7 days' main channel. */
  async shopFunnel(tenantId: string, now: Date): Promise<ShopFunnel> {
    const days = daysEnding(dhakaDate(now), FUNNEL_DAYS);
    const from = days[0] ?? dhakaDate(now);
    const today = days[days.length - 1] ?? from;
    const [rows, live] = await Promise.all([
      this.days.days(tenantId, from),
      this.liveByDay(tenantId, days),
    ]);
    const rowOf = new Map(rows.map((row) => [row.day, row]));
    const channels = new Map<VisitChannel, number>();
    for (const day of days) {
      const row = rowOf.get(day);
      const waiting = live.get(day) ?? emptyCounts();
      for (const channel of VISIT_CHANNELS) {
        const n = (row?.[CHANNEL_COLUMNS[channel]] ?? 0) + (waiting.channels[channel] ?? 0);
        channels.set(channel, (channels.get(channel) ?? 0) + n);
      }
    }
    let topChannel: VisitChannel | null = null;
    for (const [channel, n] of channels) {
      if (n > 0 && (topChannel === null || n > (channels.get(topChannel) ?? 0)))
        topChannel = channel;
    }
    const [todayFigures, week] = await Promise.all([
      this.funnelOver(tenantId, [today], rowOf),
      this.funnelOver(tenantId, days, rowOf),
    ]);
    return { today: todayFigures, week, topChannel };
  }

  /** MO-6: each day's people at each step -- its sketch, or its row where Redis has none -- summed over the days. */
  private async funnelOver(
    tenantId: string,
    days: readonly string[],
    rowOf: Map<string, ShopVisitDayRow>,
  ): Promise<FunnelFigures> {
    const sums: FunnelFigures = { people: 0, form: 0, phone: 0, confirm: 0 };
    await Promise.all(
      days.map(async (day) => {
        const row = rowOf.get(day);
        const [people, form, phone, confirm] = await Promise.all([
          this.store.people(tenantId, [day]).catch(() => null),
          this.store.stepPeople(tenantId, day, 'form').catch(() => null),
          this.store.stepPeople(tenantId, day, 'phone').catch(() => null),
          this.store.stepPeople(tenantId, day, 'confirm').catch(() => null),
        ]);
        sums.people += Math.max(people ?? 0, row?.people ?? 0);
        sums.form += Math.max(form ?? 0, row?.formPeople ?? 0);
        sums.phone += Math.max(phone ?? 0, row?.phonePeople ?? 0);
        sums.confirm += Math.max(confirm ?? 0, row?.confirmPeople ?? 0);
      }),
    );
    return sums;
  }

  /** The counts still waiting in Redis, day by day. */
  private async liveByDay(
    tenantId: string,
    days: readonly string[],
  ): Promise<Map<string, VisitCounts>> {
    const found = new Map<string, VisitCounts>();
    await Promise.all(
      days.map(async (day) => {
        const live = await this.store.live([tenantId], [day]).catch(() => null);
        const counts = live?.get(tenantId);
        if (counts !== undefined) found.set(day, counts);
      }),
    );
    return found;
  }
}
