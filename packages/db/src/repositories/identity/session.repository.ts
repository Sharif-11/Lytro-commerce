import { and, eq, gt, isNotNull, isNull, max, ne } from 'drizzle-orm';
import type { Executor } from '../../transactions';
import { SignInMethod } from '@lytronix/validators';
import { sessions } from '../../schema';
import { PhonePushTokenRepository } from '../notifications/phone-push-token.repository';

// D1, SEC-07: server-side session rows. Only hashes are stored. Each method takes an executor, so it runs on the
// pool or inside a transaction.

export type SessionRow = typeof sessions.$inferSelect;

export interface NewSession {
  tokenHash: string;
  csrfHash: string;
  subscriberId: string;
  tenantId: string | null;
  // The staff user of a shop session; null for the owner.
  userId: string | null;
  mustSetPassword: boolean;
  signInMethod: SignInMethod;
  expiresAt: Date;
  userAgent: string | null;
  ip: string | null;
  // OPERATOR-CREATED-SHOPS-PLAN CS-3: the operator of a Lytro setup session; left out on a person's own session.
  setupOperatorId?: string | null;
}

/** ADM-03, D8-27: when an account last opened a session in a shop. */
export interface LastSignInRow {
  subscriberId: string;
  at: Date;
}

export class SessionRepository {
  // SELLER-APP-PLAN SA-8: a session that ends takes the seller app's push token on its phone with it.
  private readonly phones = new PhonePushTokenRepository();

  /**
   * ADM-03, D8-27: each account's latest session in the shop. Sessions are revoked, never deleted, so this reaches back
   * to the shop's first. By account, since a staff member's code sign-in opens a session with no staff user on it.
   */
  async lastSignInsOf(db: Executor, tenantId: string): Promise<LastSignInRow[]> {
    const rows = await db
      .select({ subscriberId: sessions.subscriberId, at: max(sessions.createdAt) })
      .from(sessions)
      // CS-3: Lytro's setup sessions are not the account's sign-ins.
      .where(and(eq(sessions.tenantId, tenantId), isNull(sessions.setupOperatorId)))
      .groupBy(sessions.subscriberId);
    return rows.flatMap((row) =>
      row.at === null ? [] : [{ subscriberId: row.subscriberId, at: row.at }],
    );
  }

  async insert(db: Executor, values: NewSession): Promise<SessionRow> {
    const [row] = await db.insert(sessions).values(values).returning();
    if (!row) throw new Error('insert returned no session row');
    return row;
  }

  /** A session that is neither revoked nor expired. The caller checks the tenant and host rules. */
  /** ONBOARDING-FLOW-DESIGN §7.2: a session by its ID while it lasts, for the seller's shop preview it opened. */
  async findActiveById(db: Executor, id: string, now: Date): Promise<SessionRow | null> {
    const rows = await db
      .select()
      .from(sessions)
      .where(and(eq(sessions.id, id), isNull(sessions.revokedAt), gt(sessions.expiresAt, now)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findActiveByTokenHash(
    db: Executor,
    tokenHash: string,
    now: Date,
  ): Promise<SessionRow | null> {
    const rows = await db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, now),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  /** A session by its token, live or not: to say why a Lytro setup session ended (CS-6). */
  async findByTokenHash(db: Executor, tokenHash: string): Promise<SessionRow | null> {
    const rows = await db.select().from(sessions).where(eq(sessions.tokenHash, tokenHash)).limit(1);
    return rows[0] ?? null;
  }

  async attachTenant(db: Executor, sessionId: string, tenantId: string): Promise<void> {
    await db.update(sessions).set({ tenantId }).where(eq(sessions.id, sessionId));
  }

  async clearMustSetPassword(db: Executor, sessionId: string): Promise<void> {
    await db.update(sessions).set({ mustSetPassword: false }).where(eq(sessions.id, sessionId));
  }

  async revoke(db: Executor, sessionId: string, at: Date): Promise<void> {
    const rows = await db
      .update(sessions)
      .set({ revokedAt: at })
      .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    await this.phones.removeForSessions(
      db,
      rows.map((row) => row.id),
    );
  }

  /** ADM-04, D8-5: ends every live session of an account, wherever it signed in. */
  async revokeAllForSubscriber(db: Executor, subscriberId: string, at: Date): Promise<void> {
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

  /** CS-6: ends every live Lytro setup session in a shop, at the seller's first sign-in. */
  async revokeSetupSessionsOf(db: Executor, tenantId: string, at: Date): Promise<void> {
    await db
      .update(sessions)
      .set({ revokedAt: at })
      .where(
        and(
          eq(sessions.tenantId, tenantId),
          isNotNull(sessions.setupOperatorId),
          isNull(sessions.revokedAt),
        ),
      );
  }

  /** Ends every live session of a staff user at once (STF-05). */
  async revokeAllForUser(db: Executor, userId: string, at: Date): Promise<void> {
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

  /** Ends every other live session of a subscriber (password change, forgot-password). */
  /** Ends every live session of a subscriber except the one kept (password change, AUTH-20). */
  async revokeAllForSubscriberExcept(
    db: Executor,
    subscriberId: string,
    keepSessionId: string,
    at: Date,
  ): Promise<number> {
    const rows = await db
      .update(sessions)
      .set({ revokedAt: at })
      .where(
        and(
          eq(sessions.subscriberId, subscriberId),
          isNull(sessions.revokedAt),
          ne(sessions.id, keepSessionId),
        ),
      )
      .returning({ id: sessions.id });
    await this.phones.removeForSessions(
      db,
      rows.map((row) => row.id),
    );
    return rows.length;
  }
}
