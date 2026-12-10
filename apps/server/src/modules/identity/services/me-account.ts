import { Inject, Injectable } from '@nestjs/common';
import { AuditAction, AuditResult, IdentityKind } from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { HOUR_MS, SECOND_MS } from '../../../common/time';
import type { LimitStore } from '../../shared/limits/ports/limit-store';
import { LIMIT_STORE } from '../../shared/limits/tokens';
import { StaffService } from '../../staff/services/staff.service';
import type { TenantSummary } from '../../tenancy/types/tenant-summary';
import type { SessionRecord } from '../ports/session-store';
import type { SignupGateway } from '../ports/signup-gateway';
import type { SignupSettings } from '../ports/signup-settings';
import { SIGNUP_GATEWAY, SIGNUP_SETTINGS } from '../tokens';
import type { OauthAttached } from '../types/oauth';
import { GoogleAppSignIn } from './google-app-sign-in';
import { SessionService } from './session.service';
import { SignInAudit } from './sign-in-audit';

// Far past a person tapping, far short of a script: each a person's own, by their account (the hand-off's way).
const SIGN_OUTS_PER_HOUR = 10;
const RENAMES_PER_HOUR = 30;
const GOOGLE_LINKS_PER_HOUR = 10;

/** Who asks, as the dashboard guard narrowed the session to the shop the call names. */
export interface AccountAsker {
  /** The session as signed in: its own id and account. */
  signedIn: SessionRecord;
  /** The shop the call names, or null with no shop open; the person's row there (null for the owner). */
  tenant: TenantSummary | null;
  userId: string | null;
  ip: string | null;
}

/**
 * SELLER-APP-DESIGN F-36 and O-26 (the seller app's polish, owner 2026-12-10): the account's own housekeeping from the
 * app -- signing every other session out, the person's own name in the shop, and adding Google with the app's ID token.
 * Each is the person's own sign-in's (never a staff sign-in's, never Lytro's setup session's: the controller's guards),
 * held to a number an hour per account, and the sign-out and the adding written to the shop's activity log (AUD-01).
 */
@Injectable()
export class MeAccount {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(SIGNUP_GATEWAY) private readonly gateway: Pick<SignupGateway, 'run'>,
    @Inject(SIGNUP_SETTINGS) private readonly clock: Pick<SignupSettings, 'now'>,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(GoogleAppSignIn) private readonly google: GoogleAppSignIn,
    @Inject(SignInAudit) private readonly audit: SignInAudit,
    @Inject(LIMIT_STORE) private readonly limits: LimitStore,
  ) {}

  /** Every other session of the account ends (this one stays); how many did. */
  async signOutEverywhere(asker: AccountAsker): Promise<{ ended: number }> {
    await this.hold(`sign-out-everywhere:${asker.signedIn.subscriberId}`, SIGN_OUTS_PER_HOUR);
    const ended = await this.gateway.run((tx) => this.sessions.endOthers(tx, asker.signedIn));
    await this.audit.log(
      asker.tenant?.id ?? null,
      asker.userId,
      AuditAction.SignedOutEverywhere,
      AuditResult.Success,
      { ended },
      asker.ip,
    );
    return { ended };
  }

  /** The person's own name in the shop the call names; a shop is needed (the guard sees to it). */
  async rename(asker: AccountAsker, name: string): Promise<{ name: string }> {
    if (asker.tenant === null) throw new ApiError('not_found', 'ShopNotFound', {});
    await this.hold(`rename:${asker.signedIn.subscriberId}`, RENAMES_PER_HOUR);
    return { name: await this.staff.setOwnName(asker.tenant, asker.userId, name) };
  }

  /** A one-time nonce for adding Google to this account (404 while the app's Google sign-in is off). */
  async googleNonce(asker: AccountAsker): Promise<{ nonce: string }> {
    await this.hold(`google-link:${asker.signedIn.subscriberId}`, GOOGLE_LINKS_PER_HOUR);
    return this.google.issueNonce(asker.signedIn.subscriberId);
  }

  /** Adds the ID token's Google account to this account (AUTH-26's refusal when someone else holds it). */
  async linkGoogle(asker: AccountAsker, idToken: string): Promise<OauthAttached> {
    const attached = await this.google.link(asker.signedIn.subscriberId, idToken);
    await this.audit.log(
      asker.tenant?.id ?? null,
      asker.userId,
      AuditAction.SignInWayAdded,
      AuditResult.Success,
      { kind: IdentityKind.Google },
      asker.ip,
    );
    return attached;
  }

  private async hold(bucket: string, perHour: number): Promise<void> {
    const verdict = await this.limits.take(bucket, perHour, HOUR_MS, this.clock.now());
    if (!verdict.allowed) {
      throw new ApiError(
        'rate_limited',
        'TooManyRequests',
        {},
        Math.ceil(verdict.resetMs / SECOND_MS),
      );
    }
  }
}
