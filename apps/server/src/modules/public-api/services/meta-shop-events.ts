import { Inject, Injectable } from '@nestjs/common';
import { isSampleId, type MetaBrowserEventInput, QueueName } from '@lytronix/validators';
import { type HttpRequest, headerValue } from '../../../common/http';
import { ClientIp } from '../../../common/client-ip';
import { StorefrontShopper } from '../../../common/storefront-shopper';
import type { MetaShopJob, ShopperMatch } from '../../meta-signals/types/meta-signals';
import type { JobQueue } from '../../shared/queue/ports/job-queue';
import { JOB_QUEUE } from '../../shared/queue/tokens';
import {
  metaCookieOrNull,
  metaHash,
  metaPageOrNull,
  metaUserAgentOrNull,
} from '../../shared/meta-conversions/services/meta-user-data';
import { AdTrackingService } from './ad-tracking.service';

/**
 * MORE-ORDERS-PLAN MO-1 (the owner, 2026-12-01): what Meta matches a shopper by, read from their request, and the server
 * copies of their browser's AddToCart and InitiateCheckout. The storefront's own server passes the shopper's browser,
 * Meta's cookies, the page and their mark on (its own fetch carries none of them); any other caller is told of by its
 * address and its own browser alone. The mark goes to Meta hashed, as an external ID.
 */
@Injectable()
export class MetaShopEvents {
  constructor(
    @Inject(StorefrontShopper) private readonly storefront: StorefrontShopper,
    @Inject(ClientIp) private readonly clientIp: ClientIp,
    @Inject(AdTrackingService) private readonly adTracking: AdTrackingService,
    @Inject(JOB_QUEUE) private readonly jobs: JobQueue,
  ) {}

  /** MO-1: the shopper a request is from, as Meta matches them. */
  shopperOf(request: HttpRequest): ShopperMatch {
    const passed = this.storefront.adHeadersOf(request);
    const ip = this.clientIp.resolve(request);
    if (passed === null) {
      return {
        visit: {
          ip,
          userAgent: metaUserAgentOrNull(headerValue(request.headers['user-agent'])),
          fbp: null,
          fbc: null,
          pageUrl: null,
        },
        externalId: null,
      };
    }
    return {
      visit: {
        ip,
        userAgent: metaUserAgentOrNull(passed.userAgent),
        fbp: metaCookieOrNull(passed.fbp),
        fbc: metaCookieOrNull(passed.fbc),
        pageUrl: metaPageOrNull(passed.page),
      },
      externalId: passed.visitor !== null ? metaHash(passed.visitor) : null,
    };
  }

  /**
   * MO-1: the server copy of a shopper's browser event, queued for a shop that sends server events; else nothing. An
   * event naming a sample product (ONBOARDING-FLOW-DESIGN §7.2: a cart kept from the seller's preview) tells Meta
   * nothing: the samples are never the shop's.
   */
  async copy(tenantId: string, input: MetaBrowserEventInput, shopper: ShopperMatch): Promise<void> {
    if (input.contents.some((item) => isSampleId(item.id))) return;
    const job: MetaShopJob = {
      kind: 'browser',
      tenantId,
      event: input.event,
      eventId: input.eventId,
      eventTime: Math.floor(Date.now() / 1000),
      match: shopper,
      contents: input.contents,
      value: input.value,
      numItems: input.numItems,
    };
    await this.adTracking.whileSending(tenantId, (tx) =>
      this.jobs.enqueue(tx, QueueName.MetaShopEvent, job),
    );
  }
}
