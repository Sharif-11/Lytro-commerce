import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  AuditAction,
  AuditResult,
  HAND_OFF_TTL_SECONDS,
  SignInMethod,
  type HandOffLink,
  type HandOffTarget,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { HOUR_MS, MINUTE_MS, SECOND_MS } from '../../../common/time';
import type { LimitStore } from '../../shared/limits/ports/limit-store';
import { LIMIT_STORE } from '../../shared/limits/tokens';
import { HostClassifier } from '../../tenancy/services/host-classifier';
import type { HandOffStore } from '../ports/hand-off-store';
import type { SessionRecord, SessionStore } from '../ports/session-store';
import type { SignupGateway } from '../ports/signup-gateway';
import type { SignupSettings } from '../ports/signup-settings';
import { HAND_OFF_STORE, SESSION_STORE, SIGNUP_GATEWAY, SIGNUP_SETTINGS } from '../tokens';
import type { SessionContext } from '../types/session';
import { SessionService } from './session.service';
import { ShopMemberships } from './shop-memberships';
import { SignInAudit } from './sign-in-audit';

// §7.7: a person asks for a few links an hour at most (each tap of Chrome-এ খুলুন is one); far past real use.
const LINKS_PER_HOUR = 5;
// §7.7: Chrome's trades from one address, in ten minutes: a whole shop's staff behind one mobile network's address.
const TRADES_PER_ADDRESS = 30;
const TRADES_WINDOW_MS = 10 * MINUTE_MS;

/** A hand-off traded for its session: the cookie and token to send back, and where Chrome lands. */
export interface HandedOff {
  cookie: string;
  csrfToken: string;
  tenantId: string;
  slug: string;
  to: HandOffTarget;
}

/** The shop and person a link is asked for: the session as the dashboard guard narrowed it to the named shop. */
export interface HandOffAsker {
  /** The session exactly as it was signed in. */
  signedIn: SessionRecord;
  tenantId: string;
  slug: string;
  userId: string | null;
}

/**
 * ONBOARDING-FLOW-DESIGN §7.7 (the owner, 2026-12-02): the signed-in hand-off. Facebook's, Messenger's and Instagram's
 * own browsers keep their own sign-in, so Chrome opened from them starts signed out; a seller who skipped the password
 * would be stuck. A signed-in person asks for a link (`issue`); Chrome, opened on it, trades it once for a session of
 * its own (`redeem`), and the in-app browser's session stays. The link is good once, for two minutes, for that person
 * in that shop, and only while the session that asked for it lasts and the person still belongs there. Every refusal is
 * the same answer -- sign in -- never a word on why.
 */
@Injectable()
export class SignInHandOff {
  constructor(
    @Inject(HAND_OFF_STORE) private readonly grants: HandOffStore,
    @Inject(SESSION_STORE) private readonly sessionRows: Pick<SessionStore, 'findActiveById'>,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(ShopMemberships) private readonly memberships: ShopMemberships,
    @Inject(SignInAudit) private readonly audit: SignInAudit,
    @Inject(LIMIT_STORE) private readonly limits: LimitStore,
    @Inject(HostClassifier) private readonly hosts: HostClassifier,
    @Inject(SIGNUP_GATEWAY) private readonly gateway: Pick<SignupGateway, 'run'>,
    @Inject(SIGNUP_SETTINGS) private readonly clock: Pick<SignupSettings, 'now'>,
  ) {}

  /** POST /hand-off: a one-time link for the signed-in person, in the shop the request names. */
  async issue(asker: HandOffAsker, to: HandOffTarget): Promise<HandOffLink> {
    const now = this.clock.now();
    const verdict = await this.limits.take(
      `hand-off:${asker.signedIn.subscriberId}`,
      LINKS_PER_HOUR,
      HOUR_MS,
      now,
    );
    if (!verdict.allowed) {
      throw new ApiError(
        'rate_limited',
        'TooManyRequests',
        {},
        Math.ceil(verdict.resetMs / SECOND_MS),
      );
    }
    const token = randomBytes(32).toString('base64url');
    await this.grants.put(
      this.keyOf(token),
      {
        sessionId: asker.signedIn.id,
        subscriberId: asker.signedIn.subscriberId,
        tenantId: asker.tenantId,
        slug: asker.slug,
        userId: asker.userId,
        to,
      },
      HAND_OFF_TTL_SECONDS * SECOND_MS,
    );
    return { token, expiresInSeconds: HAND_OFF_TTL_SECONDS };
  }

  /**
   * POST /auth/hand-off: Chrome's trade, from the dashboard's own page on the platform's own host only. A token used, too
   * old, made up, or whose session or place in the shop has ended opens nothing.
   */
  async redeem(
    token: string,
    request: { origin: string | undefined; host: string | undefined },
    context: SessionContext,
  ): Promise<HandedOff> {
    if (
      !this.sessions.originIsDashboard(request.origin) ||
      this.hosts.classify(request.host).kind !== 'platform'
    ) {
      throw this.refused();
    }
    const now = this.clock.now();
    const verdict = await this.limits.take(
      `hand-off-trade:${context.ip ?? 'unknown'}`,
      TRADES_PER_ADDRESS,
      TRADES_WINDOW_MS,
      now,
    );
    if (!verdict.allowed) {
      throw new ApiError(
        'rate_limited',
        'TooManyRequests',
        {},
        Math.ceil(verdict.resetMs / SECOND_MS),
      );
    }
    const grant = await this.grants.take(this.keyOf(token));
    if (grant === null) throw this.refused();
    const asker = await this.sessionRows.findActiveById(grant.sessionId, now);
    if (
      asker === null ||
      asker.subscriberId !== grant.subscriberId ||
      asker.setupOperatorId !== null
    ) {
      throw this.refused();
    }
    const membership = await this.memberships.ofSlug(asker, grant.slug);
    if (
      membership === null ||
      membership.tenant.id !== grant.tenantId ||
      membership.userId !== grant.userId
    ) {
      throw this.refused();
    }
    const opened = await this.gateway.run((tx) =>
      this.sessions.open(tx, {
        subscriberId: grant.subscriberId,
        tenantId: grant.tenantId,
        userId: grant.userId,
        mustSetPassword: false,
        signInMethod: SignInMethod.HandOff,
        context,
      }),
    );
    await this.audit.log(
      grant.tenantId,
      grant.userId,
      AuditAction.SignIn,
      AuditResult.Success,
      { method: SignInMethod.HandOff },
      context.ip,
    );
    return {
      cookie: opened.cookie,
      csrfToken: opened.csrfToken,
      tenantId: grant.tenantId,
      slug: grant.slug,
      to: grant.to,
    };
  }

  /** The one answer to every refusal: sign in, as any page without a session says. */
  private refused(): ApiError {
    return new ApiError('unauthenticated', 'SignInToContinue', {});
  }

  /** The grant is kept under the token's hash: a store read never yields a working link. */
  private keyOf(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
