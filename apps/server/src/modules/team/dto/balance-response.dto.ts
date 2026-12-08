import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import { ledgerEntryTypeOfRow, RateKey, TenantState, dateField } from '@lytronix/validators';

// BAL-01, BAL-04: the balance, and the top-up bounds the sheet states before a quote (the quote still holds to them).
export const balanceViewSchema = z.object({
  amount: z.string(),
  // PREPAID-PLAN A2, §12 question 2: the credits a plan gave, part of `amount`. A plan is paid with top-up credits
  // only, so the plan pay sheets say how many can pay for it; nothing else shows the split (CR-6).
  prepaid: z.string(),
  frozen: z.boolean(),
  // WAL-21 (Slice 5.7): held for open checkouts at a wallet.
  held: z.string(),
  topUpMin: z.number(),
  topUpMax: z.number(),
  // PYG-02, PYG-16: the pay-as-you-go fees charged since the 1st of this month in Asia/Dhaka.
  feesThisMonth: z.string(),
});
export class BalanceViewDto extends createZodDto(balanceViewSchema) {}

// AUTH-21: the shop's own essential-SMS usage against its plan's allowance. `null` limits mean unlimited
// (PLN-19's convention) -- a plan that never set either field falls back to the same `null`, since there's
// no established "default allowance" constant yet (unlike DEFAULT_SEATS for staff).
export const essentialSmsUsageSchema = z.object({
  monthlyUsed: z.number(),
  totalUsed: z.number(),
  monthlyLimit: z.number().nullable(),
  totalLimit: z.number().nullable(),
});
export class EssentialSmsUsageDto extends createZodDto(essentialSmsUsageSchema) {}

export const ledgerEntrySchema = z.object({
  id: z.number(),
  type: ledgerEntryTypeOfRow,
  amount: z.string(),
  units: z.string().nullable(),
  rateUsed: z.string().nullable(),
  reference: z.unknown(),
  balanceAfter: z.string(),
  createdAt: dateField(),
});
export class LedgerEntryDto extends createZodDto(ledgerEntrySchema) {}

export const ledgerPageSchema = z.object({
  entries: z.array(ledgerEntrySchema),
  nextCursor: z.number().nullable(),
});
export class LedgerPageDto extends createZodDto(ledgerPageSchema) {}

export const rateValueSchema = z.object({
  key: z.enum(RateKey),
  value: z.string(),
  effectiveFrom: dateField(),
});
export class RateValueDto extends createZodDto(rateValueSchema) {}

// RAT-05, NTC-13 (Slice 7.7): a saved rate change, with its history id for a notice of it.
export class RateChangedDto extends createZodDto(
  z.object({ ok: z.literal(true), id: z.number().int() }),
) {}

export const platformWalletSchema = z.object({
  id: z.string(),
  provider: z.string(),
  number: z.string(),
  label: z.string().nullable(),
  enabled: z.boolean(),
  displayOrder: z.number(),
  createdAt: dateField(),
});
export class PlatformWalletDto extends createZodDto(platformWalletSchema) {}

export const rateHistoryEntrySchema = z.object({
  id: z.number(),
  key: z.enum(RateKey),
  oldValue: z.string().nullable(),
  newValue: z.string(),
  changedBy: z.string().nullable(),
  changedByEmail: z.string().nullable(),
  noticeId: z.string().nullable(),
  changedAt: dateField(),
});
export class RateHistoryEntryDto extends createZodDto(rateHistoryEntrySchema) {}

// LIF-24: the operator's own tenant search result -- a leaner cut of TenantSummary (no planLimits, not
// needed by this list screen).
export const tenantSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  shopName: z.string(),
  state: z.enum(TenantState),
  suspendedAt: dateField().nullable(),
  planId: z.string().nullable(),
  planName: z.string().nullable(),
  planVersion: z.number().nullable(),
  overrideCount: z.number(),
  periodEnd: dateField().nullable(),
  // D8-24: the owner's phone, so a search by it shows which shop matched.
  ownerPhone: z.string().nullable(),
  // VISIT-COUNTER-PLAN VC-10: the last 7 days' page views, different people, Facebook previews and the last visit.
  visits: z.object({
    views: z.number(),
    people: z.number(),
    previews: z.number(),
    lastVisitAt: dateField().nullable(),
  }),
});
export class TenantSummaryDto extends createZodDto(tenantSummarySchema) {}

export const tenantSummaryPageSchema = z.object({
  entries: z.array(tenantSummarySchema),
  nextCursor: z.string().nullable(),
});
export class TenantSummaryPageDto extends createZodDto(tenantSummaryPageSchema) {}
