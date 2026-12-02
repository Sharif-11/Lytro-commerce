import type { MetaOrderNews } from '@lytronix/db';
import type { META_BROWSER_COPY_EVENTS } from '@lytronix/validators';
import type { MetaVisit } from '../../shared/meta-conversions/ports/meta-conversions';

export type { MetaOrderNews };

/** MO-2 (the owner, 2026-12-01): each news of an order and the custom event Meta is told it by. */
export const META_ORDER_NEWS_EVENTS: Readonly<Record<MetaOrderNews, string>> = {
  confirmed: 'OrderConfirmed',
  delivered: 'OrderDelivered',
  cancelled: 'OrderCancelled',
};

/** MO-1: the browser events whose server copy a shop's storefront asks for (the rest go from the browser alone). */
export type MetaBrowserCopy = (typeof META_BROWSER_COPY_EVENTS)[number];

/** MO-1: what Meta matches a shopper by: their visit, and the SHA-256 of their own mark as an external ID. */
export interface ShopperMatch {
  visit: MetaVisit;
  externalId: string | null;
}

/** MO-1: the item lines an event names, by the variant IDs the catalog feed lists. */
export interface MetaContent {
  id: string;
  quantity: number;
}

/**
 * One job of the `meta_shop_event` queue: the server copy of a shopper's browser event (MO-1), or one news of an order
 * placed while its shop sent server events (MO-2). Identifiers are hashed before they are queued.
 */
export type MetaShopJob =
  | {
      kind: 'browser';
      tenantId: string;
      event: MetaBrowserCopy;
      eventId: string;
      /** Unix seconds, as Meta takes it. */
      eventTime: number;
      match: ShopperMatch;
      contents: MetaContent[];
      value: number | null;
      numItems: number | null;
    }
  | {
      kind: 'news';
      tenantId: string;
      orderId: string;
      news: MetaOrderNews;
      /** Unix seconds: when the order changed. */
      eventTime: number;
    };
