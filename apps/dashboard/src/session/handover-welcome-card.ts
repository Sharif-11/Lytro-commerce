const STORAGE_KEY = 'lytro.handover.welcome';

/** CS-8: Home says once, right after the seller's first sign-in, that the shop is theirs. */
class HandoverWelcomeCard {
  mark(slug: string): void {
    try {
      sessionStorage.setItem(STORAGE_KEY, slug);
    } catch {
      // Storage refused: Home simply opens without the card.
    }
  }

  take(slug: string): boolean {
    try {
      if (sessionStorage.getItem(STORAGE_KEY) !== slug) return false;
      return true;
    } catch {
      return false;
    }
  }

  clear(): void {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing kept.
    }
  }
}

export const handoverWelcomeCard = new HandoverWelcomeCard();
