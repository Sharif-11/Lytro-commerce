import { Inject, Injectable } from '@nestjs/common';
import { mainOrigin } from '../../../common/shop-address';
import type { Env } from '../../../config/env';
import { ENV } from '../../../config/tokens';
import { DomainService } from '../../domains/services/domain.service';
import { HostClassifier } from '../../tenancy/services/host-classifier';
import type { ShopLinkStore } from '../ports/shop-link-store';
import { SHOP_LINK_STORE } from '../tokens';

/** How many shops that once had a link are asked about one tracking code: a name changes hands rarely. */
const FORMER_HOLDERS_ASKED = 5;

/**
 * SHOP-LINK-CHANGE-DESIGN SLC-14 (Q6, approved 2026-12-29: yes): a tracking or payment link sent with an old link --
 * in an SMS, on a printed label, from the payment page -- keeps finding its order after the old link stops working.
 * The storefront asks only when the host has no shop, or its shop has no order with the code. The shops that once had
 * the host's link are asked, the newest first, each in its own context (a tracking code is unique on the platform); the
 * one with the order answers with its current main address, where the storefront opens the same page. Product, category and landing paths get no
 * such help, as decided.
 */
@Injectable()
export class MovedOrders {
  constructor(
    @Inject(SHOP_LINK_STORE)
    private readonly store: Pick<ShopLinkStore, 'formerHolders' | 'hasTrackingId' | 'holderById'>,
    @Inject(HostClassifier) private readonly hosts: Pick<HostClassifier, 'classify'>,
    @Inject(DomainService) private readonly domains: Pick<DomainService, 'servingHost'>,
    @Inject(ENV) private readonly env: Pick<Env, 'NODE_ENV' | 'PLATFORM_DOMAIN'>,
  ) {}

  /** The current main address of the shop with the order, or null when no shop that had the link has it. */
  async originOf(host: string, trackingId: string): Promise<string | null> {
    const target = this.hosts.classify(host);
    if (target.kind !== 'shop') return null;
    const code = trackingId.trim().toUpperCase();
    if (code === '') return null;
    const holders = (await this.store.formerHolders(target.slug)).slice(0, FORMER_HOLDERS_ASKED);
    for (const tenantId of holders) {
      if (!(await this.store.hasTrackingId(tenantId, code))) continue;
      const shop = await this.store.holderById(tenantId);
      if (shop === null) return null;
      return mainOrigin(this.env, shop.slug, await this.domains.servingHost(tenantId));
    }
    return null;
  }
}
