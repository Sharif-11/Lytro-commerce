import type { ApiClient } from '@lytronix/api-client';
import type { CourierKey } from '../hub/model';
import type {
  ConnectBody,
  CourierAdapter,
  CourierConnected,
  CourierConnection,
  MessageAddress,
  NewPickupStore,
  PickupStore,
  PickupStoreAdded,
  StorePlace,
} from './model';

/**
 * The calls the dashboard's Settings › Couriers makes (apps/dashboard/src/api/couriers.ts), through the app's session.
 * Connecting is couriers:manage; whoever may book (orders:manage) sees which couriers are connected, never their keys.
 * A courier's keys only ever travel in a request's body; nothing here keeps or logs them.
 */
export class CouriersApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /couriers/adapters (CRR-01). */
  adapters(): Promise<CourierAdapter[]> {
    return this.api
      .get<{ adapters: CourierAdapter[] }>('/couriers/adapters')
      .then((found) => found.adapters);
  }

  /** GET /couriers/connections (CRR-03): the default among them. */
  connections(): Promise<CourierConnection[]> {
    return this.api
      .get<{ connections: CourierConnection[] }>('/couriers/connections')
      .then((found) => found.connections);
  }

  /**
   * POST /couriers/connections (CRR-02, CRR-03): connect, replace keys (a blank field keeps what is saved) or, for
   * Pathao, log in again. The courier checks the keys once and makes no parcel; it answers with the address to paste.
   */
  connect(body: ConnectBody): Promise<CourierConnected> {
    return this.api.post<CourierConnected>('/couriers/connections', body);
  }

  /** DELETE /couriers/connections/:key (CRR-20): its keys and address go; past parcels keep their record. */
  disconnect(key: CourierKey): Promise<unknown> {
    return this.api.delete(`/couriers/connections/${key}`);
  }

  /** GET /couriers/connections/:key/address: what to paste into the courier's panel, shown again at any time. */
  address(key: CourierKey): Promise<MessageAddress> {
    return this.api.get<MessageAddress>(`/couriers/connections/${key}/address`);
  }

  /** POST /couriers/connections/:key/address: a new address and token; the old pair stops at once. */
  newAddress(key: CourierKey): Promise<MessageAddress> {
    return this.api.post<MessageAddress>(`/couriers/connections/${key}/address`);
  }

  /** GET /couriers/connections/:key/stores (Slice 6.3): the courier's stores, and which one parcels leave from. */
  stores(key: CourierKey): Promise<{ stores: PickupStore[]; chosenId: string | null }> {
    return this.api.get(`/couriers/connections/${key}/stores`);
  }

  /** GET /couriers/connections/:key/store-places: the courier's cities; a city's zones; a zone's areas. */
  storePlaces(
    key: CourierKey,
    which: { cityId?: string | null; zoneId?: string | null },
  ): Promise<StorePlace[]> {
    const query = new URLSearchParams();
    if (which.zoneId) query.set('zoneId', which.zoneId);
    else if (which.cityId) query.set('cityId', which.cityId);
    const suffix = query.toString() === '' ? '' : `?${query.toString()}`;
    return this.api
      .get<{ places: StorePlace[] }>(`/couriers/connections/${key}/store-places${suffix}`)
      .then((found) => found.places);
  }

  /** POST /couriers/connections/:key/stores: a new pickup store, made in the courier's account. */
  addStore(key: CourierKey, store: NewPickupStore): Promise<PickupStoreAdded> {
    return this.api.post<PickupStoreAdded>(`/couriers/connections/${key}/stores`, store);
  }

  /** PUT /couriers/connections/:key/store: the one store this courier's parcels leave from. */
  setStore(key: CourierKey, storeId: string): Promise<CourierConnection> {
    return this.api.put<CourierConnection>(`/couriers/connections/${key}/store`, { storeId });
  }

  /** PUT /couriers/connections/:key/default (CRR-05): the courier booking starts from. */
  setDefault(key: CourierKey): Promise<CourierConnection> {
    return this.api.put<CourierConnection>(`/couriers/connections/${key}/default`);
  }
}
