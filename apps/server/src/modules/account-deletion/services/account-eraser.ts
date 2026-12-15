import { Inject, Injectable } from '@nestjs/common';
import { StaffService } from '../../staff/services/staff.service';
import type { AccountDeletionStore } from '../ports/account-deletion-store';
import { ACCOUNT_DELETION_CLOCK, ACCOUNT_DELETION_STORE } from '../tokens';

/**
 * PLAY-RELEASE-PLAN §1.1 (cases 3, 4, 11, 12): the account itself goes. Its staff place in another shop, if any, becomes
 * an anonymous former staff row (the shop's history stays whole), then nothing can sign in to the account again: its
 * sign-in ways are freed for a brand-new account, its password and sessions end. Its shops are the caller's.
 */
@Injectable()
export class AccountEraser {
  constructor(
    @Inject(ACCOUNT_DELETION_STORE) private readonly store: AccountDeletionStore,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(ACCOUNT_DELETION_CLOCK) private readonly clock: () => Date,
  ) {}

  async erase(subscriberId: string): Promise<void> {
    const now = this.clock();
    const staffShop = await this.staff.staffShopOf(subscriberId);
    if (staffShop) await this.store.forgetStaffLogin(staffShop.tenantId, staffShop.userId, now);
    await this.store.run((tx) => this.store.makeAnonymous(tx, subscriberId, now));
  }
}
