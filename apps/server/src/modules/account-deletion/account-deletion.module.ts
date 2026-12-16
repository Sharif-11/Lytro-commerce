import { Module } from '@nestjs/common';
import { ClientIp } from '../../common/client-ip';
import { DrizzleAccountDeletionStore } from '../../database/adapters/account-deletion.adapter';
import { AuditModule } from '../audit/audit.module';
import { BalanceModule } from '../balance/balance.module';
import { BillingModule } from '../billing/billing.module';
import { IdentityModule } from '../identity/identity.module';
import { EdgeCacheModule } from '../shared/edge-cache/edge-cache.module';
import { MessagingModule } from '../shared/messaging/messaging.module';
import { OperatorModule } from '../operator/operator.module';
import { StaffModule } from '../staff/staff.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { AccountDeletionController } from './controllers/account-deletion.controller';
import { MeDeletionController } from './controllers/me-deletion.controller';
import { OperatorAccountDeletionController } from './controllers/operator-account-deletion.controller';
import { AccountDeletionService } from './services/account-deletion.service';
import { AccountDeletionTick } from './services/account-deletion-tick';
import { AccountDeletionTickets } from './services/account-deletion-tickets';
import { AccountEraser } from './services/account-eraser';
import { ACCOUNT_DELETION_CLOCK, ACCOUNT_DELETION_STORE } from './tokens';

// PLAY-RELEASE-PLAN §1 (the owner, 2026-12-14/15): deleting an account, from the app (DL-01 to DL-11) and from
// lytro.app/delete-account; the day-7 step runs on the lifecycle tick, so the tick is exported.
@Module({
  imports: [
    AuditModule,
    BalanceModule,
    BillingModule,
    EdgeCacheModule,
    IdentityModule,
    MessagingModule,
    OperatorModule,
    StaffModule,
    TenancyModule,
  ],
  controllers: [MeDeletionController, AccountDeletionController, OperatorAccountDeletionController],
  providers: [
    { provide: ACCOUNT_DELETION_STORE, useClass: DrizzleAccountDeletionStore },
    { provide: ACCOUNT_DELETION_CLOCK, useValue: (): Date => new Date() },
    ClientIp,
    AccountDeletionTickets,
    AccountEraser,
    AccountDeletionService,
    AccountDeletionTick,
  ],
  exports: [AccountDeletionTick],
})
export class AccountDeletionModule {}
