import { Module } from '@nestjs/common';
import { DrizzleShopLinkStore } from '../../database/adapters/shop-link.adapter';
import { AuditModule } from '../audit/audit.module';
import { DomainsModule } from '../domains/domains.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module';
import { EdgeCacheModule } from '../shared/edge-cache/edge-cache.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { MovedOrders } from './services/moved-orders';
import { ShopLinkTick } from './services/shop-link-tick';
import { ShopLinks } from './services/shop-links';
import { SHOP_LINK_CLOCK, SHOP_LINK_STORE } from './tokens';

// SHOP-LINK-CHANGE-DESIGN (approved by the owner 2026-12-29): a shop changes its link -- the change and its checks, the
// old links held and released, the reminder, and tracking links that find their order after an old link stops. Its
// routes live with the dashboard's and the console's own (TeamModule), its tick with the lifecycle tick.
@Module({
  imports: [
    AuditModule,
    DomainsModule,
    EdgeCacheModule,
    NotificationsModule,
    PlatformSettingsModule,
    // SlugService, HostClassifier, TenantCache, and StaffService (re-exported) for the owner's activity line.
    TenancyModule,
  ],
  providers: [
    { provide: SHOP_LINK_STORE, useClass: DrizzleShopLinkStore },
    { provide: SHOP_LINK_CLOCK, useValue: (): Date => new Date() },
    ShopLinks,
    ShopLinkTick,
    MovedOrders,
  ],
  exports: [ShopLinks, ShopLinkTick, MovedOrders],
})
export class ShopLinkModule {}
