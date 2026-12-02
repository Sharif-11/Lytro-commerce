import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { CreatedShopRow, Transaction } from '@lytronix/db';
import {
  ActorType,
  AuditAction,
  AuditResult,
  FieldProblemCode,
  PlatformActorType,
  PlatformAuditAction,
  SETUP_LINK_SECONDS,
  ServerFieldProblemCode,
  bdMobileNumber,
  type CreatedShopCreateInput,
} from '@lytronix/validators';
import { ApiError, FieldsError } from '../../../common/api-error';
import { UniqueViolation } from '../../../common/errors/unique-violation';
import { shopDashboardUrl, shopOrigin } from '../../../common/shop-address';
import { ENV } from '../../../config/tokens';
import type { Env } from '../../../config/env';
import { AuditService } from '../../audit/services/audit.service';
import { PlatformAuditService } from '../../audit/services/platform-audit.service';
import { PlanAssignmentService } from '../../billing/services/plan-assignment.service';
import { PlansService } from '../../billing/services/plans.service';
import { PresetService } from '../../catalogue/services/preset.service';
import { PasswordHasher } from '../../identity/services/password-hasher';
import { SlugService } from '../../tenancy/services/slug.service';
import { TenantService } from '../../tenancy/services/tenant.service';
import type { CreatedShopsStore } from '../ports/created-shops-store';
import { CREATED_SHOPS_STORE } from '../tokens';

/** CS-11: one shop Lytro created, as the console lists it; its moments as ISO strings, as every response sends them. */
export interface CreatedShopView extends Omit<
  CreatedShopRow,
  'createdAt' | 'sellerSignedInAt' | 'handedOverAt'
> {
  createdAt: string;
  sellerSignedInAt: string | null;
  handedOverAt: string | null;
  productCount: number;
  shopUrl: string;
}

/** CS-2: what the create form offers. */
export interface CreatedShopOptions {
  plans: { id: string; name: string }[];
  businessTypes: { key: string; labelEn: string; labelBn: string }[];
}

/** CS-7: the hand-over sheet's sign-in, shown once. */
export interface Handover {
  password: string;
  phone: string;
  dashboardUrl: string;
  shopUrl: string;
}

const PILOT = 'pilot';

/**
 * OPERATOR-CREATED-SHOPS-PLAN (the owner, 2026-11-30): a real shop Lytro makes for a seller from the console (CS-1,
 * CS-2), the one-time link that opens it in setup mode (CS-3), and the hand-over's temporary password (CS-7). Each is
 * recorded in the shop's Activity and the platform audit log, the password never.
 */
@Injectable()
export class CreatedShopsService {
  constructor(
    @Inject(CREATED_SHOPS_STORE) private readonly store: CreatedShopsStore,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(SlugService) private readonly slugs: SlugService,
    @Inject(PresetService) private readonly presets: PresetService,
    @Inject(PlansService) private readonly plans: PlansService,
    @Inject(PlanAssignmentService) private readonly assignments: PlanAssignmentService,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PlatformAuditService) private readonly platformAudit: PlatformAuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** CS-2: the plans a created shop may start on (Pilot first) and the shop types. */
  async options(): Promise<CreatedShopOptions> {
    const plans = (await this.plans.listAll())
      .slice()
      .sort(
        (a, b) => Number(b.name.toLowerCase() === PILOT) - Number(a.name.toLowerCase() === PILOT),
      );
    const types = await this.presets.list();
    return {
      plans: plans.map((plan) => ({ id: plan.id, name: plan.name })),
      businessTypes: types.map((type) => ({
        key: type.key,
        labelEn: type.labelEn,
        labelBn: type.labelBn,
      })),
    };
  }

  /** CS-11: every shop Lytro created and has not deleted. */
  list(): Promise<CreatedShopView[]> {
    return this.store.run(async (tx) => {
      const rows = await this.store.list(tx);
      const views: CreatedShopView[] = [];
      for (const row of rows) views.push(await this.viewOf(tx, row));
      return views;
    });
  }

  /** CS-11: one shop Lytro created, for its console page. */
  view(tenantId: string): Promise<CreatedShopView> {
    return this.store.run(async (tx) => {
      const row = await this.store.view(tx, tenantId);
      if (row === null) throw new ApiError('not_found', 'NotCreatedByLytro', {});
      return this.viewOf(tx, row);
    });
  }

  /**
   * CS-1, CS-2, CS-9, CS-10: makes the shop, with no code sent, no approval and no password. CS-13: without the
   * seller's phone when the operator leaves it out; the hand-over then asks for it.
   */
  async create(
    input: CreatedShopCreateInput,
    operatorId: string,
    ip: string | null,
  ): Promise<CreatedShopView> {
    const phone = input.phone === null ? null : this.phoneOf(input.phone);
    const address = await this.chooseAddress(input.address);
    if (!(await this.presets.list()).some((type) => type.key === input.businessType)) {
      throw new FieldsError([
        {
          field: 'businessType',
          problem: ServerFieldProblemCode.NotFound,
          messageKey: 'BusinessTypeUnknown',
        },
      ]);
    }
    try {
      const tenantId = await this.store.run(async (tx) => {
        // A shop is never attached to someone else's account (CS-1's first case).
        if (phone !== null) await this.refuseTaken(tx, phone);
        const account = await this.store.insertAccount(tx, phone);
        const shopName = input.shopName.trim();
        const created = await this.tenants.createShopForSeller(tx, {
          identityId: account.identityId,
          subscriberId: account.subscriberId,
          shopName,
          slug: address,
          ownerPhone: phone,
          ownerEmail: null,
          ownerName: shopName,
        });
        await this.tenants.setBusinessType(tx, created, input.businessType);
        // CS-12: the plan's period stays open until the seller's first sign-in starts it.
        await this.assignments.assignWithin(tx, {
          tenantId: created,
          planId: input.planId,
          expiry: null,
          reason: 'Lytro created the shop for its seller',
          operatorId,
          ip,
        });
        await this.store.insert(tx, {
          tenantId: created,
          createdBy: operatorId,
          planId: input.planId,
          planDays: input.planDays,
          ordersPaused: input.ordersPaused,
          hiddenFromSearch: input.hiddenFromSearch,
        });
        await this.record(tx, created, operatorId, ip, AuditAction.ShopCreatedByLytro, {
          planDays: input.planDays,
          ordersPaused: input.ordersPaused,
          hiddenFromSearch: input.hiddenFromSearch,
          phoneGiven: phone !== null,
        });
        return created;
      });
      return await this.view(tenantId);
    } catch (error) {
      if (error instanceof UniqueViolation) {
        if (error.target === 'phone') throw this.phoneTakenError();
        throw await this.addressTaken(address);
      }
      throw error;
    }
  }

  /**
   * CS-13 ("বদলান"): the seller's phone, given or changed before their first sign-in, with CS-1's refusal of a number
   * that already has an account. A temporary password already made stays good: it is the account's, not the number's.
   */
  async changePhone(
    tenantId: string,
    typed: string,
    operatorId: string,
    ip: string | null,
  ): Promise<CreatedShopView> {
    const phone = this.phoneOf(typed);
    try {
      await this.store.run(async (tx) => {
        await this.signedInRefused(tx, tenantId);
        const owner = await this.store.ownerPhoneOf(tx, tenantId);
        if (owner === null) throw new ApiError('not_found', 'NotCreatedByLytro', {});
        await this.givePhone(tx, tenantId, owner, phone, operatorId, ip);
      });
    } catch (error) {
      if (error instanceof UniqueViolation && error.target === 'phone') {
        throw this.phoneTakenError();
      }
      throw error;
    }
    return this.view(tenantId);
  }

  /** CS-3: the one-time link (60 seconds, burned on first use) that opens the shop's dashboard in setup mode. */
  async setupLink(
    tenantId: string,
    operatorId: string,
  ): Promise<{ url: string; expiresAt: string }> {
    const code = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SETUP_LINK_SECONDS * 1000);
    await this.store.run(async (tx) => {
      await this.signedInRefused(tx, tenantId);
      await this.store.insertLink(tx, {
        tokenHash: createHash('sha256').update(code).digest('hex'),
        tenantId,
        operatorId,
        expiresAt,
      });
    });
    return {
      url: `${shopDashboardUrl(this.env, 'auth/setup')}?code=${encodeURIComponent(code)}`,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * CS-7: makes the seller's temporary password now, replacing any earlier one; before the first sign-in only. CS-13:
   * a shop created without its seller's phone needs one first (step 1 of the sheet); it is saved in the same
   * transaction as the password, so a refused number leaves nothing made.
   */
  async handover(
    tenantId: string,
    typed: string | undefined,
    operatorId: string,
    ip: string | null,
  ): Promise<Handover> {
    const given = typed === undefined ? null : this.phoneOf(typed);
    const password = this.temporaryPassword();
    const passwordHash = await this.hasher.hash(password);
    try {
      return await this.store.run(async (tx) => {
        const row = await this.signedInRefused(tx, tenantId);
        const owner = await this.store.ownerPhoneOf(tx, tenantId);
        if (owner === null) throw new ApiError('not_found', 'NotCreatedByLytro', {});
        let phone = owner.phone;
        if (given !== null && given !== phone) {
          await this.givePhone(tx, tenantId, owner, given, operatorId, ip);
          phone = given;
        }
        if (phone === null) {
          throw new FieldsError([
            { field: 'phone', problem: FieldProblemCode.Required, messageKey: 'SellerPhoneFirst' },
          ]);
        }
        await this.store.setPassword(tx, owner.subscriberId, passwordHash);
        await this.store.markHandedOver(tx, tenantId, new Date());
        await this.record(tx, tenantId, operatorId, ip, AuditAction.ShopHandedOver, {});
        return {
          password,
          phone,
          dashboardUrl: shopDashboardUrl(this.env, '').replace(/\/$/, ''),
          shopUrl: shopOrigin(this.env, row.slug),
        };
      });
    } catch (error) {
      if (error instanceof UniqueViolation && error.target === 'phone') {
        throw this.phoneTakenError();
      }
      throw error;
    }
  }

  /** CS-13: gives or changes the seller's phone, refusing one that is already any Lytro account's; never the number logged. */
  private async givePhone(
    tx: Transaction,
    tenantId: string,
    owner: { subscriberId: string; identityId: string | null; phone: string | null },
    phone: string,
    operatorId: string,
    ip: string | null,
  ): Promise<void> {
    if (owner.phone === phone) return;
    await this.refuseTaken(tx, phone);
    await this.store.setOwnerPhone(tx, tenantId, owner, phone);
    await this.record(tx, tenantId, operatorId, ip, AuditAction.SellerPhoneSet, {
      changed: owner.phone !== null,
    });
  }

  /** CS-1: a shop is never attached to someone else's account. */
  private async refuseTaken(tx: Transaction, phone: string): Promise<void> {
    if (await this.store.phoneTaken(tx, phone)) throw this.phoneTakenError();
  }

  private phoneTakenError(): FieldsError {
    return new FieldsError([
      { field: 'phone', problem: ServerFieldProblemCode.Taken, messageKey: 'PhoneHasLytroAccount' },
    ]);
  }

  /** AUTH-02: a Bangladeshi mobile number in its one form (01XXXXXXXXX, digits together), or a field problem. */
  private phoneOf(typed: string): string {
    const phone = bdMobileNumber(typed);
    if (phone === null) {
      throw new FieldsError([{ field: 'phone', problem: FieldProblemCode.InvalidFormat }]);
    }
    return phone;
  }

  /** CS-6: setup mode and the hand-over are Lytro's only until the seller first signs in. */
  private async signedInRefused(tx: Transaction, tenantId: string): Promise<CreatedShopRow> {
    const row = await this.store.view(tx, tenantId);
    if (row === null) throw new ApiError('not_found', 'NotCreatedByLytro', {});
    if (row.sellerSignedInAt !== null) {
      throw new ApiError('conflict', 'SellerAlreadySignedIn', {});
    }
    return row;
  }

  private async viewOf(tx: Transaction, row: CreatedShopRow): Promise<CreatedShopView> {
    return {
      ...row,
      createdAt: row.createdAt.toISOString(),
      sellerSignedInAt: row.sellerSignedInAt?.toISOString() ?? null,
      handedOverAt: row.handedOverAt?.toISOString() ?? null,
      productCount: await this.store.productCount(tx, row.tenantId),
      shopUrl: shopOrigin(this.env, row.slug),
    };
  }

  private async record(
    tx: Transaction,
    tenantId: string,
    operatorId: string,
    ip: string | null,
    action:
      AuditAction.ShopCreatedByLytro | AuditAction.ShopHandedOver | AuditAction.SellerPhoneSet,
    summary: Record<string, unknown>,
  ): Promise<void> {
    await this.audit.record(tx, {
      tenantId,
      actorType: ActorType.PlatformSupport,
      actorId: operatorId,
      action,
      ip,
      targetType: 'tenant',
      targetId: tenantId,
      result: AuditResult.Success,
      summary,
    });
    await this.platformAudit.recordWithin(tx, {
      actorType: PlatformActorType.Operator,
      actorId: operatorId,
      action:
        action === AuditAction.ShopCreatedByLytro
          ? PlatformAuditAction.ShopCreatedByLytro
          : action === AuditAction.SellerPhoneSet
            ? PlatformAuditAction.SellerPhoneSet
            : PlatformAuditAction.ShopHandedOver,
      targetType: 'tenant',
      targetId: tenantId,
      result: AuditResult.Success,
      ip,
      summary,
    });
  }

  /** AUTH-11: the typed address, checked as sign-up checks it. */
  private async chooseAddress(typed: string): Promise<string> {
    const check = await this.slugs.checkAddress(typed.trim());
    if (check.ok) return check.address;
    if (check.reason === 'format') {
      throw new FieldsError([{ field: 'address', problem: FieldProblemCode.InvalidFormat }]);
    }
    throw this.addressTakenWith(check.suggestion);
  }

  private async addressTaken(address: string): Promise<FieldsError> {
    return this.addressTakenWith(await this.slugs.suggest(address));
  }

  private addressTakenWith(suggestion: string | null): FieldsError {
    return new FieldsError(
      [
        {
          field: 'address',
          problem: ServerFieldProblemCode.Taken,
          ...(suggestion === null
            ? { messageKey: 'AddressTaken' as const }
            : { messageKey: 'AddressTakenTry' as const, params: { suggestion } }),
        },
      ],
      'conflict',
      { suggestion },
    );
  }

  /** CS-7: a password a seller can read out and type: Lytro-4827-Bkm style, random every time. */
  private temporaryPassword(): string {
    const letters = 'abcdefghjkmnpqrstuvwxyz';
    const pick = (): string => letters[randomInt(letters.length)] ?? 'k';
    const digits = String(randomInt(1000, 10000));
    const tail = `${pick().toUpperCase()}${pick()}${pick()}`;
    return `Lytro-${digits}-${tail}`;
  }
}
