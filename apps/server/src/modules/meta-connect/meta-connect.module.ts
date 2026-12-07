import { Module } from '@nestjs/common';
import { ClientIp } from '../../common/client-ip';
import { DrizzleMetaConnectionStore } from '../../database/adapters/meta-connections.adapter';
import { CatalogueModule } from '../catalogue/catalogue.module';
import { IdentityModule } from '../identity/identity.module';
import { OperatorModule } from '../operator/operator.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { PublicApiModule } from '../public-api/public-api.module';
import { StaffModule } from '../staff/staff.module';
import { CatalogueRequest } from '../team/services/catalogue-request';
import { TenancyModule } from '../tenancy/tenancy.module';
import { MetaConnectionController } from './controllers/meta-connection.controller';
import { MetaWebhooksController } from './controllers/meta-webhooks.controller';
import { OperatorMetaController } from './controllers/operator-meta.controller';
import { GraphMetaGraph } from './services/graph-meta-graph';
import { MetaConnectService } from './services/meta-connect.service';
import { MetaConnectSettings } from './services/meta-connect-settings';
import { META_CONNECTION_STORE, META_GRAPH } from './tokens';

// FACEBOOK-CONNECT-PLAN PR 1: a shop connects its own Facebook page; the Pixel, server events and catalogue are set by
// themselves.
@Module({
  imports: [
    PlatformSettingsModule,
    PublicApiModule,
    CatalogueModule,
    IdentityModule,
    StaffModule,
    TenancyModule,
    OperatorModule,
  ],
  controllers: [MetaConnectionController, MetaWebhooksController, OperatorMetaController],
  providers: [
    MetaConnectSettings,
    MetaConnectService,
    CatalogueRequest,
    ClientIp,
    { provide: META_GRAPH, useClass: GraphMetaGraph },
    { provide: META_CONNECTION_STORE, useClass: DrizzleMetaConnectionStore },
  ],
  exports: [MetaConnectService, MetaConnectSettings],
})
export class MetaConnectModule {}
