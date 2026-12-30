import type { ShopLinkChangeKind, ShopLinkChanger } from '@lytronix/db';

// One definition each, the schema's (SHOP-LINK-CHANGE-DESIGN §8): a change or a take-back, by the owner or an operator.
export type { ShopLinkChangeKind, ShopLinkChanger };

/** Who asks for a change: the shop's owner (their subscriber), or an operator with a reason (SLC-1, SLC-16). */
export type ShopLinkActor =
  | { kind: 'owner'; subscriberId: string | null; ip: string | null }
  | { kind: 'operator'; operatorId: string; reason: string; ip: string | null };
