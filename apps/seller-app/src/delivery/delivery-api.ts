import type { ApiClient } from '@lytronix/api-client';
import type {
  AreasInput,
  DeliverySettings,
  Locations,
  NewZone,
  ResolvedZone,
  ZoneChange,
} from './model';

/**
 * Delivery's calls (E1: F-28), each the one the dashboard makes (apps/dashboard/src/api/delivery.ts). Reading needs
 * products:read, changing settings:manage. Every zone write answers with the settings as they now are.
 */
export class DeliveryApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /locations (CUS-08): the city areas and the zillas with their thanas. */
  locations(): Promise<Locations> {
    return this.api.get<Locations>('/locations');
  }

  /** GET /delivery-zones (DLV-05). */
  settings(): Promise<DeliverySettings> {
    return this.api.get<DeliverySettings>('/delivery-zones');
  }

  /** PUT /delivery-zones/home-area (DLV-01): the two fixed zones follow it, unless the shop named them. */
  setHomeArea(areas: AreasInput): Promise<DeliverySettings> {
    return this.api.put<DeliverySettings>('/delivery-zones/home-area', { areas });
  }

  /** POST /delivery-zones (DLV-01): one more zone, up to the most there may be. */
  createZone(body: NewZone): Promise<DeliverySettings> {
    return this.api.post<DeliverySettings>('/delivery-zones', body);
  }

  /** PATCH /delivery-zones/:id (DLV-01, DLV-04, DLV-06): renamed, re-priced, or no delivery. */
  updateZone(id: string, body: ZoneChange): Promise<DeliverySettings> {
    return this.api.patch<DeliverySettings>(`/delivery-zones/${encodeURIComponent(id)}`, body);
  }

  /** PUT /delivery-zones/:id/areas (DLV-01, DLV-02): one of the shop's own zones' areas, all at once. */
  setZoneAreas(id: string, areas: AreasInput): Promise<DeliverySettings> {
    return this.api.put<DeliverySettings>(`/delivery-zones/${encodeURIComponent(id)}/areas`, {
      areas,
    });
  }

  /** DELETE /delivery-zones/:id (DLV-01, DLV-07): refused while a product's delivery limit names it. */
  deleteZone(id: string): Promise<DeliverySettings> {
    return this.api.delete<DeliverySettings>(`/delivery-zones/${encodeURIComponent(id)}`);
  }

  /** PATCH /shop-settings (RAT-14): the extra charge per kg. */
  setChargePerKg(extraDeliveryChargePerKg: number): Promise<unknown> {
    return this.api.patch<unknown>('/shop-settings', { extraDeliveryChargePerKg });
  }

  /** GET /delivery-zones/resolve (DLV-02, Check an address): the zone a thana falls in, and why. */
  resolve(locationId: number): Promise<ResolvedZone> {
    return this.api.get<ResolvedZone>(`/delivery-zones/resolve?locationId=${String(locationId)}`);
  }

  /** POST /products/:id/restore: an archived product that still holds a zone comes back (DLV-07's sheet). */
  restoreProduct(id: string): Promise<unknown> {
    return this.api.post<unknown>(`/products/${encodeURIComponent(id)}/restore`);
  }
}
