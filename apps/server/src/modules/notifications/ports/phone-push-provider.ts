import type { PushMessage, PushOptions, PushOutcome } from './push-provider';

/**
 * SELLER-APP-PLAN SA-8 (Slice SA.1): sends one push to the seller app on one phone, by the token Firebase gave it -- the
 * second push provider beside the browsers' (NTF-02). The same message, urgency and lifetime as a browser's push, and the
 * same answers: `gone` (Firebase no longer knows the token; it is deleted), `refused` (this push will never be taken as
 * it is), and a throw for a service that couldn't take it now.
 */
export interface PhonePushProvider {
  /** False while Lytro has no Firebase key: phones' tokens are still kept, and nothing is sent to them. */
  readonly enabled: boolean;
  send(token: string, message: PushMessage, options: PushOptions): Promise<PushOutcome>;
}
