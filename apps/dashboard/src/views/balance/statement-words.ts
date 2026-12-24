import { LedgerEntryType } from '@lytronix/validators';
import { formatRate } from '@lytronix/ui';
import type { IconName } from '@/components/icon';
import { readLedgerReference } from '@/lib/ledger-reference';
import { credits } from '@/lib/money';
import type { LedgerEntry } from '@/types/balance';
import type { BillingPayment } from '@/types/billing';

type T = (key: string, options?: Record<string, unknown>) => string;

/**
 * The statement's chips (TENANT-DASHBOARD-DESIGN §7.11, decided for 11.5b): All, Top-ups, SMS, Fees and Plan, each read
 * with every ledger type it covers at once (`type=a,b`, Slice 11.5a.3). Chat AI joins when its phase comes.
 */
export const STATEMENT_CHIPS: readonly { key: string; types: readonly LedgerEntryType[] }[] = [
  { key: 'all', types: [] },
  { key: 'topUps', types: [LedgerEntryType.TopUp] },
  { key: 'sms', types: [LedgerEntryType.Sms] },
  {
    key: 'fees',
    types: [
      LedgerEntryType.OrderFee,
      LedgerEntryType.OrderUnlock,
      LedgerEntryType.ApiRequests,
      LedgerEntryType.ProductFee,
      LedgerEntryType.VerificationFee,
      LedgerEntryType.Extraction,
      LedgerEntryType.FraudCheck,
      // OVER-QUOTA-ORDERS-DESIGN: past the plan's limits.
      LedgerEntryType.QuotaUnlock,
      LedgerEntryType.StorageOver,
      LedgerEntryType.SeatOver,
      LedgerEntryType.PlanOverLimit,
    ],
  },
  { key: 'plan', types: [LedgerEntryType.PlanPayment, LedgerEntryType.Addon] },
];

/** A row's lead, as the sketch draws them: SMS, a top-up's plus, and the percent of a charge. */
export function entryIcon(entry: LedgerEntry): IconName {
  if (entry.type === LedgerEntryType.Sms) return 'sms';
  if (entry.type === LedgerEntryType.TopUp) return 'plus';
  // OQ-16 (the sketch's `pp99-credit` rows): an unlock leads with the open padlock.
  if (entry.type === LedgerEntryType.QuotaUnlock) return 'lockOpen';
  return 'percent';
}

/**
 * What a row says it was (decided for 11.5b): "Top-up · TrxID 9F2KQ7" (a bank transfer's "Reference …", the owner,
 * 2026-11-11), "Plan · Starter · 1 month", "Add-on · 500 products", "Support adjustment · {reason}", "Carried over
 * from your earlier shop", and each charge's own word. The payment a top-up, plan or add-on row came from is read from
 * Billing's list when it is there.
 */
export function entryTitle(
  entry: LedgerEntry,
  t: T,
  language: string,
  payment: BillingPayment | undefined,
): string {
  const word = t(`row.${entry.type}`);
  const reference = readLedgerReference(entry.reference);
  switch (entry.type) {
    case LedgerEntryType.TopUp:
      // RF-6: the part of a renewal's one payment that paid its extra.
      if (reference.kind === 'over_limit_payment') return t('oq.rowFromRenewal');
      return payment?.transactionId
        ? `${word} · ${t(payment.method === 'bank' ? 'trxRef' : 'trx', { trx: payment.transactionId })}`
        : word;
    case LedgerEntryType.PlanPayment: {
      if (!payment?.planName) return word;
      const term = payment.billingTerm
        ? language === 'bn'
          ? payment.billingTerm.labelBn
          : payment.billingTerm.labelEn
        : null;
      return [word, payment.planName, term].filter(Boolean).join(' · ');
    }
    case LedgerEntryType.Addon: {
      const addon = payment?.addons[0];
      if (!addon) return word;
      return `${word} · ${language === 'bn' ? addon.labelBn : addon.labelEn}`;
    }
    case LedgerEntryType.Adjustment:
      return reference.reason ? `${word} · ${reference.reason}` : word;
    // FACEBOOK-CONNECT-PLAN FC-67, FC-81: an import's AI-read posts are one line, "AI ইমপোর্ট · ২০টা পোস্ট".
    case LedgerEntryType.Ai:
      return reference.kind === 'facebook_import'
        ? t('aiImportPosts', { count: Number(entry.units ?? '1') })
        : word;
    case LedgerEntryType.OrderUnlock:
      return reference.step === 'phone'
        ? `${word} · ${t('unlockPhone')}`
        : reference.step === 'confirm'
          ? `${word} · ${t('unlockConfirm')}`
          : word;
    // OVER-QUOTA-ORDERS-DESIGN (the sketch's `pp99-credit`): "অর্ডার আনলক · #261130-0007", the extra product, its MB,
    // the seat, and each renewal's extra by what it was for.
    case LedgerEntryType.QuotaUnlock:
      return reference.orderNumber ? `${word} · #${reference.orderNumber}` : word;
    case LedgerEntryType.ProductFee:
      return reference.kind === 'over_limit' ? t('oq.rowProductOver') : word;
    case LedgerEntryType.StorageOver:
      return reference.mb !== undefined ? t('oq.rowStorageMb', { mb: reference.mb }) : word;
    case LedgerEntryType.PlanOverLimit:
      return reference.key === 'products'
        ? t('oq.rowRenewProducts')
        : reference.key === 'storage_mb'
          ? t('oq.rowRenewStorage')
          : reference.key === 'staff'
            ? t('oq.rowRenewStaff')
            : word;
    default:
      return word;
  }
}

/** A row's second line: units at the rate when it was a metered charge ("2 × ৳0.55"), then the time. */
export function entryDetail(entry: LedgerEntry, t: T, time: string, language: string): string {
  // FC-67 (sketch `fc-balance`): "ফেসবুক পেজ থেকে · 20 × 50 ক্রেডিট · 14:40"; the rate in credits (CR-4).
  if (isAiImport(entry) && entry.units !== null && entry.rateUsed !== null) {
    return `${t('aiImportFrom', { units: formatRate(entry.units), rate: credits(entry.rateUsed, language) })} · ${time}`;
  }
  const units =
    entry.units !== null && entry.rateUsed !== null
      ? t('unitsAtRate', {
          units: formatRate(entry.units),
          rate: credits(entry.rateUsed, language),
        })
      : null;
  return units ? `${units} · ${time}` : time;
}

/** FC-67: an AI-read Facebook post's charge. */
export function isAiImport(entry: LedgerEntry): boolean {
  return (
    entry.type === LedgerEntryType.Ai &&
    readLedgerReference(entry.reference).kind === 'facebook_import'
  );
}

/**
 * FACEBOOK-CONNECT-PLAN FC-67 (the sketch's `fc-balance`): the balance list shows one import's AI charges as one line --
 * their sum, how many posts, the rate, and the balance after the newest. Rows are newest first; an import's rows that sit
 * together fold into the first of them.
 */
export function foldAiImports(entries: readonly LedgerEntry[]): LedgerEntry[] {
  const folded: LedgerEntry[] = [];
  for (const entry of entries) {
    const last = folded.at(-1);
    const run = isAiImport(entry) ? readLedgerReference(entry.reference).runId : undefined;
    if (last && run && isAiImport(last) && readLedgerReference(last.reference).runId === run) {
      const amount = (Number(last.amount) + Number(entry.amount)).toFixed(2);
      const units = String(Number(last.units ?? '1') + Number(entry.units ?? '1'));
      folded[folded.length - 1] = { ...last, amount, units };
      continue;
    }
    folded.push(entry);
  }
  return folded;
}

/** The payment a ledger row came from, by the id its reference carries. */
export function paymentIdOf(entry: LedgerEntry): string | undefined {
  return readLedgerReference(entry.reference).planPaymentId;
}
