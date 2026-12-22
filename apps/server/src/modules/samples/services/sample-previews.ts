import { randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  DeliveryMode,
  OrderStatus,
  PaymentPolicy,
  ProductKind,
  SampleProductsState,
  StockTracking,
  StockUnit,
  sampleLineAttributes,
  sampleOfVariant,
  samplePhotoUrl,
  sampleProductId,
  sampleSetKeyFor,
  sampleSetOf,
  sampleVariantOf,
  type Language,
  type SamplePreviewLink,
  type SampleSet,
} from '@lytronix/validators';
import { dhakaDate } from '../../../common/time';
import type { OrderableVariant } from '../../catalogue/types/catalogue';
import { membershipIn, needsStaffRow } from '../../identity/services/shop-memberships';
import type { SessionRecord, SessionStore } from '../../identity/ports/session-store';
import { SESSION_STORE } from '../../identity/tokens';
import { newTrackingId, orderNumberOf } from '../../orders/services/order-numbers';
import { purchaseEventIdOf } from '../../orders/services/order-tracking';
import type { DeliveryEstimate } from '../../orders/services/order-pricing';
import type { PlacedOrderView } from '../../orders/types/orders';
import { StaffService } from '../../staff/services/staff.service';
import { TenantService } from '../../tenancy/services/tenant.service';
import { TenantSummaries } from '../../tenancy/services/tenant-summaries.service';
import type { TenantSummary } from '../../tenancy/types/tenant-summary';
import { SAMPLES_CLOCK } from '../tokens';
import { SamplePreviewTokens } from './sample-preview-tokens';

/** A preview a token opened: the sample set it shows, or null once the samples are removed. */
export interface SamplePreview {
  samples: SampleSet | null;
}

/** An order line as the shopper sent it, before the sample lines are known. */
interface AskedLine {
  variantId: string;
  quantity: number;
}

/**
 * ONBOARDING-FLOW-DESIGN §7.2, §7.3 (the owner, 2026-11-30): the seller's preview of their own shop with its sample
 * products. শপটা দেখুন asks for a short link (`link`) tied to the dashboard session; the shop's own host trades it for
 * the browser's token (`open`), and every request of that browser shows the samples while its token, its session and
 * the person's place in the shop last (`previewOf`). Samples are never rows: the shop's type picks one platform set
 * (SAMPLE_SETS), drawn into the preview while the shop still shows them. In the preview a sample can be priced and
 * ordered like any product, and an order of samples alone ends like a real one but saves nothing at all (`placedOf`).
 */
@Injectable()
export class SamplePreviews {
  constructor(
    @Inject(SamplePreviewTokens) private readonly tokens: SamplePreviewTokens,
    @Inject(SESSION_STORE) private readonly sessions: Pick<SessionStore, 'findActiveById'>,
    @Inject(TenantSummaries) private readonly summaries: TenantSummaries,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(SAMPLES_CLOCK) private readonly clock: () => Date,
  ) {}

  /** POST /samples/preview: the dashboard's link for its signed-in person, in the shop the request names. */
  link(tenantId: string, session: Pick<SessionRecord, 'id'>): SamplePreviewLink {
    return this.tokens.link({ tenantId, sessionId: session.id }, this.clock());
  }

  /** POST /v1/shop/preview: the browser's token for a link of this shop still good; null for any other. */
  async open(tenantId: string, link: string): Promise<SamplePreviewLink | null> {
    const now = this.clock();
    const sessionId = this.tokens.read(link, 'link', tenantId, now);
    if (sessionId === null || (await this.memberOf(tenantId, sessionId, now)) === null) return null;
    return this.tokens.browser({ tenantId, sessionId }, now);
  }

  /**
   * The preview a browser's token opens in this shop: null unless the token is this shop's and still good, and the
   * session it came from is still signed in and still belongs to the shop. A token sent to another shop opens nothing.
   */
  async previewOf(tenantId: string, token: string | null): Promise<SamplePreview | null> {
    if (token === null || token.length === 0) return null;
    const now = this.clock();
    const sessionId = this.tokens.read(token, 'browser', tenantId, now);
    if (sessionId === null) return null;
    const tenant = await this.memberOf(tenantId, sessionId, now);
    if (tenant === null) return null;
    return { samples: setOf(tenant) };
  }

  /** The preview's sample set, for pricing and ordering; null outside a preview or once the samples are removed. */
  async samplesOf(tenantId: string, token: string | null): Promise<SampleSet | null> {
    return (await this.previewOf(tenantId, token))?.samples ?? null;
  }

  /** স্যাম্পল প্রোডাক্ট সরান: out of the preview for good; a shop with none to remove is left as it is. */
  async remove(tenantId: string): Promise<void> {
    await this.tenants.runStandalone((tx) => this.tenants.removeSampleProducts(tx, tenantId));
  }

  /**
   * The set's variants a cart names, as pricing reads a variant: on sale, at their choice's price, untracked (so one out
   * of stock is ordered as any product's is), cash on delivery, weighing nothing and going wherever the shop delivers,
   * under their name and choice in the shopper's language.
   */
  orderable(
    set: SampleSet,
    lines: readonly AskedLine[],
    language: Language,
  ): Map<string, OrderableVariant> {
    const variants = new Map<string, OrderableVariant>();
    for (const line of lines) {
      const found = sampleVariantOf(set, line.variantId);
      if (found === null) continue;
      const { sample, variant } = found;
      variants.set(line.variantId, {
        productId: sampleProductId(sample.key),
        productName: sample.name[language],
        variantId: variant.id,
        sku: null,
        // QUANTITY-DISCOUNT-DESIGN: a sample product has no rule.
        quantityRule: null,
        active: true,
        archived: false,
        stockState: variant.stockState,
        stockUnit: StockUnit.Piece,
        stockTracking: StockTracking.NotTracked,
        kind: ProductKind.Standard,
        taxClass: null,
        modifierGroups: [],
        packAmount: null,
        price: variant.price.toFixed(2),
        weightKg: null,
        deliveryCharge: null,
        deliveryMode: DeliveryMode.Default,
        paymentPolicy: PaymentPolicy.None,
        advanceAmount: null,
        attributes: sampleLineAttributes(sample, variant, language),
        captured: [],
        deliveryZoneIds: [],
        thumbnail: { mediaId: '', url: samplePhotoUrl(sample.photo) },
      });
    }
    return variants;
  }

  /** Whether every line of an order is one of the set's samples: such an order is never made. */
  onlySamples(set: SampleSet, lines: readonly AskedLine[]): boolean {
    return lines.length > 0 && lines.every((line) => sampleOfVariant(set, line.variantId) !== null);
  }

  /** The lines of an order that are not the set's samples: what a mixed cart orders (the samples dropped, unsaid). */
  withoutSamples<T extends AskedLine>(set: SampleSet, lines: readonly T[]): T[] {
    return lines.filter((line) => sampleOfVariant(set, line.variantId) === null);
  }

  /**
   * An order of samples alone, as the order-placed screen shows a real one -- a number of today's, a tracking ID, its
   * lines and totals priced as an order of them would be -- and nothing saved: no order, no message, no Pixel or
   * Conversions API event, no stock, no fraud check (§7.2, the owner 2026-11-30).
   */
  placedOf(
    set: SampleSet,
    lines: readonly AskedLine[],
    estimate: DeliveryEstimate,
    language: Language,
  ): PlacedOrderView {
    const now = this.clock();
    const trackingId = newTrackingId();
    const items = lines.flatMap((line) => {
      const found = sampleVariantOf(set, line.variantId);
      const priced = estimate.lines.find((each) => each.variantId === line.variantId);
      if (found === null || !priced?.itemTotal) return [];
      const { sample, variant } = found;
      return [
        {
          variantId: variant.id,
          productName: sample.name[language],
          attributes: sampleLineAttributes(sample, variant, language),
          thumbnail: samplePhotoUrl(sample.photo),
          quantity: line.quantity.toFixed(3),
          stockUnit: StockUnit.Piece,
          unitPrice: variant.price.toFixed(2),
          itemTotal: priced.itemTotal,
          ruleDiscount: '0.00',
          modifiers: [],
        },
      ];
    });
    const delivery = estimate.deliveryCharge ?? '0.00';
    const total = (Number(estimate.subtotal) + Number(delivery)).toFixed(2);
    return {
      // A number like the day's own: the order is never made, so it never takes the day's sequence.
      orderNumber: orderNumberOf(dhakaDate(now), randomInt(1000, 10_000)),
      trackingId,
      status: OrderStatus.Pending,
      createdAt: now,
      items,
      subtotal: estimate.subtotal,
      deliveryCharge: delivery,
      discount: '0.00',
      grandTotal: total,
      codAmount: total,
      taxes: [],
      // A sample product has no rule.
      quantityRules: [],
      deliveryWaived: '0.00',
      purchaseEventId: purchaseEventIdOf(trackingId),
      payment: null,
    };
  }

  /** The shop, while the session is signed in and belongs to it; null otherwise (TEN-31's rule, membershipIn). */
  private async memberOf(
    tenantId: string,
    sessionId: string,
    now: Date,
  ): Promise<TenantSummary | null> {
    const session = await this.sessions.findActiveById(sessionId, now);
    if (session === null) return null;
    const tenant = await this.summaries.findById(tenantId);
    if (tenant === null) return null;
    const staffShop = needsStaffRow(session, tenant)
      ? await this.staff.staffShopOf(session.subscriberId)
      : null;
    return membershipIn(session, tenant, staffShop) === null ? null : tenant;
  }
}

/** The set a shop shows: its type's, while it still shows its samples; none before they shipped or once removed. */
function setOf(tenant: Pick<TenantSummary, 'sampleProducts' | 'businessType'>): SampleSet | null {
  return tenant.sampleProducts === SampleProductsState.Shown
    ? sampleSetOf(sampleSetKeyFor(tenant.businessType))
    : null;
}
