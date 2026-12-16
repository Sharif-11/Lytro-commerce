import { EdgeCacheModule } from '../shared/edge-cache/edge-cache.module';
import { VisitsModule } from '../visits/visits.module';
import { SmsEventsModule } from '../sms-events/sms-events.module';
import { DrizzleCreatedShopGate } from '../../database/adapters/created-shops.adapter';
import { SetupController } from './controllers/setup.controller';
import { HandoverSteps } from './services/handover-steps';
import { SellerAppVersion } from './services/seller-app-version';
import { Module } from '@nestjs/common';
import { ENV } from '../../config/tokens';
import { PlatformAdEventsModule } from '../platform-ads/platform-ad-events.module';
import type { Env } from '../../config/env';
import { shopDashboardUrl, shopOrigin } from '../../common/shop-address';
import {
  DrizzleChallengeStore,
  DrizzleSignupGateway,
} from '../../database/adapters/identity.adapter';
import { DrizzleSessionStore } from '../../database/adapters/session.adapter';
import { DrizzleSignInFailureStore } from '../../database/adapters/sign-in-failure.adapter';
import { DrizzleSignupAttemptStore } from '../../database/adapters/signup-attempt.adapter';
import { DrizzleTrialCreationStore } from '../../database/adapters/trial-creation.adapter';
import { MailModule } from '../shared/mail/mail.module';
import { MessagingModule } from '../shared/messaging/messaging.module';
import { AuditModule } from '../audit/audit.module';
import { LegalModule } from '../legal/legal.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { FairUseModule } from '../fair-use/fair-use.module';
import { BalanceModule } from '../balance/balance.module';
import { BillingModule } from '../billing/billing.module';
import { BrandModule } from '../brand/brand.module';
import { DomainsModule } from '../domains/domains.module';
import { MediaModule } from '../media/media.module';
import { SmsUsageModule } from '../sms-usage/sms-usage.module';
import { StaffModule } from '../staff/staff.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { AuthController } from './controllers/auth.controller';
import { IdentitiesController } from './controllers/identities.controller';
import { OauthController } from './controllers/oauth.controller';
import { IdentitiesService } from './services/identities.service';
import { DrizzleOauthStateStore } from '../../database/adapters/oauth-state.adapter';
import { FacebookOauthProvider } from './providers/facebook-oauth.provider';
import { GoogleOauthProvider } from './providers/google-oauth.provider';
import { GoogleCertsKeys } from './providers/google-signing-keys.provider';
import { GoogleAppSignIn } from './services/google-app-sign-in';
import { GoogleIdTokens } from './services/google-id-tokens';
import type { GoogleSigningKeys } from './ports/google-signing-keys';
import { OauthCalls } from './providers/oauth-calls';
import { OutsideCalls } from '../shared/outside-calls/services/outside-calls';
import { LegalAcceptance } from './services/legal-acceptance';
import { OauthService } from './services/oauth.service';
import { ForgottenProviderAccounts } from './services/forgotten-provider-accounts';
import { MeController } from './controllers/me.controller';
import { MeAccountController } from './controllers/me-account.controller';
import { ShopsController } from './controllers/shops.controller';
import { HandOffController } from './controllers/hand-off.controller';
import { SignInHandOff } from './services/sign-in-hand-off';
import { MemoryHandOffStore, RedisHandOffStore } from './stores/hand-off-stores';
import type { Redis } from 'ioredis';
import { LIMITS_REDIS } from '../shared/limits/tokens';
import { ClientIp } from '../../common/client-ip';
import { DashboardGuard } from './guards/dashboard.guard';
import { OwnAccountGuard } from './guards/own-account.guard';
import { SessionGuard } from './guards/session.guard';
import { ForgotPasswordService } from './services/forgot-password.service';
import { OneTimeCodeService } from './services/one-time-code.service';
import { OwnerSignInResetService } from './services/owner-sign-in-reset.service';
import { MeAccount } from './services/me-account';
import { OneTimeCodeHasher } from './services/one-time-code-hasher';
import { PasswordHasher } from './services/password-hasher';
import { PasswordService } from './services/password.service';
import { PasswordSigninService } from './services/password-signin.service';
import { PhoneNumberFormat } from './services/phone-number-format';
import { SignInLockout } from './services/sign-in-lockout';
import { addressLimitsOf } from './address-limits';
import { AddressChecks } from './services/address-checks';
import { HumanCheck } from './services/human-check';
import { SignupRateLimiter } from './services/signup-rate-limiter';
import { TrialLimiter } from './services/trial-limiter';
import { SignedInSession } from './services/signed-in-session';
import { SignInAudit } from './services/sign-in-audit';
import { SessionService } from './services/session.service';
import type { SessionSettings } from './types/session';
import { ShopCreationService } from './services/shop-creation.service';
import { ShopMemberships } from './services/shop-memberships';
import { ShopUse } from './services/shop-use';
import { EmailFormat } from './services/email-format';
import { EmailSigninService } from './services/email-signin.service';
import { SigninService } from './services/signin.service';
import {
  CHALLENGE_STORE,
  CODE_SMS_PER_IP,
  FACEBOOK_PROVIDER,
  HAND_OFF_STORE,
  GOOGLE_ID_TOKENS,
  GOOGLE_PROVIDER,
  GOOGLE_SIGNING_KEYS,
  OAUTH_PROVIDERS,
  OAUTH_STATE_STORE,
  OTP_SECRET,
  SESSION_SETTINGS,
  SIGN_IN_FAILURE_STORE,
  SIGNUP_ATTEMPT_STORE,
  SIGNUP_RATE_LIMIT_PER_IP,
  SESSION_STORE,
  CREATED_SHOP_GATE,
  SIGNUP_GATEWAY,
  SIGNUP_SETTINGS,
  TRIAL_CREATION_STORE,
  TRIAL_LIMIT_PER_IDENTITY,
  TRIAL_LIMIT_PER_IP,
  TRIAL_LIMIT_WINDOW_DAYS,
  TURNSTILE_FETCH,
} from './tokens';

@Module({
  // StaffModule's only here for MeController's permissions lookup (D32) — no cycle: StaffModule only imports
  // the leaf AuditModule, never IdentityModule back.
  imports: [
    PlatformSettingsModule,
    // MKT-02: a sign-up and a shop made are told to Lytro's own Meta pixel.
    PlatformAdEventsModule,
    LegalModule,
    TenancyModule,
    MessagingModule,
    MailModule,
    AuditModule,
    StaffModule,
    SmsUsageModule,
    BalanceModule,
    // PAYG-FAIR-USE-PLAN: /me says whether fair use is on and the shop's storefront paused.
    FairUseModule,
    // TEN-16, BRN-07: /me carries the shop's logo and the identity the dashboard applies.
    BrandModule,
    // Slice 13: and the shop's own domain, its main address while it serves.
    DomainsModule,
    MediaModule,
    // TRM-12, LIF-12: /me carries the plan's term and a lapsed shop's deletion date.
    BillingModule,
    // OPERATOR-CREATED-SHOPS-PLAN CS-9, CS-10: the seller's first sign-in drops the shop's kept pages.
    EdgeCacheModule,
    // VISIT-COUNTER-PLAN §4: /me sets the browser's member marker.
    VisitsModule,
    // TENANT-DASHBOARD-DESIGN §7.35: an owner's phone given later turns their shops' new-order SMS on.
    SmsEventsModule,
  ],
  controllers: [
    AuthController,
    SetupController,
    ShopsController,
    MeController,
    // The seller app's polish (F-36, O-26): sign out everywhere, the person's own name, Google's কানেক্ট.
    MeAccountController,
    OauthController,
    IdentitiesController,
    HandOffController,
  ],
  providers: [
    LegalAcceptance,
    { provide: CHALLENGE_STORE, useClass: DrizzleChallengeStore },
    { provide: SESSION_STORE, useClass: DrizzleSessionStore },
    { provide: CREATED_SHOP_GATE, useClass: DrizzleCreatedShopGate },
    HandoverSteps,
    // SA-16: /me names the oldest seller app version served.
    SellerAppVersion,
    {
      provide: GOOGLE_PROVIDER,
      inject: [ENV, OutsideCalls],
      useFactory: (env: Env, outside: OutsideCalls) =>
        new GoogleOauthProvider(
          env.GOOGLE_CLIENT_ID ?? '',
          env.GOOGLE_CLIENT_SECRET ?? '',
          new OauthCalls('google', outside.breaker('google')),
        ),
    },
    {
      provide: FACEBOOK_PROVIDER,
      inject: [ENV, OutsideCalls],
      useFactory: (env: Env, outside: OutsideCalls) =>
        new FacebookOauthProvider(
          env.FACEBOOK_APP_ID ?? '',
          env.FACEBOOK_APP_SECRET ?? '',
          new OauthCalls('facebook', outside.breaker('facebook')),
        ),
    },
    {
      provide: OAUTH_PROVIDERS,
      inject: [ENV, GOOGLE_PROVIDER, FACEBOOK_PROVIDER],
      useFactory: (env: Env, google: GoogleOauthProvider, facebook: FacebookOauthProvider) => [
        ...(env.GOOGLE_SIGN_IN_ENABLED ? [google] : []),
        ...(env.FACEBOOK_SIGN_IN_ENABLED ? [facebook] : []),
      ],
    },
    { provide: OAUTH_STATE_STORE, useClass: DrizzleOauthStateStore },
    OauthService,
    // SELLER-APP-DESIGN §3.6: the seller app's Google sign-in, on once the owner's Android client is registered.
    {
      provide: GOOGLE_SIGNING_KEYS,
      inject: [OutsideCalls],
      useFactory: (outside: OutsideCalls): GoogleSigningKeys =>
        new GoogleCertsKeys(new OauthCalls('google', outside.breaker('google'))),
    },
    {
      provide: GOOGLE_ID_TOKENS,
      inject: [ENV, GOOGLE_SIGNING_KEYS],
      useFactory: (env: Env, keys: GoogleSigningKeys): GoogleIdTokens | null =>
        env.GOOGLE_SIGN_IN_ENABLED && env.GOOGLE_APP_SIGN_IN_ENABLED && env.GOOGLE_CLIENT_ID
          ? new GoogleIdTokens(env.GOOGLE_CLIENT_ID, keys)
          : null,
    },
    GoogleAppSignIn,
    ForgottenProviderAccounts,
    IdentitiesService,
    { provide: SIGN_IN_FAILURE_STORE, useClass: DrizzleSignInFailureStore },
    { provide: SIGNUP_ATTEMPT_STORE, useClass: DrizzleSignupAttemptStore },
    // SUP-08, SMS-11, AUTH-09 (amended 2026-11-20): production's per-address defaults are raised only while the
    // dashboard's bot check is on (address-limits.ts).
    {
      provide: SIGNUP_RATE_LIMIT_PER_IP,
      inject: [ENV],
      useFactory: (env: Env): number =>
        env.SIGNUP_RATE_LIMIT_PER_IP ?? addressLimitsOf(env).signupsPerHour,
    },
    SignupRateLimiter,
    {
      provide: CODE_SMS_PER_IP,
      inject: [ENV],
      useFactory: (env: Env): number =>
        env.CODE_SMS_PER_IP_PER_HOUR ?? addressLimitsOf(env).codeSmsPerHour,
    },
    { provide: TURNSTILE_FETCH, useValue: (...args: Parameters<typeof fetch>) => fetch(...args) },
    HumanCheck,
    AddressChecks,
    { provide: TRIAL_CREATION_STORE, useClass: DrizzleTrialCreationStore },
    {
      provide: TRIAL_LIMIT_PER_IDENTITY,
      inject: [ENV],
      useFactory: (env: Env): number =>
        env.TRIAL_LIMIT_PER_IDENTITY ?? (env.NODE_ENV === 'production' ? 1 : 1000),
    },
    {
      provide: TRIAL_LIMIT_PER_IP,
      inject: [ENV],
      useFactory: (env: Env): number =>
        env.TRIAL_LIMIT_PER_IP ?? addressLimitsOf(env).trialsPerWindow,
    },
    {
      provide: TRIAL_LIMIT_WINDOW_DAYS,
      inject: [ENV],
      useFactory: (env: Env): number => env.TRIAL_LIMIT_WINDOW_DAYS ?? 90,
    },
    TrialLimiter,
    { provide: OTP_SECRET, inject: [ENV], useFactory: (env: Env) => env.OTP_SECRET },
    {
      provide: SESSION_SETTINGS,
      inject: [ENV],
      useFactory: (env: Env): SessionSettings => ({
        secureCookies: env.NODE_ENV === 'production',
        // TEN-29: the dashboard's own origin. Outside production it is checked only when configured, since the
        // development servers run on whichever local port is free.
        origin:
          env.DASHBOARD_ORIGIN ??
          (env.NODE_ENV === 'production' ? `https://app.${env.PLATFORM_DOMAIN}` : null),
      }),
    },
    OneTimeCodeHasher,
    PhoneNumberFormat,
    { provide: SIGNUP_GATEWAY, useClass: DrizzleSignupGateway },
    {
      provide: SIGNUP_SETTINGS,
      inject: [ENV],
      useFactory: (env: Env) => ({
        now: (): Date => new Date(),
        shopUrl: (address: string): string => shopOrigin(env, address),
        dashboardUrl: (address: string): string => shopDashboardUrl(env, address),
      }),
    },
    OneTimeCodeService,
    OwnerSignInResetService,
    PasswordHasher,
    SessionService,
    SessionGuard,
    OwnAccountGuard,
    ShopMemberships,
    ShopUse,
    DashboardGuard,
    ClientIp,
    SignInLockout,
    SignedInSession,
    SignInAudit,
    SigninService,
    PasswordSigninService,
    ForgotPasswordService,
    PasswordService,
    ShopCreationService,
    EmailFormat,
    EmailSigninService,
    // ONBOARDING-FLOW-DESIGN §7.7: the signed-in hand-off to Chrome; its grants in the shared Redis, or memory without it.
    {
      provide: HAND_OFF_STORE,
      inject: [LIMITS_REDIS],
      useFactory: (redis: Redis | null) =>
        redis === null ? new MemoryHandOffStore() : new RedisHandOffStore(redis),
    },
    SignInHandOff,
    MeAccount,
  ],
  // The session and dashboard gates, shared with the team routes (staff) so those routes apply the same rules.
  exports: [
    OwnerSignInResetService,
    HandoverSteps,
    SessionService,
    SessionGuard,
    // DashboardGuard is built in each module that uses it, so what it injects is exported with it.
    ShopMemberships,
    DashboardGuard,
    PhoneNumberFormat,
    PasswordHasher,
    SignInLockout,
    // PLAY-RELEASE-PLAN §1: account deletion's code, its web page's bot check.
    OneTimeCodeService,
    OneTimeCodeHasher,
    HumanCheck,
  ],
})
export class IdentityModule {}
