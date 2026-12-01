import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { phonePushTokens, sessions, tenants, users, type SelectPhonePushToken } from '../../schema';
import type { Executor } from '../../transactions';

export interface NewPhonePushToken {
  token: string;
  sessionId: string;
  appVersion: string | null;
}

/** A phone to push to, as the sender reads it. */
export type PhonePushTarget = Pick<SelectPhonePushToken, 'id' | 'token' | 'failures'>;

/**
 * SELLER-APP-PLAN SA-8 (Slice SA.1): the seller app's push token on each phone, held by the session that signed the app
 * in. Sending the token again moves it to the session sending it (the phone signed in by someone else) and starts its
 * failures over. Only a live session's phones are ever read: one revoked is never pushed to.
 */
export class PhonePushTokenRepository {
  async upsert(db: Executor, row: NewPhonePushToken): Promise<void> {
    await db
      .insert(phonePushTokens)
      .values(row)
      .onConflictDoUpdate({
        target: phonePushTokens.token,
        set: {
          sessionId: sql`excluded.session_id`,
          appVersion: sql`excluded.app_version`,
          failures: 0,
        },
      });
  }

  /** Whether the token is held by a live session of this account. */
  async holds(db: Executor, token: string, subscriberId: string): Promise<boolean> {
    const rows = await db
      .select({ id: phonePushTokens.id })
      .from(phonePushTokens)
      .innerJoin(sessions, eq(sessions.id, phonePushTokens.sessionId))
      .where(
        and(
          eq(phonePushTokens.token, token),
          eq(sessions.subscriberId, subscriberId),
          isNull(sessions.revokedAt),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  /** Forgets the token when one of this account's sessions holds it; whether it did. */
  async remove(db: Executor, token: string, subscriberId: string): Promise<boolean> {
    const rows = await db
      .delete(phonePushTokens)
      .where(
        and(
          eq(phonePushTokens.token, token),
          inArray(
            phonePushTokens.sessionId,
            db
              .select({ id: sessions.id })
              .from(sessions)
              .where(eq(sessions.subscriberId, subscriberId)),
          ),
        ),
      )
      .returning({ id: phonePushTokens.id });
    return rows.length > 0;
  }

  /** SA-8: the sessions ended, so the phones they signed in hear nothing more. */
  async removeForSessions(db: Executor, sessionIds: readonly string[]): Promise<void> {
    if (sessionIds.length === 0) return;
    await db.delete(phonePushTokens).where(inArray(phonePushTokens.sessionId, [...sessionIds]));
  }

  /**
   * The phones one person in one shop is signed in on: the live sessions of the account behind their row -- the shop's
   * owner for the owner's row, the staff member's own account for theirs. Read in the shop's transaction (the row is
   * behind row-level security); none for a row switched off, and none for a Lytro setup session.
   */
  async listForUser(tx: Executor, tenantId: string, userId: string): Promise<PhonePushTarget[]> {
    const person = tx
      .select({
        subscriberId: sql<string>`CASE WHEN ${users.isOwner} THEN ${tenants.subscriberId} ELSE ${users.subscriberId} END`,
      })
      .from(users)
      .innerJoin(tenants, eq(tenants.id, users.tenantId))
      .where(and(eq(users.tenantId, tenantId), eq(users.id, userId), eq(users.active, true)));
    return tx
      .select({
        id: phonePushTokens.id,
        token: phonePushTokens.token,
        failures: phonePushTokens.failures,
      })
      .from(phonePushTokens)
      .innerJoin(sessions, eq(sessions.id, phonePushTokens.sessionId))
      .where(
        and(
          isNull(sessions.revokedAt),
          isNull(sessions.setupOperatorId),
          inArray(sessions.subscriberId, person),
        ),
      );
  }

  /** Firebase said the token is gone, or it failed too often. */
  async removeById(db: Executor, id: string): Promise<void> {
    await db.delete(phonePushTokens).where(eq(phonePushTokens.id, id));
  }

  async markPushed(db: Executor, id: string, at: Date): Promise<void> {
    await db
      .update(phonePushTokens)
      .set({ lastPushedAt: at, failures: 0 })
      .where(eq(phonePushTokens.id, id));
  }

  async markFailure(db: Executor, id: string): Promise<void> {
    await db
      .update(phonePushTokens)
      .set({ failures: sql`${phonePushTokens.failures} + 1` })
      .where(eq(phonePushTokens.id, id));
  }
}
