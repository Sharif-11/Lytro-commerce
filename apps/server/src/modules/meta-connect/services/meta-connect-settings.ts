import { Inject, Injectable } from '@nestjs/common';
import {
  META_CONNECT_VISIBILITIES,
  type MetaConnectVisibility,
  PlatformSettingKey,
} from '@lytronix/validators';
import type { Env } from '../../../config/env';
import { ENV } from '../../../config/tokens';
import { PlatformSettingsService } from '../../platform-settings/services/platform-settings.service';

/** FC-40: Lytro's Meta app as the console set it, and whether the secret is on the server. */
export interface MetaAppConfig {
  appId: string | null;
  configId: string | null;
  visibility: MetaConnectVisibility;
  shops: string[];
  secretSet: boolean;
}

// A digits-only setting may read back as a number (the jsonb column parses it again); Meta's app and configuration IDs are
// within a safe integer, so it reads back exactly.
const text = (value: unknown): string | null => {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? String(value) : null;
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
};

/**
 * FACEBOOK-CONNECT-PLAN FC-40: Lytro's Meta app -- its ID and Business Login's configuration ID (platform settings the
 * console edits), its secret (META_APP_SECRET, only on the server), and who sees "Facebook কানেক্ট করুন": off, only
 * the listed shops (by link), or every shop. Connect is offered only when all three are set.
 */
@Injectable()
export class MetaConnectSettings {
  constructor(
    @Inject(PlatformSettingsService) private readonly settings: PlatformSettingsService,
    @Inject(ENV) private readonly env: Pick<Env, 'META_APP_SECRET' | 'META_GRAPH_VERSION'>,
  ) {}

  async config(): Promise<MetaAppConfig> {
    const [appId, configId, visibility, shops] = await Promise.all([
      this.settings.current(PlatformSettingKey.MetaAppId),
      this.settings.current(PlatformSettingKey.MetaLoginConfigId),
      this.settings.current(PlatformSettingKey.MetaConnectVisibility),
      this.settings.current(PlatformSettingKey.MetaConnectShops),
    ]);
    const shown = visibility?.value;
    return {
      appId: text(appId?.value),
      configId: text(configId?.value),
      visibility: (META_CONNECT_VISIBILITIES as readonly unknown[]).includes(shown)
        ? (shown as MetaConnectVisibility)
        : 'listed',
      shops: Array.isArray(shops?.value)
        ? shops.value.filter((each): each is string => typeof each === 'string')
        : [],
      secretSet: this.secret() !== null,
    };
  }

  /** The app secret, read only where a call to Meta needs it; never logged or returned. */
  secret(): string | null {
    return this.env.META_APP_SECRET ?? null;
  }

  graphVersion(): string {
    return this.env.META_GRAPH_VERSION;
  }
}
