import { Inject, Injectable } from '@nestjs/common';
import type { LinkShopRow, Transaction } from '@lytronix/db';
import {
  ActorType,
  AuditAction,
  AuditResult,
  FieldProblemCode,
  NotificationKind,
  PlatformActorType,
  PlatformAuditAction,
  PlatformSettingKey,
  readShopLinkName,
  shopLinkDate,
  ServerFieldProblemCode,
  SHOP_LINK_HOLD_DAYS_DEFAULT,
  SHOP_LINK_WAIT_DAYS_DEFAULT,
  type OperatorShopLink,
  type OperatorShopLinkCheck,
  type ShopLinkCheck,
  type ShopLinkView,
} from '@lytronix/validators';
import { ApiError, FieldsError, type InvalidField } from '../../../common/api-error';
import { UniqueViolation } from '../../../common/errors/unique-violation';
import { shopOrigin } from '../../../common/shop-address';
import type { Env } from '../../../config/env';
import { ENV } from '../../../config/tokens';
import { AuditService } from '../../audit/services/audit.service';
import { PlatformAuditService } from '../../audit/services/platform-audit.service';
import { NOTIFICATION_LINKS } from '../../notifications/notification-words';
import { AccountNotices } from '../../notifications/services/account-notices';
import { PlatformSettingsService } from '../../platform-settings/services/platform-settings.service';
import { EdgePurges } from '../../shared/edge-cache/services/edge-purges';
import { StaffService } from '../../staff/services/staff.service';
import { SlugService } from '../../tenancy/services/slug.service';
import { TenantCache } from '../../tenancy/services/tenant-cache';
import type { ShopLinkStore } from '../ports/shop-link-store';
import { SHOP_LINK_CLOCK, SHOP_LINK_STORE } from '../tokens';
import type { ShopLinkActor } from '../types/shop-link';
import { lastDayOf, nextChangeOn, waitUntilOf, worksUntilOf } from './shop-link-days';
import { linkChangedWords } from './shop-link-words';

/** The console's two settings as they stand (SLC-3, SLC-6). */
interface LinkSettings {
  holdDays: number;
  waitDays: number;
}

/** A typed name read for one shop, before anything is written (SLC-7). */
type Reading = ShopLinkCheck & { heldBy: string | null };

/**
 * SHOP-LINK-CHANGE-DESIGN (approved by the owner 2026-12-29): a shop changes its link. The seller types a name; the link
 * is made from it by sign-up's rule. Only the owner changes it (SLC-1); the first change any time, then the wait between
 * the shop's own changes (SLC-6), except a take-back of one of its own old links still working (SLC-11). The link left
 * keeps working for the hold (SLC-3) and only this shop may take it back meanwhile (SLC-4). The console changes or renames
 * by the same rules with a reason and no wait (SLC-16). Every change: under the shop's row lock, the history row, the new
 * address on the shop's API keys, the activity line (and the console's audit entry), the owner's notice and email
 * (SLC-17), and both hosts' kept pages purged (SLC-21).
 */
@Injectable()
export class ShopLinks {
  constructor(
    @Inject(SHOP_LINK_STORE) private readonly store: ShopLinkStore,
    @Inject(SHOP_LINK_CLOCK) private readonly clock: () => Date,
    @Inject(SlugService) private readonly slugs: Pick<SlugService, 'checkAddress'>,
    @Inject(PlatformSettingsService)
    private readonly settings: Pick<PlatformSettingsService, 'current'>,
    @Inject(AccountNotices) private readonly notices: Pick<AccountNotices, 'send'>,
    @Inject(AuditService) private readonly audit: Pick<AuditService, 'record'>,
    @Inject(PlatformAuditService)
    private readonly platformAudit: Pick<PlatformAuditService, 'recordWithin'>,
    @Inject(EdgePurges) private readonly edge: Pick<EdgePurges, 'links' | 'shop'>,
    @Inject(TenantCache) private readonly cache: Pick<TenantCache, 'invalidateTenant'>,
    @Inject(StaffService) private readonly staff: Pick<StaffService, 'ownerId'>,
    @Inject(ENV) private readonly env: Pick<Env, 'NODE_ENV' | 'PLATFORM_DOMAIN'>,
  ) {}

  /** SLC-2, SLC-10: the link card. `owner` says whether the viewer may change it. */
  async view(tenantId: string, owner: boolean): Promise<ShopLinkView> {
    const now = this.clock();
    const shop = await this.shopOf(tenantId);
    const [olds, waitUntil, settings] = await Promise.all([
      this.olds(tenantId, now),
      this.store.waitUntil(tenantId),
      this.linkSettings(),
    ]);
    return {
      slug: shop.slug,
      owner,
      nextChangeOn: nextChangeOn(waitUntil, now),
      olds,
      ...settings,
    };
  }

  /** SLC-7: the live check as a name is typed. */
  async check(tenantId: string, typed: string): Promise<ShopLinkCheck> {
    const reading = await this.read(await this.shopOf(tenantId), typed);
    return { state: reading.state, slug: reading.slug, suggestion: reading.suggestion };
  }

  /**
   * SLC-9, SLC-11, SLC-19: the owner changes the link (or takes an old one back); `shopName` saves a new name with it as
   * one (a new name taking its link along).
   */
  async change(
    tenantId: string,
    typed: string,
    actor: ShopLinkActor,
    shopName: string | null = null,
  ): Promise<void> {
    const now = this.clock();
    const settings = await this.linkSettings();
    const actorUserId = actor.kind === 'owner' ? await this.staff.ownerId(tenantId) : null;
    try {
      await this.store.inShop(tenantId, async (tx) => {
        const shop = await this.lockShop(tx, tenantId);
        if (shop.deletedAt !== null) throw new ApiError('conflict', 'ShopLinkShopDeleted', {});
        const reading = await this.read(shop, typed);
        refuseUnless(reading);
        const slug = reading.slug ?? '';
        await this.store.lockName(tx, slug);
        const takeBack = reading.state === 'own_old';
        // SLC-6, SLC-11: the wait holds back the owner's own changes, never a take-back; read under the shop's lock, so a
        // second request at once finds the first one's row.
        if (actor.kind === 'owner' && !takeBack) {
          const waiting = nextChangeOn(await this.store.waitUntil(tenantId), now);
          if (waiting !== null) {
            throw new ApiError('conflict', 'ShopLinkWait', { nextChangeOn: waiting }, undefined, {
              date: shopLinkDate(waiting),
            });
          }
        }
        await this.write(tx, shop, slug, {
          actor,
          actorUserId,
          takeBack,
          shopName,
          now,
          settings,
        });
      });
    } catch (error) {
      if (error instanceof UniqueViolation) throw takenError(null);
      throw error;
    }
    this.cache.invalidateTenant(tenantId);
  }

  /** SLC-16: the console's account card. */
  async operatorView(tenantId: string): Promise<OperatorShopLink> {
    const now = this.clock();
    const shop = await this.shopOf(tenantId);
    const [olds, last, settings] = await Promise.all([
      this.olds(tenantId, now),
      this.store.lastChange(tenantId),
      this.linkSettings(),
    ]);
    return {
      shopName: shop.shopName,
      slug: shop.slug,
      lastChange: last
        ? {
            at: last.changedAt.toISOString(),
            by: last.changedByKind,
            operatorEmail: last.operatorEmail,
          }
        : null,
      olds,
      ...settings,
    };
  }

  /** SLC-16: the console's check names the shop holding a taken name. */
  async operatorCheck(tenantId: string, typed: string): Promise<OperatorShopLinkCheck> {
    const { heldBy, ...check } = await this.read(await this.shopOf(tenantId), typed);
    if (check.state !== 'taken' || check.slug === null) return { ...check, holder: null };
    const holder =
      (await this.store.liveHolder(check.slug)) ??
      (heldBy === null ? null : await this.store.holderById(heldBy));
    return {
      ...check,
      holder: holder === null ? null : { shopName: holder.shopName, slug: holder.slug },
    };
  }

  /**
   * SLC-16, SLC-19: the console renames a shop; the link made from the new name is taken along unless `typed` is null
   * ("Keep the current link") or it makes the link the shop has now.
   */
  async rename(
    tenantId: string,
    shopName: string,
    typed: string | null,
    operator: { operatorId: string; reason: string; ip: string | null },
  ): Promise<void> {
    const shop = await this.shopOf(tenantId);
    const follows = typed !== null && (await this.read(shop, typed)).state !== 'same';
    const actor: ShopLinkActor = { kind: 'operator', ...operator };
    if (follows) {
      await this.change(tenantId, typed, actor, shopName);
      return;
    }
    await this.store.inShop(tenantId, async (tx) => {
      const locked = await this.lockShop(tx, tenantId);
      if (locked.deletedAt !== null) throw new ApiError('conflict', 'ShopLinkShopDeleted', {});
      await this.store.setName(tx, tenantId, shopName);
      await this.audit.record(tx, {
        tenantId,
        actorType: ActorType.PlatformSupport,
        actorId: null,
        action: AuditAction.ShopSettingsUpdated,
        targetType: 'tenant',
        targetId: tenantId,
        result: AuditResult.Success,
        ip: operator.ip,
        summary: { shopName, reason: operator.reason },
      });
      await this.recordRename(tx, locked, shopName, null, operator);
      // D9-32: the name shows on every page of the shop.
      await this.edge.shop(tx, tenantId);
    });
    this.cache.invalidateTenant(tenantId);
  }

  /** Writes one change, under the shop's lock (the caller's transaction). */
  private async write(
    tx: Transaction,
    shop: LinkShopRow,
    slug: string,
    change: {
      actor: ShopLinkActor;
      actorUserId: string | null;
      takeBack: boolean;
      shopName: string | null;
      now: Date;
      settings: LinkSettings;
    },
  ): Promise<void> {
    const { actor, takeBack, now, settings } = change;
    const owner = actor.kind === 'owner';
    const worksUntil = worksUntilOf(now, settings.holdDays);
    // SLC-11: the old link taken back is the shop's own again, and leads nowhere.
    if (takeBack) await this.store.end(tx, shop.id, slug, now);
    await this.store.setSlug(tx, shop.id, slug, change.shopName);
    await this.store.insert(tx, {
      tenantId: shop.id,
      slug: shop.slug,
      toSlug: slug,
      kind: takeBack ? 'take_back' : 'change',
      changedByKind: actor.kind,
      changedById: owner ? actor.subscriberId : actor.operatorId,
      reason: owner ? null : actor.reason,
      changedAt: now,
      worksUntil,
      // SLC-6, SLC-11, SLC-16: only the owner's own change starts the wait.
      waitUntil: owner && !takeBack ? waitUntilOf(now, settings.waitDays) : null,
    });
    // §5: the shop's keys registered for the old address are registered for the new one beside it.
    await this.store.addWebsite(
      tx,
      shop.id,
      shopOrigin(this.env, shop.slug),
      shopOrigin(this.env, slug),
    );
    const summary = {
      from: shop.slug,
      to: slug,
      takeBack,
      by: actor.kind,
      ...(owner ? {} : { reason: actor.reason }),
    };
    // SLC-18: the shop's activity line; Lytro's change shows as "Platform support", with its reason (AUD-08).
    await this.audit.record(tx, {
      tenantId: shop.id,
      actorType: owner ? ActorType.User : ActorType.PlatformSupport,
      actorId: owner ? change.actorUserId : null,
      action: AuditAction.ShopLinkChanged,
      targetType: 'tenant',
      targetId: shop.id,
      result: AuditResult.Success,
      ip: actor.ip,
      summary,
    });
    if (!owner) {
      await this.platformAudit.recordWithin(tx, {
        actorType: PlatformActorType.Operator,
        actorId: actor.operatorId,
        action: PlatformAuditAction.ShopLinkChanged,
        targetType: 'tenant',
        targetId: shop.id,
        result: AuditResult.Success,
        ip: actor.ip,
        summary,
      });
      if (change.shopName !== null) {
        await this.recordRename(tx, shop, change.shopName, slug, actor);
      }
    }
    // SLC-17: the owner hears of every change, from any device or from Lytro: bell, push and email.
    await this.notices.send(
      tx,
      shop.id,
      NotificationKind.AccountNotice,
      linkChangedWords({
        newHost: `${slug}.${this.env.PLATFORM_DOMAIN}`,
        lastDay: lastDayOf(worksUntil),
      }),
      NOTIFICATION_LINKS.shopDetails,
      undefined,
      true,
    );
    // SLC-21: both hosts' kept pages go (the old link's now leads on; the new one's must show the shop afresh).
    await this.edge.links(tx, [shop.slug, slug]);
  }

  private async recordRename(
    tx: Transaction,
    shop: LinkShopRow,
    shopName: string,
    toSlug: string | null,
    operator: { operatorId: string; reason: string; ip: string | null },
  ): Promise<void> {
    await this.platformAudit.recordWithin(tx, {
      actorType: PlatformActorType.Operator,
      actorId: operator.operatorId,
      action: PlatformAuditAction.ShopRenamed,
      targetType: 'tenant',
      targetId: shop.id,
      result: AuditResult.Success,
      ip: operator.ip,
      summary: {
        from: shop.shopName,
        to: shopName,
        link: toSlug === null ? null : { from: shop.slug, to: toSlug },
        reason: operator.reason,
      },
    });
  }

  /** SLC-7: what a typed name is for this shop, and which shop holds it as an old link still working. */
  private async read(shop: LinkShopRow, typed: string): Promise<Reading> {
    const name = readShopLinkName(typed, this.env.PLATFORM_DOMAIN);
    if (name.state !== 'ok') {
      const state = name.state === 'empty' ? 'none' : name.state;
      return { state, slug: null, suggestion: null, heldBy: null };
    }
    const slug = name.slug;
    if (slug === shop.slug) return { state: 'same', slug, suggestion: null, heldBy: null };
    const heldBy = (await this.store.heldNames([slug], this.clock())).get(slug) ?? null;
    if (heldBy === shop.id) return { state: 'own_old', slug, suggestion: null, heldBy };
    if ((await this.store.reserved([slug])).has(slug)) {
      return { state: 'reserved', slug, suggestion: null, heldBy: null };
    }
    // Sign-up's own check (AUTH-11): free, or taken with ONE free suggestion, base-2, base-3 ...
    const address = await this.slugs.checkAddress(slug);
    if (address.ok) return { state: 'free', slug, suggestion: null, heldBy: null };
    return { state: 'taken', slug, suggestion: address.suggestion, heldBy };
  }

  private async olds(tenantId: string, now: Date): Promise<ShopLinkView['olds']> {
    const rows = await this.store.working(tenantId, now);
    return rows.map((row) => ({ slug: row.slug, lastDay: lastDayOf(row.worksUntil) }));
  }

  private async shopOf(tenantId: string): Promise<LinkShopRow> {
    const shop = await this.store.shop(tenantId);
    if (!shop) throw new ApiError('not_found', 'ShopNotFound', {});
    return shop;
  }

  private async lockShop(tx: Transaction, tenantId: string): Promise<LinkShopRow> {
    const shop = await this.store.lockShop(tx, tenantId);
    if (!shop) throw new ApiError('not_found', 'ShopNotFound', {});
    return shop;
  }

  private async linkSettings(): Promise<LinkSettings> {
    const [hold, wait] = await Promise.all([
      this.settings.current(PlatformSettingKey.ShopLinkHoldDays),
      this.settings.current(PlatformSettingKey.ShopLinkChangeWaitDays),
    ]);
    return {
      holdDays: wholeDays(hold?.value, SHOP_LINK_HOLD_DAYS_DEFAULT),
      waitDays: wholeDays(wait?.value, SHOP_LINK_WAIT_DAYS_DEFAULT),
    };
  }
}

/** A setting's whole days, or its default while the console has none set. */
function wholeDays(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : fallback;
}

/** API-16: a taken name, with the one free suggestion when there is one. */
function takenError(suggestion: string | null): FieldsError {
  return new FieldsError([
    {
      field: 'address',
      problem: ServerFieldProblemCode.Taken,
      messageKey: 'ShopLinkTaken',
      params: { suggestion: suggestion ?? '' },
    },
  ]);
}

/** SLC-7: a name the change can't take is refused on its field, in the words the check shows. */
function refuseUnless(reading: Reading): void {
  if (reading.state === 'free' || reading.state === 'own_old') return;
  if (reading.state === 'taken') throw takenError(reading.suggestion);
  const field: Record<Exclude<Reading['state'], 'free' | 'own_old' | 'taken'>, InvalidField> = {
    same: { field: 'address', problem: FieldProblemCode.NotAllowed, messageKey: 'ShopLinkSame' },
    reserved: {
      field: 'address',
      problem: FieldProblemCode.NotAllowed,
      messageKey: 'ShopLinkReserved',
    },
    email: {
      field: 'address',
      problem: FieldProblemCode.InvalidFormat,
      messageKey: 'ShopLinkEmail',
    },
    none: { field: 'address', problem: FieldProblemCode.InvalidFormat, messageKey: 'ShopLinkNone' },
    short: { field: 'address', problem: FieldProblemCode.TooShort, messageKey: 'ShopLinkShort' },
  };
  throw new FieldsError([field[reading.state]]);
}
