import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import {
  AuditAction,
  AuditResult,
  IdentityKind,
  OauthProvider,
  SignInMethod,
  ServerFieldProblemCode,
} from '@lytronix/validators';
import type { Transaction } from '@lytronix/db';
import { ApiError, FieldsError } from '../../../common/api-error';
import { ENV } from '../../../config/tokens';
import type { Env } from '../../../config/env';
import { MINUTE_MS } from '../../../common/time';
import { UniqueViolation } from '../../../common/errors/unique-violation';
import { SignedInSession } from './signed-in-session';
import { SignInAudit } from './sign-in-audit';
import { SignupRateLimiter } from './signup-rate-limiter';
import type { SessionContext } from '../types/session';
import type { OauthAttached, OauthSignedIn } from '../types/oauth';
import { OAUTH_PROVIDERS, OAUTH_STATE_STORE, SIGNUP_GATEWAY, SIGNUP_SETTINGS } from '../tokens';
import type { OauthProfile, OauthProviderPort } from '../ports/oauth-provider';
import type { OauthStateStore } from '../ports/oauth-state-store';
import type { SignupGateway } from '../ports/signup-gateway';
import type { SignupSettings } from '../ports/signup-settings';
import { LegalAcceptance } from './legal-acceptance';
import { ForgottenProviderAccounts } from './forgotten-provider-accounts';

// AUTH-24: a provider sign-in must come back with the state it started with, within this window.
export const OAUTH_STATE_TTL_MS = 10 * MINUTE_MS;

// SELLER-APP-DESIGN §3.6: the seller app's Google nonces are kept as a provider sign-in's states are, marked by this
// in place of a PKCE verifier, so a nonce never completes the web's redirect and a web state never stands for a nonce.
export const APP_NONCE_VERIFIER = 'seller-app-id-token';

/** Google and Facebook sign-in, and adding them to an account (AUTH-24, AUTH-26, AUTH-27). Only enabled providers are offered. */
@Injectable()
export class OauthService {
  constructor(
    @Inject(OAUTH_PROVIDERS) private readonly providers: OauthProviderPort[],
    @Inject(OAUTH_STATE_STORE) private readonly states: OauthStateStore,
    @Inject(SIGNUP_GATEWAY) private readonly gateway: SignupGateway,
    @Inject(SIGNUP_SETTINGS) private readonly settings: SignupSettings,
    @Inject(SignedInSession) private readonly signedIn: SignedInSession,
    @Inject(ENV) private readonly env: Pick<Env, 'OAUTH_CALLBACK_BASE'>,
    @Inject(SignInAudit) private readonly signInAudit: SignInAudit,
    @Inject(SignupRateLimiter) private readonly signupLimit: SignupRateLimiter,
    @Inject(LegalAcceptance) private readonly acceptance: LegalAcceptance,
    @Inject(ForgottenProviderAccounts) private readonly forgotten: ForgottenProviderAccounts,
  ) {}

  enabledProviders(): OauthProvider[] {
    return this.providers.map((p) => p.provider);
  }

  async start(name: string, attachToSubscriberId: string | null = null): Promise<{ url: string }> {
    const provider = this.find(name);
    const state = randomBytes(32).toString('base64url');
    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    await this.states.insert({
      state,
      provider: provider.provider,
      codeVerifier,
      expiresAt: new Date(this.settings.now().getTime() + OAUTH_STATE_TTL_MS),
      attachToSubscriberId,
    });
    return {
      url: provider.authorizeUrl({
        state,
        codeChallenge,
        redirectUri: this.redirectUri(provider.provider),
      }),
    };
  }

  async callback(
    name: string,
    code: string,
    state: string,
    context: SessionContext,
  ): Promise<OauthSignedIn | OauthAttached> {
    const provider = this.find(name);
    const attempt = await this.states.consume(state, provider.provider, this.settings.now());
    if (attempt === null || attempt.codeVerifier === APP_NONCE_VERIFIER) {
      throw new FieldsError([
        {
          field: 'state',
          problem: ServerFieldProblemCode.Expired,
          messageKey: 'SignInLinkInvalid',
        },
      ]);
    }
    const profile = await provider.exchange({
      code,
      codeVerifier: attempt.codeVerifier,
      redirectUri: this.redirectUri(provider.provider),
    });
    const kind =
      provider.provider === OauthProvider.Google ? IdentityKind.Google : IdentityKind.Facebook;

    if (attempt.attachToSubscriberId !== null) {
      return this.attach(attempt.attachToSubscriberId, kind, profile.accountId);
    }
    return this.signInWithProfile(kind, profile, context);
  }

  /**
   * Signs in the account a provider confirmed, making it (with no password) when new: the web's callback above, and the
   * seller app's Google ID token (GoogleAppSignIn). No phone step after it (AUTH-28 as amended 2026-12-03).
   */
  async signInWithProfile(
    kind: IdentityKind,
    profile: OauthProfile,
    context: SessionContext,
  ): Promise<OauthSignedIn> {
    const existing = await this.gateway.run((tx) =>
      this.gateway.findSubscriberByIdentity(tx, kind, profile.accountId),
    );
    // SUP-08 only caps sign-up — a known provider account is a returning sign-in, never counted or refused.
    if (!existing) {
      await this.signupLimit.refuseIfTooMany(context.ip);
    }

    try {
      const result = await this.gateway.run(async (tx): Promise<OauthSignedIn> => {
        const subscriberId =
          existing?.subscriberId ?? (await this.createAccount(tx, kind, profile.accountId));
        const opened = await this.signedIn.open(tx, {
          subscriberId,
          signInMethod: SignInMethod.Oauth,
          mustSetPassword: false,
          context,
        });
        const recovery =
          existing === null && kind === IdentityKind.Facebook && profile.email === null
            ? 'facebook-only'
            : null;
        return { ...opened, recovery };
      });
      await this.signInAudit.log(
        result.tenantId,
        null,
        AuditAction.SignIn,
        AuditResult.Success,
        undefined,
        context.ip,
      );
      if (!existing) {
        await this.signupLimit.record(context.ip);
      }
      return result;
    } catch (error) {
      if (error instanceof UniqueViolation) throw new ApiError('conflict', 'PleaseTryAgain', {});
      throw error;
    }
  }

  /**
   * Adds a provider account to a signed-in subscriber. An account already held by someone else is refused (AUTH-08),
   * unless that someone is a forgotten account holding nothing but it (SELLER-APP-DESIGN §3.2), which gives it up. The
   * web's callback, and the seller app's Google ID token (GoogleAppSignIn.link).
   */
  async attach(
    subscriberId: string,
    kind: IdentityKind,
    accountId: string,
  ): Promise<OauthAttached> {
    try {
      await this.gateway.run(async (tx) => {
        const holder = await this.gateway.findSubscriberByIdentity(tx, kind, accountId);
        if (
          holder !== null &&
          (holder.subscriberId === subscriberId ||
            !(await this.forgotten.release(tx, holder.subscriberId, kind, accountId, new Date())))
        ) {
          throw new ApiError('conflict', 'AccountCannotBeAdded', {});
        }
        await this.gateway.insertIdentity(tx, {
          subscriberId,
          kind,
          value: accountId,
          verifiedAt: new Date(),
        });
      });
    } catch (error) {
      if (error instanceof UniqueViolation) {
        throw new ApiError('conflict', 'AccountCannotBeAdded', {});
      }
      throw error;
    }
    return { attached: kind };
  }

  private async createAccount(
    tx: Transaction,
    kind: IdentityKind,
    accountId: string,
  ): Promise<string> {
    const subscriberId = await this.gateway.insertSubscriber(tx, await this.acceptance.now());
    await this.gateway.insertIdentity(tx, {
      subscriberId,
      kind,
      value: accountId,
      verifiedAt: new Date(),
    });
    return subscriberId;
  }

  private find(name: string): OauthProviderPort {
    const parsed = z.enum(OauthProvider).safeParse(name);
    const provider = parsed.success
      ? this.providers.find((p) => p.provider === parsed.data)
      : undefined;
    if (!provider) throw new ApiError('not_found', 'PageNotFound', {});
    return provider;
  }

  private redirectUri(provider: OauthProvider): string {
    return `${this.env.OAUTH_CALLBACK_BASE}/auth/oauth/${provider}/callback`;
  }
}
