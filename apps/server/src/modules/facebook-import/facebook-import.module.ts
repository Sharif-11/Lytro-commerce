import { Module } from '@nestjs/common';
import type { Env } from '../../config/env';
import { ENV } from '../../config/tokens';
import { DrizzleFacebookImportStore } from '../../database/adapters/facebook-import.adapter';
import type { AiFetch } from '../address-reads/providers/gemini-address-reader';
import { BalanceModule } from '../balance/balance.module';
import { CatalogueModule } from '../catalogue/catalogue.module';
import { IdentityModule } from '../identity/identity.module';
import { MediaModule } from '../media/media.module';
import { MetaConnectModule } from '../meta-connect/meta-connect.module';
import { OperatorModule } from '../operator/operator.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { OutsideCalls } from '../shared/outside-calls/services/outside-calls';
import { QueueModule } from '../shared/queue/queue.module';
import { StaffModule } from '../staff/staff.module';
import { CatalogueRequest } from '../team/services/catalogue-request';
import { ClientIp } from '../../common/client-ip';
import { TenancyModule } from '../tenancy/tenancy.module';
import { UsageWarningsModule } from '../usage-warnings/usage-warnings.module';
import { FacebookImportController } from './controllers/facebook-import.controller';
import { OperatorAiImportController } from './controllers/operator-ai-import.controller';
import {
  FACEBOOK_IMPORT_STORE,
  FACEBOOK_PAGE_POSTS,
  POST_READER,
} from './ports/facebook-import-ports';
import { GraphPagePosts } from './providers/graph-page-posts';
import { postReaderFor } from './providers/post-reader-choice';
import { AiImportReport } from './services/ai-import-report';
import { AiImportSettings } from './services/ai-import-settings';
import { AiImportSpend } from './services/ai-import-spend';
import { FacebookImportRunner } from './services/facebook-import-runner';
import { FacebookImportService } from './services/facebook-import.service';
import { ImportOverLimit } from './services/import-over-limit';
import { PostMedia } from './services/post-media';

const POST_AI_FETCH = Symbol('POST_AI_FETCH');

// FACEBOOK-CONNECT-PLAN PR 2 (FC-20 to FC-83): products from the seller's own Facebook page posts, read by the AI where
// the shop's plan, balance and Lytro's cap allow, checked in code, and by the free rules otherwise.
@Module({
  imports: [
    BalanceModule,
    CatalogueModule,
    IdentityModule,
    MediaModule,
    MetaConnectModule,
    OperatorModule,
    PlatformSettingsModule,
    QueueModule,
    StaffModule,
    TenancyModule,
    UsageWarningsModule,
  ],
  controllers: [FacebookImportController, OperatorAiImportController],
  providers: [
    { provide: FACEBOOK_IMPORT_STORE, useClass: DrizzleFacebookImportStore },
    { provide: FACEBOOK_PAGE_POSTS, useClass: GraphPagePosts },
    { provide: POST_AI_FETCH, useValue: ((input, init) => fetch(input, init)) satisfies AiFetch },
    {
      provide: POST_READER,
      inject: [ENV, POST_AI_FETCH, OutsideCalls],
      useFactory: (env: Env, fetchAi: AiFetch, outside: OutsideCalls) =>
        postReaderFor(env, fetchAi, outside.breaker('gemini')),
    },
    AiImportSettings,
    AiImportSpend,
    AiImportReport,
    PostMedia,
    FacebookImportRunner,
    ImportOverLimit,
    FacebookImportService,
    CatalogueRequest,
    ClientIp,
  ],
  exports: [FacebookImportRunner, FACEBOOK_IMPORT_STORE],
})
export class FacebookImportModule {}
