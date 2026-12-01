import { Module } from '@nestjs/common';
import { DrizzleSessionStore } from '../../database/adapters/session.adapter';
import { SESSION_STORE } from '../identity/tokens';
import { TenancyModule } from '../tenancy/tenancy.module';
import { SamplePreviewTokens } from './services/sample-preview-tokens';
import { SamplePreviews } from './services/sample-previews';
import { SAMPLES_CLOCK } from './tokens';

// ONBOARDING-FLOW-DESIGN §7.2: the seller's preview of their own shop with its sample products. It reads sessions and
// the shop's members directly (the session rows' own store, and TEN-31's rule, membershipIn) rather than importing the
// identity module: the public API uses it, and identity leads back to the public API (through billing).
@Module({
  imports: [TenancyModule],
  providers: [
    { provide: SESSION_STORE, useClass: DrizzleSessionStore },
    { provide: SAMPLES_CLOCK, useValue: (): Date => new Date() },
    SamplePreviewTokens,
    SamplePreviews,
  ],
  exports: [SamplePreviews],
})
export class SamplesModule {}
