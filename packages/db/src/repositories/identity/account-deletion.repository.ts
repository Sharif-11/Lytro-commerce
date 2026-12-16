import { and, desc, eq, isNull, lte, ne, sql } from 'drizzle-orm';
import { TenantState } from '@lytronix/validators';
import type { Executor } from '../../transactions';
import {
  accountDeletions,
  sessions,
  subscriberIdentities,
  subscribers,
  tenants,
  users,
  type DeletedAccountShop,
  type SelectAccountDeletion,
} from '../../schema';
import { PhonePushTokenRepository } from '../notifications/phone-push-token.repository';

/** The name a staff login keeps once it deleted itself, so the shop's history still reads (PLAY-RELEASE-PLAN §1.1). */
export const FORMER_STAFF_NAME = 'সাবেক স্টাফ';

/** A shop an account owns and has not had deleted. */
export interface LiveOwnedShop {
  id: string;
  state: TenantState;
  shopName: string;
  slug: string;
}

/**
 * PLAY-RELEASE-PLAN §1 (the owner, 2026-12-14/15): an account's deletion. The open request, the shops it took offline,
 * and the steps that make the account itself anonymous: its sign-in ways freed, its password gone, its sessions ended.
 * The account row stays (billing records and the audit log point at it), only nothing can sign in to it any more.
 */
export class AccountDeletionRepository {
  private readonly phones = new PhonePushTokenRepository();

  async findOpen(db: Executor, subscriberId: string): Promise<SelectAccountDeletion | null> {
    const rows = await db
      .select()
      .from(accountDeletions)
      .where(
        and(
          eq(accountDeletions.subscriberId, subscriberId),
          isNull(accountDeletions.cancelledAt),
          isNull(accountDeletions.doneAt),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async insert(
    db: Executor,
    values: {
      subscriberId: string;
      shops: DeletedAccountShop[];
      requestedAt: Date;
      deletesAt: Date;
    },
  ): Promise<SelectAccountDeletion> {
    const rows = await db.insert(accountDeletions).values(values).returning();
    const row = rows[0];
    if (row === undefined) throw new Error('account deletion was not inserted');
    return row;
  }

  async markCancelled(db: Executor, id: string, at: Date): Promise<void> {
    await db.update(accountDeletions).set({ cancelledAt: at }).where(eq(accountDeletions.id, id));
  }

  async markDone(db: Executor, id: string, at: Date): Promise<void> {
    await db.update(accountDeletions).set({ doneAt: at }).where(eq(accountDeletions.id, id));
  }

  async markReminded(db: Executor, id: string, at: Date): Promise<void> {
    await db.update(accountDeletions).set({ remindedAt: at }).where(eq(accountDeletions.id, id));
  }

  /** The open requests due within a day that have had no reminder yet. */
  listToRemind(db: Executor, by: Date): Promise<SelectAccountDeletion[]> {
    return db
      .select()
      .from(accountDeletions)
      .where(
        and(
          isNull(accountDeletions.cancelledAt),
          isNull(accountDeletions.doneAt),
          isNull(accountDeletions.remindedAt),
          lte(accountDeletions.deletesAt, by),
        ),
      );
  }

  /** OPERATOR (PLAY-RELEASE-PLAN §1.2): the newest account deletion that took this shop, open, cancelled or done. */
  async latestForShop(db: Executor, tenantId: string): Promise<SelectAccountDeletion | null> {
    const rows = await db
      .select()
      .from(accountDeletions)
      .where(sql`${accountDeletions.shops} @> ${JSON.stringify([{ tenantId }])}::jsonb`)
      .orderBy(desc(accountDeletions.requestedAt))
      .limit(1);
    return rows[0] ?? null;
  }

  /** The open requests whose seven days are over. */
  listDue(db: Executor, now: Date): Promise<SelectAccountDeletion[]> {
    return db
      .select()
      .from(accountDeletions)
      .where(
        and(
          isNull(accountDeletions.cancelledAt),
          isNull(accountDeletions.doneAt),
          lte(accountDeletions.deletesAt, now),
        ),
      );
  }

  /** Every shop the account owns that is not deleted (decision 2: deleting the account takes all of them). */
  liveOwnedShops(db: Executor, subscriberId: string): Promise<LiveOwnedShop[]> {
    return db
      .select({
        id: tenants.id,
        state: tenants.state,
        shopName: tenants.shopName,
        slug: tenants.slug,
      })
      .from(tenants)
      .where(
        and(
          eq(tenants.subscriberId, subscriberId),
          isNull(tenants.deletedAt),
          ne(tenants.state, TenantState.Deleted),
        ),
      );
  }

  /** Every live session in a shop ends, its staff's with the rest, and the push tokens on their phones go. */
  async endSessionsIn(db: Executor, tenantId: string, at: Date): Promise<void> {
    const rows = await db
      .update(sessions)
      .set({ revokedAt: at })
      .where(and(eq(sessions.tenantId, tenantId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    await this.phones.removeForSessions(
      db,
      rows.map((row) => row.id),
    );
  }

  /** Every live session of the account ends, and the push tokens on its phones go. */
  async endSessionsOf(db: Executor, subscriberId: string, at: Date): Promise<void> {
    const rows = await db
      .update(sessions)
      .set({ revokedAt: at })
      .where(and(eq(sessions.subscriberId, subscriberId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    await this.phones.removeForSessions(
      db,
      rows.map((row) => row.id),
    );
  }

  /**
   * The account can never be signed in to again: every sign-in way is freed (its phone, email, Google or Facebook may
   * open a brand-new account, PLAY-RELEASE-PLAN §1.1 case 12), its password goes, and every session ends.
   */
  async makeAnonymous(db: Executor, subscriberId: string, at: Date): Promise<void> {
    await db
      .update(subscriberIdentities)
      .set({ value: sql`'deleted:' || ${subscriberIdentities.id}::text`, verifiedAt: null })
      .where(eq(subscriberIdentities.subscriberId, subscriberId));
    await db
      .update(subscribers)
      .set({ passwordHash: null })
      .where(eq(subscribers.id, subscriberId));
    await this.endSessionsOf(db, subscriberId, at);
  }

  /**
   * A staff login deleted itself (decision 3, case 4): the row stays so orders and the activity log still point at it,
   * but it is anonymous and switched off -- no name of theirs, no phone, email or password, no account behind it. Runs
   * with the shop's tenant context set (RLS). Its sessions end with it.
   */
  async forgetStaffLogin(db: Executor, tenantId: string, userId: string, at: Date): Promise<void> {
    await db
      .update(users)
      .set({
        name: FORMER_STAFF_NAME,
        phone: null,
        email: null,
        passwordHash: null,
        subscriberId: null,
        mustSetPassword: false,
        active: false,
      })
      .where(and(eq(users.tenantId, tenantId), eq(users.id, userId), eq(users.isOwner, false)));
    const rows = await db
      .update(sessions)
      .set({ revokedAt: at })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    await this.phones.removeForSessions(
      db,
      rows.map((row) => row.id),
    );
  }
}
