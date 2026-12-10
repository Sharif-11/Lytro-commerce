import type { ApiClient } from '@lytronix/api-client';
import type { Offer, OfferCut, OfferItem, OfferPick, OfferPickPage, OfferSummary } from './model';

/**
 * The dashboard API calls the offers' screens make (C2: D-26, D-27), through the app's session. Each is the one the
 * dashboard makes for the same screen (apps/dashboard/src/api/offers.ts); no route is new.
 */
export class OffersApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /offers: running, not started and ended. */
  list(): Promise<OfferSummary[]> {
    return this.api.get<{ offers: OfferSummary[] }>('/offers').then((page) => page.offers);
  }

  /** GET /offers/:id: an offer and its products, with their prices. */
  offer(id: string): Promise<Offer> {
    return this.api.get<Offer>(`/offers/${encodeURIComponent(id)}`);
  }

  /** GET /offers/pickable (OF-25): the picker's products, a page at a time from `offset`. */
  pickable(query: {
    search: string;
    offerId: string | null;
    offset: number;
  }): Promise<OfferPickPage> {
    const params = new URLSearchParams({
      ...(query.search.trim() === '' ? {} : { search: query.search.trim() }),
      ...(query.offerId ? { offerId: query.offerId } : {}),
      offset: String(query.offset),
    });
    return this.api.get<OfferPickPage>(`/offers/pickable?${params.toString()}`);
  }

  /** POST /offers/preview (OF-2): each product's prices before and in the offer, nothing saved. */
  preview(body: {
    cut: OfferCut;
    items: OfferPick[];
    offerId: string | null;
  }): Promise<OfferItem[]> {
    return this.api
      .post<{ items: OfferItem[] }>('/offers/preview', {
        cut: body.cut,
        items: body.items,
        ...(body.offerId ? { offerId: body.offerId } : {}),
      })
      .then((answer) => answer.items);
  }

  /** POST /offers (OF-14): a new offer, started now or kept for later. */
  create(body: {
    name: string;
    cut: OfferCut;
    items: OfferPick[];
    start: boolean;
  }): Promise<Offer> {
    return this.api.post<Offer>('/offers', body);
  }

  /** PATCH /offers/:id (OF-15): its name, cut or products; live at once while it runs. */
  update(id: string, body: { name: string; cut: OfferCut; items: OfferPick[] }): Promise<Offer> {
    return this.api.patch<Offer>(`/offers/${encodeURIComponent(id)}`, body);
  }

  /** POST /offers/:id/start, /end and /copy: start one made ready, end one running, run one again. */
  step(id: string, step: 'start' | 'end' | 'copy'): Promise<Offer> {
    return this.api.post<Offer>(`/offers/${encodeURIComponent(id)}/${step}`, {});
  }

  /** DELETE /offers/:id: one not running. */
  remove(id: string): Promise<unknown> {
    return this.api.delete(`/offers/${encodeURIComponent(id)}`);
  }
}
