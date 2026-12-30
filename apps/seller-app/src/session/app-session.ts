import * as SecureStore from 'expo-secure-store';
import { ApiClient } from '@lytronix/api-client';
import { API_BASE } from '../config';
import { currentLanguage } from '../i18n';

const CSRF_KEY = 'lytro.csrf';
const SHOP_KEY = 'lytro.shop';

/**
 * What `/me` answers that the app reads (TEN-31's shops, SA-16's lowest version). `tenant` is the shop the SHOP header
 * named, by its link now: a link kept from before a change (SHOP-LINK-CHANGE-DESIGN) still names the shop while it works.
 */
export interface Me {
  shops: { slug: string; shopName: string; role: 'owner' | 'staff' }[];
  sellerApp?: { minVersion: string | null } | null;
  tenant?: { slug: string } | null;
}

/** A sign-in answer (API-CONTRACT §2): the session's anti-CSRF token and where the person goes next. */
export interface SignedIn {
  csrfToken: string;
  next: 'dashboard' | 'create-shop' | 'verify-phone' | 'set-password' | 'renewal' | 'unavailable';
}

/**
 * SELLER-APP-PLAN SA-6, SA-7: the app signs in through the dashboard's own routes. The session cookie lives in the
 * app's cookie store, which Android shares with the web view; the anti-CSRF token from the sign-in answer is kept in
 * Android's encrypted storage and sent on every change, as the dashboard sends it. Sessions last as long as the web's.
 */
export class AppSession {
  private csrf: string | null = null;
  private shop: string | null = null;
  readonly api = new ApiClient({
    baseUrl: API_BASE,
    getCsrfToken: () => this.csrf,
    getShop: () => this.shop,
    getLanguage: () => currentLanguage(),
  });

  /** Reads what the last run kept. */
  async load(): Promise<void> {
    this.csrf = await SecureStore.getItemAsync(CSRF_KEY);
    this.shop = await SecureStore.getItemAsync(SHOP_KEY);
  }

  get csrfToken(): string | null {
    return this.csrf;
  }

  get shopSlug(): string | null {
    return this.shop;
  }

  async signedIn(csrfToken: string): Promise<void> {
    this.csrf = csrfToken;
    await SecureStore.setItemAsync(CSRF_KEY, csrfToken);
  }

  /** A token the dashboard's page was given later (after a password change, say) replaces the kept one. */
  async tokenFromPage(csrfToken: string | null): Promise<void> {
    if (csrfToken === null || csrfToken === this.csrf) return;
    await this.signedIn(csrfToken);
  }

  async chooseShop(slug: string): Promise<void> {
    this.shop = slug;
    await SecureStore.setItemAsync(SHOP_KEY, slug);
  }

  /** Who is signed in, or null when the session is over (401). */
  async me(): Promise<Me | null> {
    try {
      return await this.api.get<Me>('/me');
    } catch (error) {
      if ((error as { status?: number }).status === 401) return null;
      throw error;
    }
  }

  /** Ends the session on the server too: its phone token goes with it (SA.1). */
  async signOut(): Promise<void> {
    try {
      await this.api.post('/auth/signout');
    } catch {
      // Signed out already, or offline: forgetting the session here is what matters.
    }
    await this.forget();
  }

  async forget(): Promise<void> {
    this.csrf = null;
    this.shop = null;
    await SecureStore.deleteItemAsync(CSRF_KEY);
    await SecureStore.deleteItemAsync(SHOP_KEY);
  }
}

export const session = new AppSession();
