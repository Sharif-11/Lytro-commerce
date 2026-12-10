import type { ApiClient } from '@lytronix/api-client';
import type { CodeIssued, Identity, MeView, OauthProvider } from './model';

/**
 * The account's calls (F-36, O-26, O-27): every one is the dashboard's for the same thing (apps/dashboard/src/api/me.ts,
 * identities.ts, auth.ts, notifications.ts). Passwords pass through to the server only; nothing here keeps or logs them.
 */
export class ProfileApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /me: the person's name in this shop, how they signed in, their language. */
  me(): Promise<MeView> {
    return this.api.get<MeView>('/me');
  }

  /** GET /me/identities (AUTH-26). */
  async identities(): Promise<Identity[]> {
    const answer = await this.api.get<{ identities: Identity[] }>('/me/identities');
    return answer.identities;
  }

  /** GET /auth/providers: Google and Facebook while their sign-in is switched on. */
  async providers(): Promise<OauthProvider[]> {
    return (await this.signInProviders()).providers;
  }

  /**
   * GET /auth/providers whole: the providers, and the web client the app asks Google's account sheet for -- null while
   * the app's Google sign-in is off, when কানেক্ট keeps opening the dashboard's page in the browser.
   */
  async signInProviders(): Promise<{
    providers: OauthProvider[];
    appGoogleClientId: string | null;
  }> {
    const answer = await this.api.get<{
      providers: OauthProvider[];
      appGoogleClientId?: string | null;
    }>('/auth/providers');
    return { providers: answer.providers, appGoogleClientId: answer.appGoogleClientId ?? null };
  }

  /** POST /me/identities/google/nonce (the polish): a one-time nonce issued to this account, for adding Google. */
  googleNonce(): Promise<{ nonce: string }> {
    return this.api.post<{ nonce: string }>('/me/identities/google/nonce');
  }

  /**
   * POST /me/identities/google/id-token: adds the Google account Credential Manager chose. One held by someone else is
   * refused with `conflict` in AUTH-26's words (AccountCannotBeAdded), which the app shows as the server says them.
   */
  linkGoogle(idToken: string): Promise<{ attached: OauthProvider }> {
    return this.api.post<{ attached: OauthProvider }>('/me/identities/google/id-token', {
      idToken,
    });
  }

  /** PUT /me/name (the polish, F-36): the person's own name in this shop. */
  rename(name: string): Promise<{ name: string }> {
    return this.api.put<{ name: string }>('/me/name', { name });
  }

  /** POST /me/signout-everywhere (the polish, F-36): every other session ends; this one stays. How many ended. */
  signOutEverywhere(): Promise<{ ended: number }> {
    return this.api.post<{ ended: number }>('/me/signout-everywhere');
  }

  /** POST /me/identities/code: a code to the email (or number) being added. */
  requestCode(kind: 'phone' | 'email', value: string): Promise<CodeIssued> {
    return this.api.post<CodeIssued>('/me/identities/code', { kind, value });
  }

  /** POST /me/identities/verify: a value held by another account is refused (AccountCannotBeAdded). */
  verify(kind: 'phone' | 'email', value: string, code: string): Promise<{ attached: true }> {
    return this.api.post<{ attached: true }>('/me/identities/verify', { kind, value, code });
  }

  /** DELETE /me/identities/:id: refused with `conflict` when it is the last one, or owns a shop. */
  remove(id: string): Promise<{ ok: true }> {
    return this.api.delete<{ ok: true }>(`/me/identities/${encodeURIComponent(id)}`);
  }

  /** AUTH-20: the person's own (POST /auth/password) or a staff sign-in's (POST /auth/staff/password). */
  changePassword(
    staff: boolean,
    input: { currentPassword: string; newPassword: string },
  ): Promise<{ ok: true }> {
    return this.api.post<{ ok: true }>(staff ? '/auth/staff/password' : '/auth/password', input);
  }

  /** PUT /me/language (I18N-01): email and push follow the person's choice; `kept` once there is a shop. */
  saveLanguage(language: 'bn' | 'en'): Promise<{ language: 'bn' | 'en'; kept: boolean }> {
    return this.api.put<{ language: 'bn' | 'en'; kept: boolean }>('/me/language', { language });
  }
}
