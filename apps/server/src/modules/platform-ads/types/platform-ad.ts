import type { MetaVisit } from '../../shared/meta-conversions/ports/meta-conversions';

/**
 * MKT-02 (the owner, 2026-11-24): Lytro's own events for its Meta pixel, by the names Meta's events go by.
 * `ShopActivated` is Lytro's own custom event: a new shop's first order, the one to optimise ads on. `ShopReady` (the
 * owner, 2026-12-01, MORE-ORDERS-PLAN) is another of Lytro's own: the shop's first product a shopper can order, the step
 * between a sign-up and a first order.
 */
export enum PlatformAdEvent {
  Lead = 'Lead',
  CompleteRegistration = 'CompleteRegistration',
  ShopReady = 'ShopReady',
  ShopActivated = 'ShopActivated',
  Subscribe = 'Subscribe',
}

/** MKT-03: the request an event happened in, which is how Meta matches it to an ad click (one shape, shared). */
export type AdVisit = MetaVisit;

/**
 * MKT-02, MKT-03: one event queued for Meta. Identifiers are hashed before they are queued, so no phone number waits
 * in the queue's tables. A shop's later events (activation, first plan) carry only the shop; the sender reads the
 * owner's phone as it sends.
 */
export interface PlatformAdJob {
  event: PlatformAdEvent;
  eventId: string;
  /** Unix seconds, as Meta takes it. */
  eventTime: number;
  tenantId: string | null;
  hashedPhone: string | null;
  /** TENANT-DASHBOARD-DESIGN §7.35: the owner's hashed email, only when a shop's owner signed up with no phone. */
  hashedEmail?: string | null;
  hashedExternalId: string | null;
  visit: AdVisit | null;
  /** Subscribe's amount, in taka. */
  value: string | null;
}
