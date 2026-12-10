/**
 * F-36, O-26, O-27: the person's own account, as the dashboard reads it (apps/dashboard/src/types/me.ts, identity.ts,
 * auth.ts). The app keeps its own copy of the shapes it uses, as src/hub/model.ts does.
 */

/** packages/validators' IdentityKind: the ways to sign in. */
export type IdentityKind = 'phone' | 'email' | 'google' | 'facebook';

/** GET /me/identities (AUTH-26): one way to sign in on the account. */
export interface Identity {
  id: string;
  kind: IdentityKind;
  value: string;
}

/** GET /me's part the account page reads (MeResponse). */
export interface MeView {
  isOwner: boolean;
  /** The person's own name in this shop; null when unnamed. */
  name: string | null;
  /** TEN-31: `staff` for a sign-in on the staff page with the shop's password; `own` otherwise. */
  signIn: 'own' | 'staff';
  /** TEN-31: the phone a staff sign-in was made with; null for the person's own sign-in. */
  phone: string | null;
  roles: string[];
  tenant: { shopName: string } | null;
  /** I18N-01: the language email and push come in; null until chosen. */
  language?: 'bn' | 'en' | null;
  /** NTF-06: the owner's email bounced, so Lytro stopped emailing it. */
  emailBounced?: boolean;
}

/** A code sent (CodeIssued): how long it works, and when another may be asked for. */
export interface CodeIssued {
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

/** GET /auth/providers: the OAuth providers switched on (GOOGLE_SIGN_IN_ENABLED, FACEBOOK_SIGN_IN_ENABLED). */
export type OauthProvider = 'google' | 'facebook';
