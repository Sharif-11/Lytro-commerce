import { isNewOrdersPushTag } from '@lytronix/validators/common';

/**
 * The live orders (the owner, 2026-12-13, C-11e and C-11g). While the app is closed, a shop's new orders are one Android
 * notice, replaced as each arrives (PushSender, tag `new-orders:<shop>`), and opening the app clears it. While the app is
 * open, Home's stack takes the new order on top with the new-order channel's sound: heard on the live connection first
 * (ShopLive, which rings itself), else by the push, which then rings in its place. Android shows no banner then and keeps
 * nothing in its list: the stack is where the order is.
 */

/** Whether a push is a shop's new-orders notice, by its tag (fcm-push.provider.ts `data.tag`). */
export function isNewOrdersPush(data: unknown): boolean {
  if (typeof data !== 'object' || data === null) return false;
  return isNewOrdersPushTag((data as { tag?: unknown }).tag);
}

/** How a new-order push shows while the app is open: only its sound, and that only when the live connection didn't ring. */
export function newOrderAlertLook(live: boolean): {
  shouldPlaySound: boolean;
  shouldSetBadge: boolean;
  shouldShowBanner: boolean;
  shouldShowList: boolean;
} {
  return {
    shouldPlaySound: !live,
    shouldSetBadge: false,
    shouldShowBanner: false,
    shouldShowList: false,
  };
}

/** The app's own ring for an order heard live: a local alert on the new-order channel that only sounds. */
export const NEW_ORDER_RING = 'new-order-ring';

export function isNewOrderRing(data: unknown): boolean {
  if (typeof data !== 'object' || data === null) return false;
  return (data as { ring?: unknown }).ring === NEW_ORDER_RING;
}

const FOREIGN = /^expo-notifications:\/\/foreign_notifications\?(.*)$/;

/**
 * Which of the phone's shown notifications are new-orders notices, by their identifiers: one shown while the app was
 * open is named by its push's tag; one Android showed while it was closed is expo's `foreign_notifications` link, which
 * carries the tag.
 */
export function newOrdersNoticeIds(identifiers: readonly string[]): string[] {
  return identifiers.filter((identifier) => {
    const foreign = FOREIGN.exec(identifier);
    const tag = foreign ? new URLSearchParams(foreign[1]).get('tag') : identifier;
    return isNewOrdersPushTag(tag);
  });
}

type Listener = (at: number) => void;

/** Whether the live connection is open now (so it rang already), and who hears of a new-order push while the app is open. */
export class NewOrderAlerts {
  live = false;
  private readonly listeners = new Set<Listener>();

  listen(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  arrived(at: number): void {
    for (const listener of [...this.listeners]) listener(at);
  }
}

export const newOrderAlerts = new NewOrderAlerts();
