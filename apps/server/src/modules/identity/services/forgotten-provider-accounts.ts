import { Inject, Injectable } from '@nestjs/common';
import type { IdentityKind } from '@lytronix/validators';
import type { Transaction } from '@lytronix/db';
import { StaffService } from '../../staff/services/staff.service';
import type { SessionStore } from '../ports/session-store';
import type { SignupGateway } from '../ports/signup-gateway';
import { SESSION_STORE, SIGNUP_GATEWAY } from '../tokens';

/**
 * SELLER-APP-DESIGN §3.2 (the forgotten Google account, the owner 2026-12-07: "the orphan-Google fix in A"): the seller
 * app's Google door makes the account at the provider step, so someone who stops before Create shop leaves an account
 * holding only that Google sign-in. Signing in with it again simply continues to Create shop; and when the person adds
 * that Google account to the account they really use (লগইনের উপায় > যোগ করুন), the forgotten one gives it up instead of
 * refusing. Only an account with nothing else is ever emptied: that one sign-in way and no other, no shop it ever owned
 * (a deleted one included) and no staff row anywhere. Its sessions end with it.
 */
@Injectable()
export class ForgottenProviderAccounts {
  constructor(
    @Inject(SIGNUP_GATEWAY)
    private readonly gateway: Pick<
      SignupGateway,
      'listIdentities' | 'ownsAnyShopEver' | 'deleteIdentity'
    >,
    @Inject(StaffService) private readonly staff: Pick<StaffService, 'staffShopOf'>,
    @Inject(SESSION_STORE)
    private readonly sessions: Pick<SessionStore, 'revokeAllForSubscriber'>,
  ) {}

  /** Frees `kind`/`value` from the account holding it when that account has nothing else; false when it has. */
  async release(
    tx: Transaction,
    holderSubscriberId: string,
    kind: IdentityKind,
    value: string,
    at: Date,
  ): Promise<boolean> {
    const identities = await this.gateway.listIdentities(tx, holderSubscriberId);
    const only = identities.length === 1 ? identities[0] : undefined;
    if (only?.kind !== kind || only.value !== value) return false;
    if (await this.gateway.ownsAnyShopEver(tx, holderSubscriberId)) return false;
    if ((await this.staff.staffShopOf(holderSubscriberId)) !== null) return false;
    if ((await this.gateway.deleteIdentity(tx, holderSubscriberId, only.id)) !== 'deleted') {
      return false;
    }
    await this.sessions.revokeAllForSubscriber(tx, holderSubscriberId, at);
    return true;
  }
}
