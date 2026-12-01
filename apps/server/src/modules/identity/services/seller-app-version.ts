import { Inject, Injectable } from '@nestjs/common';
import { PlatformSettingKey, SELLER_APP_MIN_VERSION } from '@lytronix/validators';
import { PlatformSettingsService } from '../../platform-settings/services/platform-settings.service';

/**
 * SELLER-APP-PLAN SA-16 (Slice SA.1): the oldest seller app version the server still serves -- the operator's setting,
 * else SELLER_APP_MIN_VERSION. The app reads it from GET /me, which it asks at start, and an older copy shows only its
 * Update screen, so a release that changes native code never leaves an old phone half-working.
 */
@Injectable()
export class SellerAppVersion {
  constructor(
    @Inject(PlatformSettingsService) private readonly settings: PlatformSettingsService,
  ) {}

  async lowest(): Promise<string> {
    const setting = await this.settings.current(PlatformSettingKey.SellerAppMinVersion);
    return typeof setting?.value === 'string' ? setting.value : SELLER_APP_MIN_VERSION;
  }
}
