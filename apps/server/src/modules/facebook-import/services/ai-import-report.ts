import { Inject, Injectable } from '@nestjs/common';
import type {
  AiImportReportView,
  AiImportSettingsInput,
  AiImportSettingsView,
} from '@lytronix/validators';
import { dhakaDate, dhakaDayStart } from '../../../common/time';
import { TenantSummaries } from '../../tenancy/services/tenant-summaries.service';
import { FACEBOOK_IMPORT_STORE } from '../ports/facebook-import-ports';
import type { FacebookImportStore } from '../ports/facebook-import-store';
import { AiImportSettings } from './ai-import-settings';
import { AiImportSpend } from './ai-import-spend';

/**
 * FACEBOOK-CONNECT-PLAN FC-42, FC-44, FC-65: the console's AI import settings with this month's spend against Lytro's
 * cap, and the spend report: per shop and month, the posts the AI read, what they really cost (by Gemini's own token
 * counts) and what was charged, from the plan's free taka and from the balance.
 */
@Injectable()
export class AiImportReport {
  constructor(
    @Inject(FACEBOOK_IMPORT_STORE) private readonly store: FacebookImportStore,
    @Inject(AiImportSettings) private readonly config: AiImportSettings,
    @Inject(AiImportSpend) private readonly spend: AiImportSpend,
    @Inject(TenantSummaries) private readonly tenants: TenantSummaries,
  ) {}

  async settings(now: Date = new Date()): Promise<AiImportSettingsView> {
    const config = await this.config.current();
    return { ...config, spentThisMonthUsd: round(await this.spend.spentThisMonthUsd(now), 4) };
  }

  async save(input: AiImportSettingsInput, operatorId: string): Promise<AiImportSettingsView> {
    await this.config.save(input, operatorId);
    return this.settings();
  }

  /** FC-44: one month in Asia/Dhaka, this one unless another is named. */
  async month(month: string | undefined, now: Date = new Date()): Promise<AiImportReportView> {
    const name = month ?? dhakaDate(now).slice(0, 7);
    const [year, monthNumber] = name.split('-').map(Number) as [number, number];
    const next =
      monthNumber === 12
        ? `${String(year + 1)}-01`
        : `${String(year)}-${String(monthNumber + 1).padStart(2, '0')}`;
    const rows = await this.store.runControl((tx) =>
      this.store.spendSince(tx, dhakaDayStart(`${name}-01`), dhakaDayStart(`${next}-01`)),
    );
    const shops = await Promise.all(rows.map((row) => this.tenants.findById(row.tenantId)));
    const sum = (pick: (row: (typeof rows)[number]) => string) =>
      rows.reduce((total, row) => total + Number(pick(row)), 0);
    return {
      month: name,
      capUsd: (await this.config.current()).monthlyCapUsd,
      rows: rows
        .map((row, index) => ({
          tenantId: row.tenantId,
          shopName: shops[index]?.shopName ?? '',
          slug: shops[index]?.slug ?? '',
          planName: shops[index]?.planName ?? null,
          posts: row.posts,
          costUsd: round(Number(row.costUsd), 4).toFixed(4),
          costBdt: round(Number(row.costBdt), 2).toFixed(2),
          fromAllowanceBdt: round(Number(row.fromAllowanceBdt), 2).toFixed(2),
          fromBalanceBdt: round(Number(row.fromBalanceBdt), 2).toFixed(2),
        }))
        .sort((a, b) => b.posts - a.posts),
      totals: {
        posts: rows.reduce((total, row) => total + row.posts, 0),
        costUsd: round(
          sum((row) => row.costUsd),
          4,
        ).toFixed(4),
        costBdt: round(
          sum((row) => row.costBdt),
          2,
        ).toFixed(2),
        fromAllowanceBdt: round(
          sum((row) => row.fromAllowanceBdt),
          2,
        ).toFixed(2),
        fromBalanceBdt: round(
          sum((row) => row.fromBalanceBdt),
          2,
        ).toFixed(2),
      },
    };
  }
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}
