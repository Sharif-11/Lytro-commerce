import { Inject, Injectable } from '@nestjs/common';
import { AiProvider, type AiImportSettingsInput, PlatformSettingKey } from '@lytronix/validators';
import { PlatformSettingsService } from '../../platform-settings/services/platform-settings.service';
import type { AiImportRates } from '../rules/ai-spend';

/** FC-42: what the console sets for the AI that reads posts. */
export interface AiImportConfig extends AiImportRates {
  enabled: boolean;
  provider: AiProvider;
  model: string;
}

// FC-42 (the sketch's values): until the console says otherwise.
export const AI_IMPORT_DEFAULTS: AiImportConfig = {
  enabled: true,
  provider: AiProvider.Gemini,
  model: 'gemini-3.5-flash-lite',
  usdPerMillionIn: 0.3,
  usdPerMillionOut: 2.5,
  bdtPerUsd: 120,
  priceBdt: 0.5,
  monthlyCapUsd: 20,
};

const KEYS = {
  enabled: PlatformSettingKey.AiImportEnabled,
  provider: PlatformSettingKey.AiImportProvider,
  model: PlatformSettingKey.AiImportModel,
  usdPerMillionIn: PlatformSettingKey.AiImportUsdPerMillionIn,
  usdPerMillionOut: PlatformSettingKey.AiImportUsdPerMillionOut,
  bdtPerUsd: PlatformSettingKey.AiImportBdtPerUsd,
  priceBdt: PlatformSettingKey.AiImportPriceBdt,
  monthlyCapUsd: PlatformSettingKey.AiImportMonthlyCapUsd,
} as const;

/**
 * FACEBOOK-CONNECT-PLAN FC-42, FC-82: the AI import's settings, platform settings like address reading's. A value the
 * console never set reads as its default; one that can't be read as its kind does too.
 */
@Injectable()
export class AiImportSettings {
  constructor(
    @Inject(PlatformSettingsService) private readonly settings: PlatformSettingsService,
  ) {}

  async current(): Promise<AiImportConfig> {
    const [enabled, provider, model, usdIn, usdOut, bdtPerUsd, priceBdt, cap] = await Promise.all([
      this.settings.current(KEYS.enabled),
      this.settings.current(KEYS.provider),
      this.settings.current(KEYS.model),
      this.settings.current(KEYS.usdPerMillionIn),
      this.settings.current(KEYS.usdPerMillionOut),
      this.settings.current(KEYS.bdtPerUsd),
      this.settings.current(KEYS.priceBdt),
      this.settings.current(KEYS.monthlyCapUsd),
    ]);
    return {
      enabled: typeof enabled?.value === 'boolean' ? enabled.value : AI_IMPORT_DEFAULTS.enabled,
      provider:
        provider?.value === AiProvider.Gemini ? AiProvider.Gemini : AI_IMPORT_DEFAULTS.provider,
      model:
        typeof model?.value === 'string' && model.value !== ''
          ? model.value
          : AI_IMPORT_DEFAULTS.model,
      usdPerMillionIn: amountOf(usdIn?.value, AI_IMPORT_DEFAULTS.usdPerMillionIn),
      usdPerMillionOut: amountOf(usdOut?.value, AI_IMPORT_DEFAULTS.usdPerMillionOut),
      bdtPerUsd: amountOf(bdtPerUsd?.value, AI_IMPORT_DEFAULTS.bdtPerUsd),
      priceBdt: amountOf(priceBdt?.value, AI_IMPORT_DEFAULTS.priceBdt),
      monthlyCapUsd: amountOf(cap?.value, AI_IMPORT_DEFAULTS.monthlyCapUsd),
    };
  }

  /** FC-42: the console's save -- each value changed, each in the platform audit log with its old and new value. */
  async save(input: AiImportSettingsInput, operatorId: string): Promise<AiImportConfig> {
    const before = await this.current();
    const wanted: Record<keyof typeof KEYS, unknown> = {
      enabled: input.enabled,
      provider: AiProvider.Gemini,
      model: input.model,
      usdPerMillionIn: input.usdPerMillionIn,
      usdPerMillionOut: input.usdPerMillionOut,
      bdtPerUsd: input.bdtPerUsd,
      priceBdt: input.priceBdt,
      monthlyCapUsd: input.monthlyCapUsd,
    };
    for (const field of Object.keys(KEYS) as (keyof typeof KEYS)[]) {
      if (before[field] === wanted[field]) continue;
      await this.settings.set(KEYS[field], wanted[field], operatorId);
    }
    return this.current();
  }
}

function amountOf(value: unknown, fallback: number): number {
  const amount =
    typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(amount) && amount >= 0 ? amount : fallback;
}
