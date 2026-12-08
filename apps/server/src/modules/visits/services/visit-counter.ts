import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { VisitBeaconInput } from '@lytronix/validators';
import { dhakaDate, MINUTE_MS } from '../../../common/time';
import { LIMIT_STORE } from '../../shared/limits/tokens';
import type { LimitStore } from '../../shared/limits/ports/limit-store';
import type { VisitStore } from '../ports/visit-store';
import { VISIT_STORE } from '../tokens';
import { VisitMarkers } from './visit-markers';

// VC-9: one shopper's page views a minute, and one address's: phones behind one mobile network's address share it, so
// the address may make ten shoppers' worth, as the API's own backstop does (RTE-06 as amended).
export const VISITS_PER_SHOPPER_PER_MINUTE = 60;
export const VISITS_PER_ADDRESS_PER_MINUTE = 600;

/** What counting a page view came to; `self` tells a page opened by its own team or seller to stop asking. */
export interface VisitAnswer {
  counted: boolean;
  self: boolean;
}

const NOT_COUNTED: VisitAnswer = { counted: false, self: false };

/**
 * VISIT-COUNTER-PLAN VC-1 to VC-9: one page view, as the storefront's own server tells it, counted in Redis only -- never
 * a database write. Not counted: a request the storefront didn't vouch for, the shop's own owner and staff (their
 * member marker), anyone who opened it from the console or dashboard (a fresh link marker), and past the minute's limits.
 * The visitor's mark is hashed with the day's salt before it is counted; nothing else about them is kept. A count Redis
 * can't take is dropped: the page never waits on it.
 */
@Injectable()
export class VisitCounter {
  private readonly logger = new Logger('VisitCounter');
  private lastWarned = 0;

  constructor(
    @Inject(VISIT_STORE) private readonly store: VisitStore,
    @Inject(LIMIT_STORE) private readonly limits: LimitStore,
    @Inject(VisitMarkers) private readonly markers: VisitMarkers,
  ) {}

  async count(
    tenantId: string,
    input: VisitBeaconInput,
    shopper: { visitor: string | null; address: string },
    now: Date,
  ): Promise<VisitAnswer> {
    // §4: opened from the console or dashboard: that browser stops asking, and this view isn't one.
    if (this.markers.opensAsSelf(input.marker, tenantId, now))
      return { counted: false, self: true };
    if (shopper.visitor === null) return NOT_COUNTED;
    if (!input.preview && this.markers.isMember(input.member, tenantId)) return NOT_COUNTED;
    if (!(await this.admitted(shopper.visitor, shopper.address, now))) return NOT_COUNTED;
    const day = dhakaDate(now);
    // MORE-ORDERS-PLAN MO-6: a step after the visit counts its person once a day, and is never a page view.
    if (input.step !== undefined) {
      if (input.preview === true) return NOT_COUNTED;
      try {
        await this.store.step({
          tenantId,
          day,
          step: input.step,
          person: this.markers.personOf(shopper.visitor, day),
        });
      } catch (error) {
        this.warn(`a step wasn't counted: ${(error as Error).message}`);
        return NOT_COUNTED;
      }
      return { counted: true, self: false };
    }
    try {
      await this.store.record({
        tenantId,
        day,
        pageKind: input.pageKind,
        channel: input.channel,
        productId: input.preview ? null : (input.productId ?? null),
        person: input.preview ? null : this.markers.personOf(shopper.visitor, day),
        at: now,
        preview: input.preview === true,
      });
    } catch (error) {
      this.warn(`a visit wasn't counted: ${(error as Error).message}`);
      return NOT_COUNTED;
    }
    return { counted: true, self: false };
  }

  /** VC-9: within the shopper's and the address's minute; a limit that can't be asked lets the view through. */
  private async admitted(visitor: string, address: string, now: Date): Promise<boolean> {
    try {
      const shopper = await this.limits.take(
        `visit:v:${visitor}`,
        VISITS_PER_SHOPPER_PER_MINUTE,
        MINUTE_MS,
        now,
      );
      if (!shopper.allowed) return false;
      const place = createHash('sha256').update(address).digest('base64url').slice(0, 22);
      const from = await this.limits.take(
        `visit:a:${place}`,
        VISITS_PER_ADDRESS_PER_MINUTE,
        MINUTE_MS,
        now,
      );
      return from.allowed;
    } catch {
      return true;
    }
  }

  /** At most once a minute: a Redis that doesn't answer fails every view the same way. */
  private warn(message: string): void {
    if (Date.now() - this.lastWarned < MINUTE_MS) return;
    this.lastWarned = Date.now();
    this.logger.warn(message);
  }
}
