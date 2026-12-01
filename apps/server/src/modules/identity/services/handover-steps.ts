import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Transaction } from '@lytronix/db';
import {
  ActorType,
  AuditAction,
  AuditResult,
  PlatformActorType,
  PlatformAuditAction,
  SETUP_SESSION_HOURS,
} from '@lytronix/validators';
import { ApiError } from '../../../common/api-error';
import { DAY_MS, HOUR_MS } from '../../../common/time';
import { AuditService } from '../../audit/services/audit.service';
import { PlatformAuditService } from '../../audit/services/platform-audit.service';
import { EdgePurges } from '../../shared/edge-cache/services/edge-purges';
import { CREATED_SHOP_GATE, SIGNUP_SETTINGS } from '../tokens';
import type { CreatedShopGate } from '../ports/created-shop-gate';
import type { SessionRecord } from '../ports/session-store';
import type { SignupSettings } from '../ports/signup-settings';
import type { SessionContext } from '../types/session';
import { SessionService } from './session.service';

/** CS-3: a setup session just opened, for the dashboard to keep. */
export interface SetupEntered {
  cookie: string;
  csrfToken: string;
  slug: string;
  operator: string | null;
  endsAt: Date;
}

/**
 * OPERATOR-CREATED-SHOPS-PLAN (CS-3, CS-6 to CS-8, CS-12): a shop Lytro created, from setup mode to the seller's own.
 * Setup mode opens from the console's one-time link; the seller's first sign-in ends it, lifts both safeguards, ends the
 * temporary password and starts the plan's period; until the seller accepts the terms, every sign-in leads to the
 * welcome, the terms and their own password.
 */
@Injectable()
export class HandoverSteps {
  constructor(
    @Inject(CREATED_SHOP_GATE) private readonly gate: CreatedShopGate,
    @Inject(SIGNUP_SETTINGS) private readonly clock: SignupSettings,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PlatformAuditService) private readonly platformAudit: PlatformAuditService,
    @Inject(EdgePurges) private readonly purges: EdgePurges,
  ) {}

  /**
   * CS-6, CS-8: a person signing in to the shop they own, in the sign-in's own transaction. True when they owe the
   * hand-over steps (welcome, terms, their own password), which the session's must-set-password gate then enforces.
   */
  async atSignIn(tx: Transaction, subscriberId: string, tenantId: string): Promise<boolean> {
    const standing = await this.gate.standing(tx, tenantId);
    if (standing === null) return false;
    if (standing.sellerSignedInAt === null) {
      const now = this.clock.now();
      if (await this.gate.markSellerSignedIn(tx, tenantId, now)) {
        // CS-6: Lytro's access ends at once, setup sessions open right now included; CS-7: so does the password it knew.
        await this.gate.endSetupSessions(tx, tenantId, now);
        await this.gate.clearPassword(tx, subscriberId);
        // CS-12: the seller gets the whole period from their first sign-in.
        await this.gate.startPeriod(
          tx,
          tenantId,
          now,
          new Date(now.getTime() + standing.planDays * DAY_MS),
        );
        // CS-9, CS-10: the safeguards lift, so the shop's kept pages are dropped (orders open, search may list it).
        await this.purges.shop(tx, tenantId);
      }
    }
    return !(await this.gate.hasAcceptedTerms(tx, subscriberId));
  }

  /** CS-8: whether this session's first password must come with the terms (a shop Lytro created, terms not yet taken). */
  termsOwed(session: SessionRecord): Promise<boolean> {
    const tenantId = session.tenantId;
    if (tenantId === null) return Promise.resolve(false);
    return this.gate.run(async (tx) => {
      if ((await this.gate.standing(tx, tenantId)) === null) return false;
      // The shop's owner only: its staff join as staff always have.
      const shop = await this.gate.shopOf(tx, tenantId);
      if (shop === null || shop.subscriberId !== session.subscriberId) return false;
      return !(await this.gate.hasAcceptedTerms(tx, session.subscriberId));
    });
  }

  /** CS-3: spends the console's one-time link and opens a setup session as the shop's owner, Lytro's in every write. */
  async enter(code: string, context: SessionContext): Promise<SetupEntered> {
    const now = this.clock.now();
    const ttlMs = SETUP_SESSION_HOURS * HOUR_MS;
    return this.gate.run(async (tx) => {
      const link = await this.gate.spendLink(tx, this.digest(code), now);
      if (link === null) throw new ApiError('not_found', 'SetupLinkInvalid', {});
      const standing = await this.gate.standing(tx, link.tenantId);
      if (standing === null) throw new ApiError('not_found', 'SetupLinkInvalid', {});
      if (standing.sellerSignedInAt !== null) {
        throw new ApiError('conflict', 'SellerAlreadySignedIn', {});
      }
      const shop = await this.gate.shopOf(tx, link.tenantId);
      if (shop === null) throw new ApiError('not_found', 'SetupLinkInvalid', {});
      const opened = await this.sessions.openSetup(tx, {
        subscriberId: shop.subscriberId,
        tenantId: link.tenantId,
        operatorId: link.operatorId,
        ttlMs,
        context,
      });
      await this.audit.record(tx, {
        tenantId: link.tenantId,
        actorType: ActorType.PlatformSupport,
        actorId: link.operatorId,
        action: AuditAction.SetupModeOpened,
        ip: context.ip,
        targetType: 'tenant',
        targetId: link.tenantId,
        result: AuditResult.Success,
        summary: {},
      });
      await this.platformAudit.recordWithin(tx, {
        actorType: PlatformActorType.Operator,
        actorId: link.operatorId,
        action: PlatformAuditAction.SetupModeOpened,
        targetType: 'tenant',
        targetId: link.tenantId,
        result: AuditResult.Success,
        ip: context.ip,
        summary: {},
      });
      return {
        cookie: opened.cookie,
        csrfToken: opened.csrfToken,
        slug: shop.slug,
        operator: await this.gate.operatorName(tx, link.operatorId),
        endsAt: new Date(now.getTime() + ttlMs),
      };
    });
  }

  /** CS-8: what Lytro set up, for the seller's welcome; null for a shop that signed up by itself. */
  welcomeOf(session: SessionRecord): Promise<{
    shopName: string;
    slug: string;
    productCount: number;
    categoryCount: number;
    termsOwed: boolean;
  } | null> {
    const tenantId = session.tenantId;
    if (tenantId === null) return Promise.resolve(null);
    return this.gate.run(async (tx) => {
      if ((await this.gate.standing(tx, tenantId)) === null) return null;
      const shop = await this.gate.shopOf(tx, tenantId);
      if (shop === null || shop.subscriberId !== session.subscriberId) return null;
      const counts = await this.gate.counts(tx, tenantId);
      return {
        shopName: shop.shopName,
        slug: shop.slug,
        productCount: counts.products,
        categoryCount: counts.categories,
        termsOwed: !(await this.gate.hasAcceptedTerms(tx, session.subscriberId)),
      };
    });
  }

  /** CS-4: the setup bar's operator name for a setup session; null for anyone's own session. */
  async operatorOf(session: SessionRecord): Promise<string | null> {
    const operatorId = session.setupOperatorId;
    if (operatorId === null) return null;
    return this.gate.run((tx) => this.gate.operatorName(tx, operatorId));
  }

  private digest(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }
}
