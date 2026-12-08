import type { VisitStep } from '@lytronix/validators';
import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { VISIT_DAYS_KEPT } from '@lytronix/validators';
import { dhakaDate } from '../../../common/time';
import type { VisitDaysStore } from '../ports/visit-days-store';
import type { TakenCounts, VisitStore } from '../ports/visit-store';
import { VISIT_DAYS_STORE, VISIT_STORE } from '../tokens';
import { dayBefore, daysEnding } from './visit-days';

// A deleted shop's counts can never be written: the database refuses its row for good, so they are let go.
const NO_SUCH_SHOP = '23503';

/**
 * VISIT-COUNTER-PLAN VC-5, §3: each hour, the counts waiting in Redis written to the daily figures -- one row a shop a day
 * that had visits, never one a visit. The first run after midnight writes yesterday's last hour, as the counts are kept
 * by day. A share the database refuses is kept for the next run; nothing is counted twice.
 */
@Injectable()
export class VisitFlush {
  private readonly logger = new Logger('VisitFlush');

  constructor(
    @Inject(VISIT_STORE) private readonly store: VisitStore,
    @Inject(VISIT_DAYS_STORE) private readonly days: VisitDaysStore,
  ) {}

  /** How many shop-days were written, and how many kept for the next run. */
  async flush(now: Date): Promise<{ written: number; kept: number }> {
    const runId = `${now.getTime().toString(36)}${randomBytes(3).toString('hex')}`;
    let written = 0;
    let kept = 0;
    const shares = [...(await this.store.kept())];
    for (const each of await this.store.waiting()) {
      const taken = await this.store.take(each.tenantId, each.day, runId);
      if (taken !== null) shares.push(taken);
    }
    for (const taken of shares) {
      if (await this.write(taken)) written += 1;
      else kept += 1;
    }
    return { written, kept };
  }

  /** VC-5: the figures past their 90 days go. */
  purge(now: Date): Promise<number> {
    return this.days.removeBefore(dayBefore(dhakaDate(now), VISIT_DAYS_KEPT));
  }

  private async write(taken: TakenCounts): Promise<boolean> {
    const { counts } = taken;
    const people = await this.store.people(taken.tenantId, [taken.day]).catch(() => null);
    const people7d = await this.store
      .people(taken.tenantId, daysEnding(taken.day, 7))
      .catch(() => null);
    const stepPeople = (step: VisitStep) =>
      this.store.stepPeople(taken.tenantId, taken.day, step).catch(() => null);
    const [formPeople, phonePeople, confirmPeople] = await Promise.all([
      stepPeople('form'),
      stepPeople('phone'),
      stepPeople('confirm'),
    ]);
    try {
      await this.days.add(
        {
          tenantId: taken.tenantId,
          day: taken.day,
          views: counts.views,
          viewsHome: counts.kinds.home ?? 0,
          viewsProduct: counts.kinds.product ?? 0,
          viewsLanding: counts.kinds.landing ?? 0,
          viewsCategory: counts.kinds.category ?? 0,
          viewsOffers: counts.kinds.offers ?? 0,
          viewsSearch: counts.kinds.search ?? 0,
          viewsOther: counts.kinds.other ?? 0,
          fromFacebook: counts.channels.facebook ?? 0,
          fromMessenger: counts.channels.messenger ?? 0,
          fromInstagram: counts.channels.instagram ?? 0,
          fromWhatsapp: counts.channels.whatsapp ?? 0,
          fromGoogle: counts.channels.google ?? 0,
          fromCopied: counts.channels.copied ?? 0,
          fromDirect: counts.channels.direct ?? 0,
          fromOther: counts.channels.other ?? 0,
          facebookPreviews: counts.previews,
          people,
          people7d,
          formPeople,
          phonePeople,
          confirmPeople,
          lastVisitAt: counts.lastVisitAt,
          lastPreviewAt: counts.lastPreviewAt,
        },
        [...counts.products].map(([productId, views]) => ({ productId, views })),
      );
    } catch (error) {
      if ((error as { code?: string }).code === NO_SUCH_SHOP) {
        await this.store.written(taken);
        return true;
      }
      this.logger.warn(
        `visits of ${taken.tenantId} on ${taken.day} kept for the next run: ${(error as Error).message}`,
      );
      await this.store.keep(taken);
      return false;
    }
    await this.store.written(taken);
    return true;
  }
}
