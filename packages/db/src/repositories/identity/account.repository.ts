import { IdentityKind, type TenantState } from '@lytronix/validators';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { Executor } from '../../transactions';
import { subscriberIdentities, subscribers, tenants } from '../../schema';

// AUTH-08: a value belongs to at most one subscriber per kind. The unique index on (kind, value) enforces it; a
// violation surfaces as a unique-violation error, which the server maps to a clear answer.
/** LEG-01: the terms and privacy versions an account accepted, and when. */
export interface AcceptedTerms {
  termsVersion: string;
  privacyVersion: string;
  termsAcceptedAt: Date;
}

export class AccountRepository {
  async findSubscriberByIdentity(
    db: Executor,
    kind: IdentityKind,
    value: string,
  ): Promise<{ subscriberId: string; passwordHash: string | null } | null> {
    const rows = await db
      .select({
        subscriberId: subscribers.id,
        passwordHash: subscribers.passwordHash,
      })
      .from(subscriberIdentities)
      .innerJoin(subscribers, eq(subscribers.id, subscriberIdentities.subscriberId))
      .where(and(eq(subscriberIdentities.kind, kind), eq(subscriberIdentities.value, value)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findSubscriberById(
    db: Executor,
    subscriberId: string,
  ): Promise<{ passwordHash: string | null } | null> {
    const rows = await db
      .select({ passwordHash: subscribers.passwordHash })
      .from(subscribers)
      .where(eq(subscribers.id, subscriberId))
      .limit(1);
    return rows[0] ?? null;
  }

  /** OPERATOR-CREATED-SHOPS-PLAN CS-8: whether the account ever accepted the terms (sign-up records them; Lytro's own
   * account for a seller does not, nor does a staff phone). */
  async hasAcceptedTerms(db: Executor, subscriberId: string): Promise<boolean> {
    const rows = await db
      .select({ termsVersion: subscribers.termsVersion })
      .from(subscribers)
      .where(eq(subscribers.id, subscriberId))
      .limit(1);
    const version = rows[0]?.termsVersion ?? null;
    return version !== null && version !== '';
  }

  /** CS-7: the temporary password Lytro made ends at the seller's first sign-in. */
  async clearPasswordHash(db: Executor, subscriberId: string): Promise<void> {
    await db
      .update(subscribers)
      .set({ passwordHash: null })
      .where(eq(subscribers.id, subscriberId));
  }

  async markSignedIn(db: Executor, subscriberId: string, at: Date): Promise<void> {
    await db.update(subscribers).set({ lastSignInAt: at }).where(eq(subscribers.id, subscriberId));
  }

  async setPasswordHash(db: Executor, subscriberId: string, passwordHash: string): Promise<void> {
    await db.update(subscribers).set({ passwordHash }).where(eq(subscribers.id, subscriberId));
  }

  /** A new account; `accepted` is left out only for staff an owner adds, who haven't seen the entry screen. */
  async insertSubscriber(db: Executor, accepted?: AcceptedTerms): Promise<string> {
    const [row] = await db
      .insert(subscribers)
      .values(accepted ?? {})
      .returning({ id: subscribers.id });
    if (!row) throw new Error('insert returned no subscriber');
    return row.id;
  }

  /** LEG-01: an account with nothing recorded accepts now; one that has a record keeps it. */
  async recordAcceptance(
    db: Executor,
    subscriberId: string,
    accepted: AcceptedTerms,
  ): Promise<void> {
    await db
      .update(subscribers)
      .set(accepted)
      .where(and(eq(subscribers.id, subscriberId), isNull(subscribers.termsVersion)));
  }

  async insertIdentity(
    db: Executor,
    values: { subscriberId: string; kind: IdentityKind; value: string; verifiedAt: Date | null },
  ): Promise<string> {
    const [row] = await db
      .insert(subscriberIdentities)
      .values({
        subscriberId: values.subscriberId,
        kind: values.kind,
        value: values.value,
        verifiedAt: values.verifiedAt,
      })
      .returning({ id: subscriberIdentities.id });
    if (!row) throw new Error('insert returned no identity');
    return row.id;
  }

  /** Proves a pending identity (staff onboarding) by a code sign-in. Already verified identities are left alone. */
  async markIdentityVerified(
    db: Executor,
    values: { subscriberId: string; kind: IdentityKind; value: string; at: Date },
  ): Promise<void> {
    await db
      .update(subscriberIdentities)
      .set({ verifiedAt: values.at })
      .where(
        and(
          eq(subscriberIdentities.subscriberId, values.subscriberId),
          eq(subscriberIdentities.kind, values.kind),
          eq(subscriberIdentities.value, values.value),
          isNull(subscriberIdentities.verifiedAt),
        ),
      );
  }

  /** ADM-04, D8-36: the account's phone becomes this one, proven by the operator's check. */
  async changePhoneIdentity(
    db: Executor,
    identityId: string,
    phone: string,
    at: Date,
  ): Promise<void> {
    await db
      .update(subscriberIdentities)
      .set({ value: phone, verifiedAt: at })
      .where(eq(subscriberIdentities.id, identityId));
  }

  async findIdentityOf(
    db: Executor,
    subscriberId: string,
    kind: IdentityKind,
  ): Promise<{ id: string; value: string } | null> {
    const rows = await db
      .select({ id: subscriberIdentities.id, value: subscriberIdentities.value })
      .from(subscriberIdentities)
      .where(
        and(
          eq(subscriberIdentities.subscriberId, subscriberId),
          eq(subscriberIdentities.kind, kind),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  /** The account's live shop. A deleted shop is not owned any more: its owner signs up a new one (LIF-21). */
  async findOwnedTenant(
    db: Executor,
    subscriberId: string,
  ): Promise<{ id: string; state: TenantState; suspendedAt: Date | null } | null> {
    const rows = await db
      .select({ id: tenants.id, state: tenants.state, suspendedAt: tenants.suspendedAt })
      .from(tenants)
      .where(and(eq(tenants.subscriberId, subscriberId), isNull(tenants.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  /** SELLER-APP-DESIGN §3.2: whether the account ever owned a shop, a deleted one included. */
  async ownsAnyShopEver(db: Executor, subscriberId: string): Promise<boolean> {
    const rows = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.subscriberId, subscriberId))
      .limit(1);
    return rows.length > 0;
  }

  async listIdentities(
    db: Executor,
    subscriberId: string,
  ): Promise<{ id: string; kind: IdentityKind; value: string }[]> {
    return (
      db
        .select({
          id: subscriberIdentities.id,
          kind: subscriberIdentities.kind,
          value: subscriberIdentities.value,
        })
        .from(subscriberIdentities)
        .where(eq(subscriberIdentities.subscriberId, subscriberId))
        // TENANT-DASHBOARD-DESIGN §7.35: oldest first, so the first is the account's sign-up identity.
        .orderBy(asc(subscriberIdentities.createdAt), asc(subscriberIdentities.id))
    );
  }

  /** Removes one identity of a subscriber. Refused when it is the identity that owns a shop (TEN-15). */
  async deleteIdentity(
    db: Executor,
    subscriberId: string,
    identityId: string,
  ): Promise<'deleted' | 'not_found' | 'owns_shop'> {
    const owned = await db
      .select({ id: subscriberIdentities.id })
      .from(subscriberIdentities)
      .where(
        and(
          eq(subscriberIdentities.id, identityId),
          eq(subscriberIdentities.subscriberId, subscriberId),
        ),
      )
      .limit(1);
    if (owned.length === 0) return 'not_found';
    const shops = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.ownerIdentityId, identityId))
      .limit(1);
    if (shops.length > 0) return 'owns_shop';
    await db
      .delete(subscriberIdentities)
      .where(
        and(
          eq(subscriberIdentities.id, identityId),
          eq(subscriberIdentities.subscriberId, subscriberId),
        ),
      );
    return 'deleted';
  }
}
