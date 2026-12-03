import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  ChallengeChannel,
  ChallengeKind,
  IdentityKind,
  FieldProblemCode,
  ServerFieldProblemCode,
} from '@lytronix/validators';
import { ApiError, FieldsError } from '../../../common/api-error';
import { UniqueViolation } from '../../../common/errors/unique-violation';
import { EmailFormat } from './email-format';
import type { CodeAsker } from './human-check';
import { OneTimeCodeService } from './one-time-code.service';
import { OauthService } from './oauth.service';
import type { OauthAttached } from '../types/oauth';
import { PhoneNumberFormat } from './phone-number-format';
import { SignInLockout } from './sign-in-lockout';
import { SIGNUP_GATEWAY } from '../tokens';
import { SmsSettingsService } from '../../sms-events/services/sms-settings.service';
import { StaffService } from '../../staff/services/staff.service';
import type { SignupGateway } from '../ports/signup-gateway';
import type { CodeIssued } from '../types/code-issued';
import type { IdentityDestination as Destination } from '../types/identity-destination';

/** The identities of a signed-in account: list, add and remove them (AUTH-08, AUTH-26). */
@Injectable()
export class IdentitiesService {
  constructor(
    @Inject(SIGNUP_GATEWAY) private readonly gateway: SignupGateway,
    @Inject(OneTimeCodeService) private readonly codes: OneTimeCodeService,
    @Inject(SignInLockout) private readonly lockout: SignInLockout,
    @Inject(PhoneNumberFormat) private readonly phoneFormat: PhoneNumberFormat,
    @Inject(EmailFormat) private readonly emailFormat: EmailFormat,
    @Inject(OauthService) private readonly oauth: OauthService,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(SmsSettingsService) private readonly sms: SmsSettingsService,
  ) {}

  list(subscriberId: string): Promise<{ id: string; kind: IdentityKind; value: string }[]> {
    return this.gateway.run((tx) => this.gateway.listIdentities(tx, subscriberId));
  }

  /** AUTH-28 (amended 2026-10-31), TVR-01: whether the account has a verified phone, which opening a shop needs. */
  hasPhone(subscriberId: string): Promise<boolean> {
    return this.gateway.run(
      async (tx) => (await this.gateway.findPhoneIdentityOf(tx, subscriberId)) !== null,
    );
  }

  requestCode(
    kind: 'phone' | 'email',
    value: string,
    asker: CodeAsker = { ip: null },
  ): Promise<CodeIssued> {
    const target = this.destination(kind, value);
    return this.codes.issue(target.destination, target.channel, ChallengeKind.Signin, {
      ip: asker.ip,
      ipCap: asker.ipCap,
    });
  }

  async verifyAdd(
    subscriberId: string,
    kind: 'phone' | 'email',
    value: string,
    code: string,
  ): Promise<OauthAttached> {
    const target = this.destination(kind, value);
    await this.lockout.refuseIfLocked(subscriberId);

    let challengeId: string;
    try {
      challengeId = await this.codes.verify(
        target.destination,
        target.channel,
        code,
        ChallengeKind.Signin,
      );
    } catch (error) {
      if (error instanceof ApiError && error.code === 'validation_error') {
        await this.lockout.recordFailure(subscriberId, null);
      }
      throw error;
    }

    try {
      await this.gateway.run(async (tx) => {
        const consumed = await this.gateway.consumeChallenge(tx, challengeId, new Date());
        if (!consumed) {
          throw new FieldsError([
            {
              field: 'code',
              problem: ServerFieldProblemCode.AlreadyUsed,
              messageKey: 'CodeAlreadyUsed',
            },
          ]);
        }
        const holder = await this.gateway.findSubscriberByIdentity(
          tx,
          target.identityKind,
          target.destination,
        );
        if (holder !== null) throw this.cannotAdd();
        await this.gateway.insertIdentity(tx, {
          subscriberId,
          kind: target.identityKind,
          value: target.destination,
          verifiedAt: new Date(),
        });
      });
    } catch (error) {
      if (error instanceof UniqueViolation) throw this.cannotAdd();
      throw error;
    }
    // NTF-06 (Slice 7.3): the shops this person owns send their notices to the email just added.
    if (kind === 'email') await this.staff.followOwnerEmail(subscriberId, target.destination);
    // TENANT-DASHBOARD-DESIGN §7.35 (2026-12-03): an owner who signed up with no phone gave one: their shops' owner SMS
    // go to it, the new-order SMS on.
    if (kind === 'phone') {
      const shops = await this.staff.followOwnerPhone(subscriberId, target.destination);
      for (const tenantId of shops) await this.sms.newOrdersToOwner(tenantId);
    }
    return { attached: target.identityKind };
  }

  startProviderAdd(subscriberId: string, provider: string): Promise<{ url: string }> {
    return this.oauth.start(provider, subscriberId);
  }

  async remove(subscriberId: string, identityId: string): Promise<void> {
    if (!z.guid().safeParse(identityId).success)
      throw new ApiError('not_found', 'PageNotFound', {});
    let emailLeft: string | null | undefined;
    const outcome = await this.gateway.run(async (tx) => {
      const identities = await this.gateway.listIdentities(tx, subscriberId);
      const removing = identities.find((identity) => identity.id === identityId);
      if (!removing) return 'not_found' as const;
      // AUTH-26: an account always keeps at least one way in.
      if (identities.length <= 1) return 'last' as const;
      if (removing.kind === IdentityKind.Email) {
        emailLeft =
          identities
            .filter(
              (identity) => identity.kind === IdentityKind.Email && identity.id !== identityId,
            )
            .at(-1)?.value ?? null;
      }
      return this.gateway.deleteIdentity(tx, subscriberId, identityId);
    });
    // NTF-06 (Slice 7.3): an email gone, so the shops this person owns send to the one left, or to none.
    if (outcome === 'deleted' && emailLeft !== undefined) {
      await this.staff.followOwnerEmail(subscriberId, emailLeft);
    }
    if (outcome === 'not_found') throw new ApiError('not_found', 'PageNotFound', {});
    if (outcome === 'last') {
      throw new ApiError('conflict', 'IdentityKeepOneSignIn', {});
    }
    if (outcome === 'owns_shop') {
      throw new ApiError('conflict', 'IdentityOwnsShop', {});
    }
  }

  private destination(kind: 'phone' | 'email', value: string): Destination {
    if (kind === 'phone') {
      const phone = this.phoneFormat.normalize(value);
      if (!phone) {
        throw new FieldsError([
          { field: 'value', problem: FieldProblemCode.InvalidFormat, wordedAs: 'phone' },
        ]);
      }
      return {
        destination: phone,
        channel: ChallengeChannel.Sms,
        identityKind: IdentityKind.Phone,
      };
    }
    const email = this.emailFormat.normalize(value);
    if (!email) {
      throw new FieldsError([{ field: 'value', problem: FieldProblemCode.InvalidEmail }]);
    }
    return {
      destination: email,
      channel: ChallengeChannel.Email,
      identityKind: IdentityKind.Email,
    };
  }

  private cannotAdd(): ApiError {
    return new ApiError('conflict', 'AccountCannotBeAdded', {});
  }
}
