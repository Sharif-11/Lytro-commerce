import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { IdentityKind, OauthProvider, ServerFieldProblemCode } from '@lytronix/validators';
import { ApiError, FieldsError } from '../../../common/api-error';
import { GOOGLE_ID_TOKENS, OAUTH_STATE_STORE, SIGNUP_SETTINGS } from '../tokens';
import type { OauthStateStore } from '../ports/oauth-state-store';
import type { SignupSettings } from '../ports/signup-settings';
import type { SessionContext } from '../types/session';
import type { OauthSignedIn } from '../types/oauth';
import type { GoogleIdTokens } from './google-id-tokens';
import { APP_NONCE_VERIFIER, OAUTH_STATE_TTL_MS, OauthService } from './oauth.service';

/**
 * SELLER-APP-DESIGN §3.6 (O-01d): "গুগল দিয়ে চালিয়ে যান" in the seller app. Google refuses its sign-in inside a web
 * view, so the app asks Android's Credential Manager for an ID token instead of following the web's redirect:
 * - the app first takes a one-time nonce, kept as a provider sign-in's state is (ten minutes, used once);
 * - Google puts it in the token, and the token is checked (GoogleIdTokens) before its nonce is spent;
 * - the account is then signed in by the web's own Google sign-in (OauthService): no phone step, the same per-address
 *   sign-up limit (SUP-08) and audit, cash on delivery only until a phone is added (TVR-01).
 * Off (404) until the server names a client for the app (GOOGLE_APP_SIGN_IN_ENABLED, once the owner's Android OAuth
 * client is registered).
 */
@Injectable()
export class GoogleAppSignIn {
  constructor(
    @Inject(GOOGLE_ID_TOKENS) private readonly tokens: GoogleIdTokens | null,
    @Inject(OAUTH_STATE_STORE) private readonly states: OauthStateStore,
    @Inject(SIGNUP_SETTINGS) private readonly settings: SignupSettings,
    @Inject(OauthService) private readonly oauth: OauthService,
  ) {}

  /** The web client ID the app asks Google for, or null while the app's Google sign-in is off. */
  appClientId(): string | null {
    return this.tokens?.clientId ?? null;
  }

  async issueNonce(): Promise<{ nonce: string }> {
    this.on();
    const nonce = randomBytes(32).toString('base64url');
    await this.states.insert({
      state: nonce,
      provider: OauthProvider.Google,
      codeVerifier: APP_NONCE_VERIFIER,
      expiresAt: new Date(this.settings.now().getTime() + OAUTH_STATE_TTL_MS),
      attachToSubscriberId: null,
    });
    return { nonce };
  }

  async signIn(idToken: string, context: SessionContext): Promise<OauthSignedIn> {
    const tokens = this.on();
    const { profile, nonce } = await tokens.verify(idToken, this.settings.now());
    const attempt = await this.states.consume(nonce, OauthProvider.Google, this.settings.now());
    if (attempt === null || attempt.codeVerifier !== APP_NONCE_VERIFIER) {
      throw new FieldsError([
        {
          field: 'idToken',
          problem: ServerFieldProblemCode.Expired,
          messageKey: 'GoogleSignInNotConfirmed',
        },
      ]);
    }
    return this.oauth.signInWithProfile(IdentityKind.Google, profile, context);
  }

  private on(): GoogleIdTokens {
    if (this.tokens === null) throw new ApiError('not_found', 'PageNotFound', {});
    return this.tokens;
  }
}
