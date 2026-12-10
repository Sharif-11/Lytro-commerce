import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  AuditAction,
  AuditResult,
  SignInMethod,
  type SetupSessionEnding,
} from '@lytronix/validators';
import type { Transaction } from '@lytronix/db';
import { originAllowed, originRequired, sessionCookieName } from '../../../common/cookies';
import { DAY_MS } from '../../../common/time';
import { SESSION_SETTINGS, SESSION_STORE, SIGNUP_SETTINGS } from '../tokens';
import { SignInAudit } from './sign-in-audit';
import type { SessionRecord, SessionStore } from '../ports/session-store';
import type { SignupSettings } from '../ports/signup-settings';
import type { OpenedSession, SessionContext, SessionSettings } from '../types/session';

// D1, SEC-07, SEC-14: server-side sessions. The cookie carries a random token; only its SHA-256 is stored.
export const SESSION_COOKIE = 'lytronix_session';
export const SESSION_TTL_MS = 7 * DAY_MS;
// OPERATOR-CREATED-SHOPS-PLAN CS-3: a Lytro setup session rides its own cookie, never the seller's, so opening setup mode
// on a browser never replaces a person's own session there, and leaving it brings that one back.
export const SETUP_COOKIE = 'lytronix_setup';

@Injectable()
export class SessionService {
  constructor(
    @Inject(SESSION_STORE) private readonly store: SessionStore,
    @Inject(SIGNUP_SETTINGS) private readonly clock: SignupSettings,
    @Inject(SESSION_SETTINGS) private readonly settings: SessionSettings,
    @Inject(SignInAudit) private readonly signInAudit: SignInAudit,
  ) {}

  /** ADM-04, D8-5: signs the account out everywhere, in the caller's transaction. */
  revokeEverySession(tx: Transaction, subscriberId: string, at: Date): Promise<void> {
    return this.store.revokeAllForSubscriber(tx, subscriberId, at);
  }

  /**
   * SELLER-APP-DESIGN F-36 (the owner, 2026-12-10): ends every other live session of the account, in the caller's unit of
   * work, as a password change does (AUTH-20); the phones they held hear nothing more. How many ended.
   */
  endOthers(tx: Transaction, session: SessionRecord): Promise<number> {
    return this.store.revokeOthers(tx, session.subscriberId, session.id, this.clock.now());
  }

  /** ADM-03, D8-27: when each account last signed in to the shop, by its subscriber id. */
  async lastSignInsOf(tenantId: string): Promise<Map<string, Date>> {
    const rows = await this.store.lastSignInsOf(tenantId);
    return new Map(rows.map((row) => [row.subscriberId, row.at]));
  }

  /** TEN-29: the cookie's name, `__Host-` prefixed wherever cookies are Secure. */
  get cookieName(): string {
    return sessionCookieName(SESSION_COOKIE, this.settings.secureCookies);
  }

  /** CS-3: the setup session cookie's name. */
  get setupCookieName(): string {
    return sessionCookieName(SETUP_COOKIE, this.settings.secureCookies);
  }

  /**
   * CS-3: opens a Lytro setup session in a shop Lytro created, in the caller's unit of work: it acts as the shop's owner,
   * names the operator, and lasts `ttlMs` (SETUP_SESSION_HOURS) at most.
   */
  async openSetup(
    tx: Transaction,
    values: {
      subscriberId: string;
      tenantId: string;
      operatorId: string;
      ttlMs: number;
      context: SessionContext;
    },
  ): Promise<OpenedSession> {
    const token = randomBytes(32).toString('base64url');
    const csrfToken = randomBytes(32).toString('base64url');
    await this.store.insert(tx, {
      tokenHash: this.digest(token),
      csrfHash: this.digest(csrfToken),
      subscriberId: values.subscriberId,
      tenantId: values.tenantId,
      userId: null,
      mustSetPassword: false,
      signInMethod: SignInMethod.Password,
      expiresAt: new Date(this.clock.now().getTime() + values.ttlMs),
      userAgent: values.context.userAgent,
      ip: values.context.ip,
      setupOperatorId: values.operatorId,
    });
    const maxAge = Math.floor(values.ttlMs / 1000);
    return {
      cookie: `${this.setupCookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${String(maxAge)}${this.secureSuffix()}`,
      csrfToken,
    };
  }

  /** CS-3: ends the setup session on this browser (the bar's "বের হন"); no sign-out is logged for anyone. */
  async endSetup(session: SessionRecord): Promise<void> {
    await this.store.revoke(session.id, this.clock.now());
  }

  clearSetupCookie(): string {
    return `${this.setupCookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${this.secureSuffix()}`;
  }

  /** TEN-29: whether a state-changing request may come from this Origin. */
  originAllowed(origin: string | undefined): boolean {
    return originAllowed(origin, this.settings.origin);
  }

  /** ONBOARDING-FLOW-DESIGN §7.7: whether a request carries the dashboard's own Origin (a hand-off redeems only so). */
  originIsDashboard(origin: string | undefined): boolean {
    return originRequired(origin, this.settings.origin);
  }

  /** Creates a session in the caller's unit of work and returns the cookie value and CSRF token to send back. */
  async open(
    tx: Transaction,
    values: {
      subscriberId: string;
      tenantId: string | null;
      // The staff user this session belongs to, for a session opened on a shop host by staff (null for the owner).
      userId?: string | null;
      mustSetPassword: boolean;
      signInMethod: SignInMethod;
      context: SessionContext;
    },
  ): Promise<OpenedSession> {
    const token = randomBytes(32).toString('base64url');
    const csrfToken = randomBytes(32).toString('base64url');
    await this.store.insert(tx, {
      tokenHash: this.digest(token),
      csrfHash: this.digest(csrfToken),
      subscriberId: values.subscriberId,
      tenantId: values.tenantId,
      userId: values.userId ?? null,
      mustSetPassword: values.mustSetPassword,
      signInMethod: values.signInMethod,
      expiresAt: new Date(this.clock.now().getTime() + SESSION_TTL_MS),
      userAgent: values.context.userAgent,
      ip: values.context.ip,
    });
    return { cookie: this.cookieFor(token), csrfToken };
  }

  /** The live session named by the request's cookie, or null. Expired and revoked sessions do not resolve. */
  async resolve(cookieHeader: string | undefined): Promise<SessionRecord | null> {
    // CS-3: a live setup session wins on the browser that opened it; one that ended leaves the person's own session.
    const setupToken = this.readToken(cookieHeader, this.setupCookieName);
    if (setupToken !== null) {
      const setup = await this.store.findActive(this.digest(setupToken), this.clock.now());
      if (setup !== null && setup.setupOperatorId !== null) return setup;
    }
    const token = this.readToken(cookieHeader, this.cookieName);
    if (token === null) return null;
    const session = await this.store.findActive(this.digest(token), this.clock.now());
    return session !== null && session.setupOperatorId === null ? session : null;
  }

  /**
   * CS-6 (small-fixes batch 4): when no session resolves but the browser still holds a Lytro setup cookie, why that
   * setup session ended: the seller's first sign-in revoked it, or its hours ran out. Null when there is none.
   */
  async endedSetup(cookieHeader: string | undefined): Promise<SetupSessionEnding | null> {
    const setupToken = this.readToken(cookieHeader, this.setupCookieName);
    if (setupToken === null) return null;
    const setup = await this.store.findAny(this.digest(setupToken));
    if (setup === null || setup.setupOperatorId === null) return null;
    if (setup.revokedAt !== null) return 'seller_signed_in';
    return setup.expiresAt.getTime() <= this.clock.now().getTime() ? 'expired' : null;
  }

  async revoke(session: SessionRecord): Promise<void> {
    await this.store.revoke(session.id, this.clock.now());
    await this.signInAudit.log(
      session.tenantId,
      session.userId,
      AuditAction.SignOut,
      AuditResult.Success,
      undefined,
      session.ip,
    );
  }

  attachTenant(tx: Transaction, sessionId: string, tenantId: string): Promise<void> {
    return this.store.attachTenant(tx, sessionId, tenantId);
  }

  /** After a password is set: the session may use the dashboard, and every other session ends (AUTH-20). */
  /** Clears the forced-change block on one session only. A staff member's other sessions are not touched. */
  clearMustSetPassword(tx: Transaction, session: SessionRecord): Promise<void> {
    return this.store.clearMustSetPassword(tx, session.id);
  }

  async completePasswordChange(tx: Transaction, session: SessionRecord): Promise<void> {
    const now = this.clock.now();
    await this.store.clearMustSetPassword(tx, session.id);
    await this.store.revokeOthers(tx, session.subscriberId, session.id, now);
  }

  /** True when the header value is the CSRF token the session was issued with (SEC-14). Compared in constant time. */
  csrfMatches(session: SessionRecord, received: string | undefined): boolean {
    if (received === undefined) return false;
    const a = Buffer.from(this.digest(received));
    const b = Buffer.from(session.csrfHash);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  clearCookie(): string {
    return `${this.cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${this.secureSuffix()}`;
  }

  private cookieFor(token: string): string {
    const maxAge = Math.floor(SESSION_TTL_MS / 1000);
    return `${this.cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${String(maxAge)}${this.secureSuffix()}`;
  }

  private secureSuffix(): string {
    return this.settings.secureCookies ? '; Secure' : '';
  }

  private readToken(cookieHeader: string | undefined, cookieName: string): string | null {
    if (!cookieHeader) return null;
    for (const part of cookieHeader.split(';')) {
      const [name, ...rest] = part.trim().split('=');
      if (name === cookieName && rest.length > 0) return rest.join('=');
    }
    return null;
  }

  private digest(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }
}
