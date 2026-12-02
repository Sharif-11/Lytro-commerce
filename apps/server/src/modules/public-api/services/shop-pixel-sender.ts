import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { CircuitBreaker, CircuitOpen } from '../../../common/circuit-breaker';
import { OutsideCalls } from '../../shared/outside-calls/services/outside-calls';
import type {
  MetaConversions,
  MetaServerEvent,
} from '../../shared/meta-conversions/ports/meta-conversions';
import { META_CONVERSIONS } from '../../shared/meta-conversions/tokens';
import { AdTrackingService, type AdTrackingUse } from './ad-tracking.service';

/**
 * LND-16, MO-1, MO-2, PRF-05, SEC-11: the one way a shop's server events reach its own Meta pixel. The shop's
 * credentials are read as it sends: once the Pixel ID or the token is gone, nothing is sent. Each shop's calls go through
 * its own circuit, and each use of its token is logged by when, for which shop and order, and how it went -- never its
 * value. A failure throws, and the job carrying the events tries again.
 */
@Injectable()
export class ShopPixelSender {
  private readonly logger = new Logger('MetaConversions');
  private readonly breaker: CircuitBreaker;

  constructor(
    @Inject(AdTrackingService) private readonly adTracking: AdTrackingService,
    @Inject(META_CONVERSIONS) private readonly meta: MetaConversions,
    // PRF-04, PRF-05 (Slice 9.5): the shared breaker, timed and alerting.
    @Optional() @Inject(OutsideCalls) outside?: OutsideCalls,
  ) {
    this.breaker = outside?.breaker('meta') ?? new CircuitBreaker({ service: 'meta' });
  }

  /** Whether the shop still sends server events; read before building events that cost a read of the order. */
  async sends(tenantId: string): Promise<boolean> {
    return (await this.adTracking.purchaseCredentials(tenantId)) !== null;
  }

  /** Sends the shop's events; `about` names them in the log (never a token or a shopper's data). */
  async send(
    tenantId: string,
    events: MetaServerEvent[],
    use: { action: AdTrackingUse; orderId: string | null; about: string },
  ): Promise<void> {
    const credentials = await this.adTracking.purchaseCredentials(tenantId);
    if (!credentials) return;
    const label = `tenant ${tenantId}, Meta Conversions API, ${use.about}`;
    try {
      await this.breaker.call(`meta:${tenantId}`, () =>
        this.meta.send(credentials.pixelId, credentials.token, events),
      );
      this.logger.log(`credential used: ${label}: sent`);
    } catch (error) {
      // An open circuit refused the call before the token went anywhere: nothing was used.
      if (!(error instanceof CircuitOpen)) {
        await this.adTracking.recordUse(tenantId, use.orderId, false, use.action);
      }
      // The token travels in the request body only, so no error from the call can carry it.
      this.logger.warn(
        `credential used: ${label}: failed (${error instanceof Error ? error.message : 'error'})`,
      );
      throw error;
    }
    await this.adTracking.recordUse(tenantId, use.orderId, true, use.action);
  }
}
