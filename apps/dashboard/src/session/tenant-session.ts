import { ApiClient, CsrfTokenStore } from '@lytronix/api-client';
import type { MeResponse } from '../types/me';
import { shopOfPath } from './shop-of-path';

// The CSRF token is only ever sent once, in a sign-in response body (SEC-14); only its hash is stored
// server-side. A copy every tab and the installed app share (CsrfTokenStore, 2026-11-23) lets a reload, a second tab or
// a link opened from an SMS work without a fresh sign-in, for as long as the session cookie (7 days) lasts.
const CSRF_STORAGE_KEY = 'lytro.tenant.csrf';
// OPERATOR-CREATED-SHOPS-PLAN CS-3: a Lytro setup session keeps its own token beside a person's own, so opening setup
// mode on a browser never replaces that person's sign-in, and leaving it brings theirs back.
const SETUP_CSRF_STORAGE_KEY = 'lytro.tenant.setup.csrf';

/**
 * Holds the tenant session's CSRF token and the last `/me` result, and the auth-init gate every protected
 * screen waits on. One instance for the whole app (main.tsx); tests construct their own. Another tab's sign-in hands
 * this one its new token; its sign-out sends this one to sign-in.
 */
export class TenantSession {
  readonly client: ApiClient;
  private csrfToken: string | null;
  private me: MeResponse | null = null;
  private readonly ready: Promise<void>;
  private resolveReady!: () => void;

  private signedOutElsewhere: () => void = () => undefined;

  private setupToken: string | null;

  /** TEN-31: the shop the last /me named (the page's), so the shell knows its answer is about this page's shop. */
  private meAskedFor: string | null = null;

  constructor(
    baseUrl = '/api/v1',
    private readonly tokens = new CsrfTokenStore(CSRF_STORAGE_KEY),
    private readonly setupTokens = new CsrfTokenStore(SETUP_CSRF_STORAGE_KEY),
  ) {
    this.csrfToken = tokens.read();
    this.setupToken = setupTokens.read();
    setupTokens.watch((token) => {
      this.setupToken = token;
    });
    tokens.watch((token) => {
      const wasSignedIn = this.csrfToken !== null;
      this.csrfToken = token;
      if (token === null) this.me = null;
      if (token === null && wasSignedIn) this.signedOutElsewhere();
    });
    this.client = new ApiClient({
      baseUrl,
      getCsrfToken: () => this.setupToken ?? this.csrfToken,
      // TEN-31: every call from a shop's page names that shop; the server checks the person belongs to it.
      getShop: () => shopOfPath(window.location.pathname),
      // I18N-01, NTC-15: the server's words (the bell, Lytro's notices, every message) come in the language the page
      // shows, which the language setup keeps on <html lang>, not the browser's own.
      getLanguage: () => document.documentElement.lang || null,
    });
    this.ready = new Promise((resolve) => {
      this.resolveReady = resolve;
    });
  }

  /**
   * Call once at boot. Resolves `whenReady` either way: a failed check must never hang a public page. On the
   * OAuth callback page this races the OAuth exchange itself, so a late 401 must not clobber a session set
   * in the meantime; hence the token snapshot-and-compare instead of an unconditional clear().
   */
  async init(): Promise<void> {
    const csrfAtStart = this.csrfToken;
    try {
      this.me = await this.client.get<MeResponse>('/me');
      // CS-6: a setup session that ended (the seller signed in, or it ran out) leaves the person's own session.
      if (this.setupToken !== null && !this.me.setup) this.leaveSetup();
    } catch {
      if (this.setupToken !== null) this.leaveSetup();
      if (this.csrfToken === csrfAtStart) this.clear();
    } finally {
      this.resolveReady();
    }
  }

  /** Awaited by route guards before deciding where a protected screen sends someone. */
  whenReady(): Promise<void> {
    return this.ready;
  }

  /** What this tab does once another tab has signed out, ending the cookie they share (main.tsx: back to sign-in). */
  whenSignedOutElsewhere(then: () => void): void {
    this.signedOutElsewhere = then;
  }

  /** Called after a successful sign-in/verify/OAuth response. */
  setSignedIn(csrfToken: string, me?: MeResponse): void {
    this.csrfToken = csrfToken;
    this.tokens.write(csrfToken);
    if (me) this.me = me;
  }

  /** CS-3: the console's one-time link opened a Lytro setup session on this browser. */
  enterSetup(csrfToken: string): void {
    this.setupToken = csrfToken;
    this.setupTokens.write(csrfToken);
    this.me = null;
  }

  /** CS-3: setup mode left or ended. */
  leaveSetup(): void {
    this.setupToken = null;
    this.setupTokens.clear();
    this.me = null;
  }

  getMe(): MeResponse | null {
    return this.me;
  }

  /** Fetches a fresh /me and caches it. A failure here is a query error, never a silent sign-out. */
  async refreshMe(): Promise<MeResponse> {
    const asked = shopOfPath(window.location.pathname);
    this.me = await this.client.get<MeResponse>('/me');
    this.meAskedFor = asked;
    return this.me;
  }

  /**
   * TEN-31, SLC-15: the shop the last fresh /me was asked about -- the page's slug then. When it is the page's slug and the
   * shop's own slug differs, the page was opened by an old link still working, and the shell moves to the shop's link.
   */
  shopMeAskedFor(): string | null {
    return this.meAskedFor;
  }

  /**
   * SLC-15: the /me held stands for this path's shop -- the page is about to follow the shop to its new link, so the shell
   * keeps it while the address moves.
   */
  meStandsFor(shop: string | null): void {
    this.meAskedFor = shop;
  }

  /** Whether a session was established: true right after sign-in, before any /me has run. */
  isSignedIn(): boolean {
    return this.csrfToken !== null || this.setupToken !== null;
  }

  clear(): void {
    this.csrfToken = null;
    this.me = null;
    this.tokens.clear();
  }
}

// One instance for the whole app; every tab's instance shares the one token.
export const tenantSession = new TenantSession();
