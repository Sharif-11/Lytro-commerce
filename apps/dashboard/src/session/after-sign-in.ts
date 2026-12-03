import type { HandOffTarget } from '@lytronix/validators';

// ONBOARDING-FLOW-DESIGN §7.7: a hand-off link Chrome couldn't trade (used, too old, or refused) leads to the normal
// sign-in; the shop and the place the link was for are kept for that one trip, so after signing in the person lands
// there -- the tour's install step -- not on the shop's Home.
const STORAGE_KEY = 'lytro.after-sign-in';

export interface AfterSignIn {
  slug: string;
  to: HandOffTarget;
}

export class AfterSignInStore {
  constructor(private readonly storage: Storage | null = AfterSignInStore.sessionStorage()) {}

  remember(place: AfterSignIn): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(place));
    } catch {
      // Losing it only lands the person on their shop's Home instead.
    }
  }

  /** The place to land, once; null when there is none, or it isn't one this store keeps. */
  take(): AfterSignIn | null {
    try {
      const kept = this.storage?.getItem(STORAGE_KEY) ?? null;
      this.storage?.removeItem(STORAGE_KEY);
      if (kept === null) return null;
      const place = JSON.parse(kept) as Partial<AfterSignIn>;
      if (typeof place.slug !== 'string' || (place.to !== 'install' && place.to !== 'home')) {
        return null;
      }
      return { slug: place.slug, to: place.to };
    } catch {
      return null;
    }
  }

  private static sessionStorage(): Storage | null {
    try {
      return typeof sessionStorage === 'undefined' ? null : sessionStorage;
    } catch {
      return null;
    }
  }
}

export const afterSignIn = new AfterSignInStore();
