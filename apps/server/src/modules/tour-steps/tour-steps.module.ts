import { Module } from '@nestjs/common';
import { DrizzleTourStepStore } from '../../database/adapters/tour-steps.adapter';
import { IdentityModule } from '../identity/identity.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { TourStepsController } from './controllers/tour-steps.controller';
import { TourStepLog } from './services/tour-step-log';
import { TOUR_STEP_STORE } from './tokens';

// ONBOARDING-FLOW-DESIGN §7.11 (the owner, 2026-12-07): where new sellers stop in the shop's tour -- the steps its owner
// reached and what they chose, in a table of its own. Read by a query for now (§7.11), no screen.
@Module({
  imports: [IdentityModule, TenancyModule],
  controllers: [TourStepsController],
  providers: [{ provide: TOUR_STEP_STORE, useClass: DrizzleTourStepStore }, TourStepLog],
})
export class TourStepsModule {}
