import type { CourierKey } from '../hub/model';

/**
 * E1 (F-08, F-09 and the web's settings/couriers/$courierKey): the couriers' settings as the dashboard reads them
 * (apps/dashboard/src/types/couriers.ts). Times are ISO strings. Every courier is shown by its name, never a logo.
 */

/** GET /couriers/adapters (CRR-01): a courier the shop may connect, and what it asks for and does. */
export interface CourierAdapter {
  key: CourierKey;
  name: string;
  credentialFields: string[];
  needsArea: boolean;
  needsThana: boolean;
  /** Its bookings leave from one store, chosen for the connection (Slice 6.3). */
  hasStores: boolean;
  /** A new pickup store can be made in it from Lytro (the owner, 2026-11-19). */
  addsStores: boolean;
  hasPlaces: boolean;
  takesWeight: boolean;
  canCancel: boolean;
  /** CRR-23: being retired; listed only for a shop already connected to it. */
  retiring: boolean;
}

/** CRR-02, D6-3: how a connection's messages stand. */
export type MessagesState = 'none_yet' | 'arriving' | 'token_missing';

/** GET /couriers/connections (CRR-03): a connection as anyone sees it, never its keys. */
export interface CourierConnection {
  courierKey: CourierKey;
  name: string;
  isDefault: boolean;
  hasCredentials: boolean;
  /** A refused Pathao login is `login_refused` (Slice 6.3). */
  state: 'active' | 'login_refused';
  connectedAt: string;
  messages: MessagesState;
  lastMessageAt: string | null;
  /** CRR-15: the night check found news no message brought; null once a message has come since. */
  messagesMissedAt: string | null;
  pickupStore: { id: string; name: string } | null;
  retiring: boolean;
  suggestedKey: CourierKey | null;
  /** Slice 6.6: when the shop was told its retiring was undone; kept for 7 days. */
  backSince: string | null;
  asksByOrderNumber: boolean;
}

/** What to paste into the courier's panel: Lytro's own address and token (CRR-02). */
export interface MessageAddress {
  address: string;
  token: string;
}

/** POST /couriers/connections: the connection, and the address to paste. */
export type CourierConnected = CourierConnection & { message: MessageAddress };

/** GET /couriers/connections/:key/stores (Slice 6.3). */
export interface PickupStore {
  id: string;
  name: string;
  address: string | null;
  active: boolean;
}

/** GET /couriers/connections/:key/store-places: a city, zone or area, as the courier names it. */
export interface StorePlace {
  id: string;
  name: string;
}

/** POST /couriers/connections/:key/stores: what a new pickup store needs, as the courier takes one. */
export interface NewPickupStore {
  storeName: string;
  contactName: string;
  contactNumber: string;
  storeAddress: string;
  cityId: string;
  zoneId: string;
  areaId: string;
  /** Bookings leave from it once the courier has it switched on. */
  use: boolean;
}

/** POST /couriers/connections/:key/stores's answer: the stores now, which is chosen, and the one just made. */
export interface PickupStoreAdded {
  stores: PickupStore[];
  chosenId: string | null;
  addedId: string | null;
}

/** POST /couriers/connections (CRR-02): the courier's own fields, only ever in a request's body. */
export interface ConnectBody {
  courierKey: CourierKey;
  credentials: Record<string, string>;
}
