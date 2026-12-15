import { Inject, Injectable } from '@nestjs/common';
import {
  ActorType,
  AuditAction,
  AuditResult,
  ChallengeChannel,
  ChallengeKind,
  IdentityKind,
  ServerFieldProblemCode,
  TenantState,
  maskedPhone,
} from '@lytronix/validators';
import type { DeletedAccountShop, LiveOwnedShop, Transaction } from '@lytronix/db';
import type {
  AccountDeletionChecked,
  AccountDeletionRole,
  AccountDeletionStarted,
  AccountDeletionView,
} from '../dto/account-deletion.dto';
import { ApiError, FieldsError } from '../../../common/api-error';
import { DAY_MS } from '../../../common/time';
import { dhakaDay } from '../../../common/i18n/dates';
import { AuditService } from '../../audit/services/audit.service';
import { BalanceService } from '../../balance/services/balance.service';
import type { CodeAsker } from '../../identity/services/human-check';
import {
  CODE_TTL_MS,
  OneTimeCodeService,
  RESEND_COOLDOWN_MS,
} from '../../identity/services/one-time-code.service';
import type { CodeIssued } from '../../identity/types/code-issued';
import { EdgePurges } from '../../shared/edge-cache/services/edge-purges';
import { MessagingService } from '../../shared/messaging/services/messaging.service';
import { accountDeletionStartedText } from '../../shared/messaging/sms-words';
import { StaffService } from '../../staff/services/staff.service';
import { TenantCache } from '../../tenancy/services/tenant-cache';
import { TenantSummaries } from '../../tenancy/services/tenant-summaries.service';
import { TenantService } from '../../tenancy/services/tenant.service';
import type { AccountDeletionStore } from '../ports/account-deletion-store';
import { ACCOUNT_DELETION_CLOCK, ACCOUNT_DELETION_STORE } from '../tokens';
import { AccountDeletionTickets } from './account-deletion-tickets';
import { AccountEraser } from './account-eraser';

/** PLAY-RELEASE-PLAN §1.1 case 1 (the owner, 2026-12-14): an owner's shops go offline now and everything goes after this. */
export const ACCOUNT_DELETION_DAYS = 7;

/** The states a cancel leaves the balance frozen in: the shop was already lapsed before the deletion. */
const LAPSED = new Set<TenantState>([
  TenantState.ReadOnly,
  TenantState.Locked,
  TenantState.Archived,
]);

/** Who asks in the app: their account, and, for a staff sign-in (TEN-31), the shop and staff row it is. */
export interface DeletionAsker {
  subscriberId: string;
  /** A staff sign-in's shop and row; null for the person's own sign-in. */
  staffLogin: { tenantId: string; userId: string } | null;
  ip: string | null;
}

/** Where a code goes. */
interface CodeDestination {
  value: string;
  channel: ChallengeChannel;
}

/**
 * PLAY-RELEASE-PLAN §1 (the owner, 2026-12-14/15; DL-01 to DL-11 and lytro.app/delete-account): deleting an account.
 *
 * - An owner (decision 2): every shop they own goes offline at once, archived and its balance frozen, as an operator's
 *   data deletion does (ADM-13), and their own and their staff's sessions end. Seven days on, the lifecycle tick deletes
 *   the shops' data by the day-60 deletion's own steps and makes the account anonymous. Signing in within the seven days
 *   and cancelling brings each shop back to the state it was in. No refund (decision 1); billing records stay.
 * - A staff login (decision 3): that login only, at once; the shop is untouched.
 * - An account that owns no shop (decision 3): at once; its staff place elsewhere goes with it.
 *
 * Each is confirmed by a code to the account's own phone (its email when it has none), with the sign-in code's limits.
 */
@Injectable()
export class AccountDeletionService {
  constructor(
    @Inject(ACCOUNT_DELETION_STORE) private readonly store: AccountDeletionStore,
    @Inject(OneTimeCodeService) private readonly codes: OneTimeCodeService,
    @Inject(AccountDeletionTickets) private readonly tickets: AccountDeletionTickets,
    @Inject(AccountEraser) private readonly eraser: AccountEraser,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(BalanceService) private readonly balance: BalanceService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(TenantCache) private readonly tenantCache: TenantCache,
    @Inject(EdgePurges) private readonly edge: EdgePurges,
    @Inject(MessagingService) private readonly messaging: MessagingService,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(TenantSummaries) private readonly summaries: TenantSummaries,
    @Inject(ACCOUNT_DELETION_CLOCK) private readonly clock: () => Date,
  ) {}

  /** DL-03, DL-06, DL-09: what deleting would take, and the open deletion if there is one. */
  async view(asker: DeletionAsker): Promise<AccountDeletionView> {
    const destination = await this.destinationOf(asker);
    const to = destination ? this.shown(destination) : null;
    if (asker.staffLogin) return { role: 'staff', deletesAt: null, shops: [], staffCount: 0, to };
    const open = await this.store.findOpen(asker.subscriberId);
    const shops = await this.shopsOf(asker.subscriberId, open?.shops ?? null);
    return {
      role: shops.length > 0 ? 'owner' : 'none',
      deletesAt: open ? open.deletesAt.toISOString() : null,
      shops: shops.map((shop) => ({ name: shop.shopName, slug: shop.slug })),
      staffCount: await this.staffCount(shops),
      to,
    };
  }

  /** The console's read (PLAY-RELEASE-PLAN §1.2): the newest account deletion that took this shop, if any. */
  async ofShop(tenantId: string): Promise<{
    requestedAt: string;
    deletesAt: string;
    cancelledAt: string | null;
    doneAt: string | null;
  } | null> {
    const row = await this.store.latestForShop(tenantId);
    if (row === null) return null;
    return {
      requestedAt: row.requestedAt.toISOString(),
      deletesAt: row.deletesAt.toISOString(),
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      doneAt: row.doneAt?.toISOString() ?? null,
    };
  }

  /** DL-04, DL-10: the code, to the account's own phone (or email), or to a staff login's own phone. */
  async sendCode(asker: DeletionAsker): Promise<CodeIssued & { to: string }> {
    const destination = await this.destinationOf(asker);
    if (!destination) throw new ApiError('conflict', 'AccountHasNoCodeAddress', {});
    const issued = await this.codes.issue(
      destination.value,
      destination.channel,
      ChallengeKind.DeleteAccount,
      { ip: asker.ip },
    );
    return { ...issued, to: this.shown(destination) };
  }

  /** DL-05, DL-11: the code is right, so the deletion starts (an owner's) or is done (a staff login's, a shopless one's). */
  async confirm(asker: DeletionAsker, code: string): Promise<AccountDeletionStarted> {
    const destination = await this.destinationOf(asker);
    if (!destination) throw new ApiError('conflict', 'AccountHasNoCodeAddress', {});
    await this.codes.spend(
      destination.value,
      destination.channel,
      code,
      ChallengeKind.DeleteAccount,
    );
    if (asker.staffLogin) {
      await this.deleteStaffLogin(asker.staffLogin, asker.ip);
      return { role: 'staff', deletesAt: null };
    }
    return this.deleteAccount(asker.subscriberId, asker.ip);
  }

  /** DL-07, DL-08: the owner changed their mind within the seven days; each shop comes back as it was. */
  async cancel(subscriberId: string, ip: string | null): Promise<void> {
    const open = await this.store.findOpen(subscriberId);
    if (!open) throw new ApiError('not_found', 'AccountDeletionNotFound', {});
    const now = this.clock();
    await this.tenants.runStandalone(async (tx) => {
      for (const shop of open.shops) await this.bringBack(tx, shop, ip);
      await this.store.markCancelled(tx, open.id, now);
    });
    for (const shop of open.shops) await this.refresh(shop.tenantId);
  }

  /** lytro.app/delete-account, step one: the same answer for every number, and no SMS to one without an account (case 13). */
  async webCode(phone: string, asker: CodeAsker): Promise<CodeIssued> {
    const subscriberId = await this.store.subscriberOf(IdentityKind.Phone, phone);
    if (subscriberId === null) {
      return {
        expiresInSeconds: CODE_TTL_MS / 1000,
        resendAfterSeconds: RESEND_COOLDOWN_MS / 1000,
      };
    }
    return this.codes.issue(phone, ChallengeChannel.Sms, ChallengeKind.DeleteAccount, asker);
  }

  /**
   * Step two: the code, and what would go. Any refusal reads the same whatever the number, so the page never tells
   * whether a number has an account (case 13); the codes' own limits still count every wrong try.
   */
  async webCheck(phone: string, code: string): Promise<AccountDeletionChecked> {
    const subscriberId = await this.store.subscriberOf(IdentityKind.Phone, phone);
    if (subscriberId === null) throw this.codeRefused();
    try {
      await this.codes.spend(phone, ChallengeChannel.Sms, code, ChallengeKind.DeleteAccount);
    } catch (error) {
      if (error instanceof FieldsError) throw this.codeRefused();
      throw error;
    }
    const shops = await this.shopsOf(subscriberId, null);
    const staffShop = shops.length === 0 ? await this.staff.staffShopOf(subscriberId) : null;
    const role: AccountDeletionRole = shops.length > 0 ? 'owner' : staffShop ? 'staff' : 'none';
    return {
      role,
      shops: shops.map((shop) => ({ name: shop.shopName, slug: shop.slug })),
      staffCount: await this.staffCount(shops),
      shopName: staffShop
        ? ((await this.summaries.findById(staffShop.tenantId))?.shopName ?? null)
        : null,
      ticket: this.tickets.issue(subscriberId),
    };
  }

  /** Step three: the ticket from step two. */
  async webConfirm(ticket: string, ip: string | null): Promise<AccountDeletionStarted> {
    const subscriberId = this.tickets.read(ticket);
    if (subscriberId === null) throw new ApiError('conflict', 'AccountDeletionTicketExpired', {});
    return this.deleteAccount(subscriberId, ip);
  }

  private async deleteAccount(
    subscriberId: string,
    ip: string | null,
  ): Promise<AccountDeletionStarted> {
    const shops = await this.store.liveOwnedShops(subscriberId);
    if (shops.length === 0) {
      const staffShop = await this.staff.staffShopOf(subscriberId);
      await this.eraser.erase(subscriberId);
      return { role: staffShop ? 'staff' : 'none', deletesAt: null };
    }
    const open = await this.store.findOpen(subscriberId);
    if (open) return { role: 'owner', deletesAt: open.deletesAt.toISOString() };
    const now = this.clock();
    const deletesAt = new Date(now.getTime() + ACCOUNT_DELETION_DAYS * DAY_MS);
    const phone = await this.store.identityOf(subscriberId, IdentityKind.Phone);
    await this.tenants.runStandalone(async (tx) => {
      const taken: DeletedAccountShop[] = [];
      for (const shop of shops) taken.push(await this.takeOffline(tx, shop, ip));
      await this.store.insert(tx, { subscriberId, shops: taken, requestedAt: now, deletesAt });
      for (const shop of shops) await this.store.endSessionsIn(tx, shop.id, now);
      await this.store.endSessionsOf(tx, subscriberId, now);
      const first = shops[0];
      if (phone !== null && first) {
        await this.messaging.queueLifecycleNotice(
          tx,
          phone,
          accountDeletionStartedText(dhakaDay(deletesAt, 'bn')),
          first.id,
        );
      }
    });
    for (const shop of shops) await this.refresh(shop.id);
    return { role: 'owner', deletesAt: deletesAt.toISOString() };
  }

  /** Archived and its balance frozen (TEN-27: offline within seconds), with the state it was in kept for a cancel. */
  private async takeOffline(
    tx: Transaction,
    shop: LiveOwnedShop,
    ip: string | null,
  ): Promise<DeletedAccountShop> {
    await this.tenants.lockBalanceForUpdate(tx, shop.id);
    const info = await this.tenants.findBillingInfo(tx, shop.id);
    const state = info?.state ?? shop.state;
    if (state !== TenantState.Archived) {
      await this.tenants.setLifecycleState(tx, shop.id, TenantState.Archived, this.clock());
      await this.balance.freeze(tx, shop.id);
      await this.record(tx, shop.id, AuditAction.LifecycleStateChanged, ip, {
        from: state,
        to: TenantState.Archived,
        reason: 'account_deletion_requested',
      });
    }
    await this.record(tx, shop.id, AuditAction.AccountDeletionRequested, ip, {
      days: ACCOUNT_DELETION_DAYS,
    });
    return { tenantId: shop.id, state };
  }

  /** A cancel: the shop goes back to the state it was in, unless its deletion has begun (it can't, before day 7). */
  private async bringBack(
    tx: Transaction,
    shop: DeletedAccountShop,
    ip: string | null,
  ): Promise<void> {
    await this.tenants.lockBalanceForUpdate(tx, shop.tenantId);
    const info = await this.tenants.findBillingInfo(tx, shop.tenantId);
    if (!info || info.deletedAt !== null || info.state === TenantState.Deleted) return;
    if (info.state === TenantState.Archived && shop.state !== TenantState.Archived) {
      await this.tenants.setLifecycleState(tx, shop.tenantId, shop.state, this.clock());
      if (!LAPSED.has(shop.state) && info.suspendedAt === null) {
        await this.balance.unfreeze(tx, shop.tenantId);
      }
      await this.record(tx, shop.tenantId, AuditAction.LifecycleStateChanged, ip, {
        from: TenantState.Archived,
        to: shop.state,
        reason: 'account_deletion_cancelled',
      });
    }
    await this.record(tx, shop.tenantId, AuditAction.AccountDeletionCancelled, ip, {});
  }

  private async deleteStaffLogin(
    login: { tenantId: string; userId: string },
    ip: string | null,
  ): Promise<void> {
    await this.store.forgetStaffLogin(login.tenantId, login.userId, this.clock());
    await this.store.run((tx) =>
      this.audit.record(tx, {
        tenantId: login.tenantId,
        actorType: ActorType.User,
        actorId: login.userId,
        action: AuditAction.StaffLoginSelfDeleted,
        ip,
        targetType: 'user',
        targetId: login.userId,
        result: AuditResult.Success,
      }),
    );
  }

  private record(
    tx: Transaction,
    tenantId: string,
    action: AuditAction,
    ip: string | null,
    summary: Record<string, unknown>,
  ): Promise<void> {
    return this.audit.record(tx, {
      tenantId,
      actorType: ActorType.User,
      actorId: null, // the owner acts as the shop's owner, who has no staff row (TEN-31)
      action,
      ip,
      targetType: 'tenant',
      targetId: tenantId,
      result: AuditResult.Success,
      summary,
    });
  }

  private async refresh(tenantId: string): Promise<void> {
    this.tenantCache.invalidateTenant(tenantId); // TEN-27: offline (or back) within 5s, not the cache's 60s TTL.
    await this.edge.shopLater(tenantId); // D9-32: and the pages Cloudflare keeps.
  }

  /** The shops the account owns; during an open deletion, the ones it took (they stay the account's until day 7). */
  private async shopsOf(
    subscriberId: string,
    taken: DeletedAccountShop[] | null,
  ): Promise<LiveOwnedShop[]> {
    const live = await this.store.liveOwnedShops(subscriberId);
    if (taken === null) return live;
    const ids = new Set(taken.map((shop) => shop.tenantId));
    return live.filter((shop) => ids.has(shop.id));
  }

  private async staffCount(shops: LiveOwnedShop[]): Promise<number> {
    let total = 0;
    for (const shop of shops) total += await this.store.countStaff(shop.id);
    return total;
  }

  /** The account's phone, else its email (case 14); a staff sign-in's own row's (TEN-31). */
  private async destinationOf(asker: DeletionAsker): Promise<CodeDestination | null> {
    if (asker.staffLogin) {
      const login = await this.store.staffLoginOf(
        asker.staffLogin.tenantId,
        asker.staffLogin.userId,
      );
      if (login?.phone) return { value: login.phone, channel: ChallengeChannel.Sms };
      if (login?.email) return { value: login.email, channel: ChallengeChannel.Email };
      return null;
    }
    const phone = await this.store.identityOf(asker.subscriberId, IdentityKind.Phone);
    if (phone !== null) return { value: phone, channel: ChallengeChannel.Sms };
    const email = await this.store.identityOf(asker.subscriberId, IdentityKind.Email);
    return email !== null ? { value: email, channel: ChallengeChannel.Email } : null;
  }

  private shown(destination: CodeDestination): string {
    if (destination.channel === ChallengeChannel.Sms) return maskedPhone(destination.value);
    const [name = '', domain = ''] = destination.value.split('@');
    return `${name.slice(0, 2)}•••@${domain}`;
  }

  private codeRefused(): FieldsError {
    return new FieldsError([
      { field: 'code', problem: ServerFieldProblemCode.Incorrect, messageKey: 'CodeInvalid' },
    ]);
  }
}
