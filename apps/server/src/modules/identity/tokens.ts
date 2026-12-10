// Injection tokens for the identity module.
export const CHALLENGE_STORE = Symbol('CHALLENGE_STORE');
export const SIGNUP_GATEWAY = Symbol('SIGNUP_GATEWAY');
export const SIGNUP_SETTINGS = Symbol('SIGNUP_SETTINGS');
export const SIGN_IN_FAILURE_STORE = Symbol('SIGN_IN_FAILURE_STORE');
export const SIGNUP_ATTEMPT_STORE = Symbol('SIGNUP_ATTEMPT_STORE');
export const SIGNUP_RATE_LIMIT_PER_IP = Symbol('SIGNUP_RATE_LIMIT_PER_IP');
export const CODE_SMS_PER_IP = Symbol('CODE_SMS_PER_IP');
export const TRIAL_CREATION_STORE = Symbol('TRIAL_CREATION_STORE');
export const TRIAL_LIMIT_PER_IDENTITY = Symbol('TRIAL_LIMIT_PER_IDENTITY');
export const TRIAL_LIMIT_PER_IP = Symbol('TRIAL_LIMIT_PER_IP');
export const TRIAL_LIMIT_WINDOW_DAYS = Symbol('TRIAL_LIMIT_WINDOW_DAYS');
export const SESSION_STORE = Symbol('SESSION_STORE');
export const SESSION_SETTINGS = Symbol('SESSION_SETTINGS');
export const OTP_SECRET = Symbol('OTP_SECRET');
export const GOOGLE_PROVIDER = Symbol('GOOGLE_PROVIDER');
export const FACEBOOK_PROVIDER = Symbol('FACEBOOK_PROVIDER');
export const OAUTH_PROVIDERS = Symbol('OAUTH_PROVIDERS');
export const OAUTH_STATE_STORE = Symbol('OAUTH_STATE_STORE');
// SELLER-APP-DESIGN §3.6: the seller app's Google sign-in -- Google's ID-token keys, and the checker for the web client
// (null while GOOGLE_APP_SIGN_IN_ENABLED is off; the e2e suite gives its own, with keys it signs with).
export const GOOGLE_SIGNING_KEYS = Symbol('GOOGLE_SIGNING_KEYS');
export const GOOGLE_ID_TOKENS = Symbol('GOOGLE_ID_TOKENS');
// 2026-11-20: how the bot check reaches Cloudflare's Siteverify (fetch; the e2e suites answer as Cloudflare would).
export const TURNSTILE_FETCH = Symbol('TURNSTILE_FETCH');
// OPERATOR-CREATED-SHOPS-PLAN: a shop Lytro created, as sign-in and setup mode see it.
export const CREATED_SHOP_GATE = Symbol('CREATED_SHOP_GATE');
/** ONBOARDING-FLOW-DESIGN §7.7: the signed-in hand-off's one-time grants (Redis, or memory without it). */
export const HAND_OFF_STORE = Symbol('HAND_OFF_STORE');
