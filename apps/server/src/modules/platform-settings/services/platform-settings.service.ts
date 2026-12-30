import { Inject, Injectable } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import {
  AiProvider,
  AuditResult,
  PlatformActorType,
  PlatformAuditAction,
  PlatformSettingKey,
  FieldProblemCode,
  OrderLimitMode,
  PaygFairUseMode,
  appVersionField,
  META_CONNECT_VISIBILITIES,
  metaIdField,
  cloudflarePricesSchema,
  CLOUDFLARE_BILLING_DAY_MAX,
  DEGRADED_FACTOR_MAX,
  degradedModeValueSchema,
  DEFAULT_HELP_CLOSES_HOUR,
  DEFAULT_HELP_OPENS_HOUR,
  bdMobileNumber,
  emailField,
  HELP_HOUR_MAX,
  LISTENER_SENDER_MAX_LENGTH,
  isPrintedLine,
  isPublishedPrivacyVersion,
  isPublishedTermsVersion,
  isVatBin,
  isVatRate,
  VAT_SELLER_ADDRESS_MAX,
  VAT_SELLER_NAME_MAX,
  TUTORIAL_PLAYLIST_MAX,
  isYoutubeLink,
} from '@lytronix/validators';
import { FieldsError } from '../../../common/api-error';
import { PlatformAuditService } from '../../audit/services/platform-audit.service';
import type { PlatformSettingsStore } from '../ports/platform-settings-store';
import { PLATFORM_SETTINGS_STORE } from '../tokens';
import { PlatformSettingsCache } from './platform-settings-cache';
import type { PlatformSettingValue } from '../types/platform-setting';

// Every setting this platform exposes, and how to validate a new value for it (LIF-26). Add a case here
// before any code lets an operator set a new key -- one place that knows what "valid" means per key, not
// scattered across callers.
const DESCRIPTIONS: Record<PlatformSettingKey, string> = {
  [PlatformSettingKey.TrialDays]: 'How many days a new shop stays on the Trial plan (TRL-01).',
  [PlatformSettingKey.TopUpMinAmount]:
    'The smallest amount a tenant may top up in one payment, in TK (BAL-04).',
  [PlatformSettingKey.TopUpMaxAmount]:
    'The largest amount a tenant may top up in one payment, in TK (BAL-04).',
  [PlatformSettingKey.GraceDays]: 'How many days of grace a lapsed tenant gets (LIF-26, 2.3).',
  [PlatformSettingKey.ReadOnlyDays]:
    'How many days after grace a lapsed tenant stays read-only (LIF-26, 2.3).',
  [PlatformSettingKey.LockedDays]:
    'How many days after read-only a lapsed tenant stays locked (LIF-26, 2.3).',
  [PlatformSettingKey.ArchivedDays]:
    'How many days after locked a lapsed tenant stays archived before deletion (LIF-26, 2.3).',
  [PlatformSettingKey.ReservationExpiryMinutes]:
    'How many minutes an order awaiting online payment holds its stock (INV-16).',
  [PlatformSettingKey.MediaImageMaxMb]: 'The largest image one upload may be, in MB (STO-04).',
  [PlatformSettingKey.MediaVideoMaxMb]: 'The largest video one upload may be, in MB (STO-05).',
  [PlatformSettingKey.CatalogueListMaxAgeSeconds]:
    "How long a shopper's browser keeps a product list, in seconds (CCH-03).",
  [PlatformSettingKey.CatalogueListStaleSeconds]:
    'How long an older product list may still be shown while it is fetched again, in seconds (CCH-03).',
  [PlatformSettingKey.CatalogueDetailMaxAgeSeconds]:
    "How long a shopper's browser keeps a product page, in seconds (CCH-03).",
  [PlatformSettingKey.CatalogueSearchMaxAgeSeconds]:
    "How long a shopper's browser keeps search results, in seconds (CCH-03).",
  [PlatformSettingKey.CatalogueCategoriesMaxAgeSeconds]:
    "How long a shopper's browser keeps the category tree, in seconds (CCH-03).",
  [PlatformSettingKey.PublicRequestsPerVisitorPerMinute]:
    'How many requests one visitor may make to one shop in a minute, through its public keys (RTE-06).',
  [PlatformSettingKey.UsageGracePercent]:
    'How far past its API request limit a shop is still served, as a percent of the limit (RTE-03).',
  [PlatformSettingKey.FastSpendPercent]:
    "The share of a cycle's API requests that, spent in one hour, alerts the owner and the operator (RTE-12).",
  [PlatformSettingKey.PublicOrdersPerShopPerMinute]:
    'How many orders shoppers may place in one shop in a minute, every plan alike (RTE-08).',
  [PlatformSettingKey.ListenerOfflineMinutes]:
    'How many minutes after its last report a listener phone counts offline (LSN-03, VER-07).',
  [PlatformSettingKey.CourierCheckMinAgeHours]:
    'How many hours old a parcel must be before the night check asks after it (CRR-15).',
  [PlatformSettingKey.CourierCheckQuietHours]:
    'How many hours without a courier message before the night check asks after a parcel (CRR-15).',
  [PlatformSettingKey.CourierCheckStopDays]:
    'How many days with no change before a parcel stops being checked and shows no news (CRR-15).',
  [PlatformSettingKey.CourierSyncMinutes]:
    'How many minutes a Sync shows its saved answer before it may ask the courier again (CRR-14).',
  [PlatformSettingKey.ListenerMinAppVersion]:
    'The oldest listener app version that may call, as 1.2.3; older apps must update (LSN-18).',
  [PlatformSettingKey.ListenerSenders]:
    'The senders whose SMS count as a wallet\'s, for every shop, as a list like ["bKash"] (LSN-16).',
  [PlatformSettingKey.NewShopPaymentCapAmount]:
    "The most a new shop's online payments may come to in a day, in TK, where the new-shop cap holds (TVR-04).",
  [PlatformSettingKey.NewShopPaymentCapDays]:
    'How many days a shop counts as new for the new-shop payment cap (TVR-04).',
  [PlatformSettingKey.PaymentSessionsPerShopPerMinute]:
    'How many payments shoppers may open in one shop in a minute, every plan alike (RTE-08).',
  [PlatformSettingKey.OrderLimitMode]:
    "Past the period's order-handling limit: block, or allow with a prompt to upgrade (QTA-03).",
  [PlatformSettingKey.TermsVersion]:
    'The terms of service in force, which a new account accepts: a published version, named by the day it takes effect (LEG-01).',
  [PlatformSettingKey.PrivacyVersion]:
    'The privacy policy in force, which a new account accepts: a published version, named by the day it takes effect (LEG-01).',
  [PlatformSettingKey.AddressReadProvider]:
    "The AI that reads a customer's delivery details from a pasted message: gemini (AI-10, D7-4).",
  [PlatformSettingKey.AddressReadModel]:
    "The AI's model for reading delivery details, as the AI names it, such as gemini-3.5-flash-lite (AI-10, D7-4).",
  [PlatformSettingKey.AddressReadsPerShopPerMinute]:
    'How many messages one shop may have read in a minute, a flood guard (ORD-33).',
  [PlatformSettingKey.FraudChecksPerShopPerMinute]:
    'How many fraud checks one shop may run in a minute, by staff or on new orders (FRD-07).',
  [PlatformSettingKey.NotificationRetentionDays]:
    'How many days a notification is kept in the bell before it is deleted (NTF-01, D7-39).',
  [PlatformSettingKey.MediaBudgetUsd]:
    "The month's budget for Lytro's Cloudflare costs, in whole US dollars (MED-12, D8-58).",
  [PlatformSettingKey.MediaBudgetAlertPercent]:
    'The percent of the media budget that emails the alert address, once a billing period (MED-12).',
  [PlatformSettingKey.MediaCostAlertEmail]:
    'The one address the media budget alert goes to (MED-12, D8-61).',
  [PlatformSettingKey.CloudflareBillingDay]:
    "The day of the month Cloudflare's invoice period starts on, 1 to 28 (MED-12, D8-61).",
  [PlatformSettingKey.CloudflarePrices]:
    "Cloudflare's R2 and Workers prices and monthly allowances, in US dollars, that the media costs estimate uses (D8-60).",
  [PlatformSettingKey.HelpWhatsapp]:
    "Lytro's WhatsApp number, 01XXXXXXXXX, that the dashboard, Lytro's payment page and the website show (D8-4, D8-68).",
  [PlatformSettingKey.HelpPhone]:
    "Lytro's phone number for calls, 01XXXXXXXXX, that the dashboard, Lytro's payment page and the website show (D8-4, D8-68).",
  [PlatformSettingKey.HelpOpensHour]:
    'The hour Lytro starts answering the help line, every day, 0 to 23 in Dhaka (D8-68).',
  [PlatformSettingKey.HelpClosesHour]:
    'The hour Lytro stops answering the help line, every day, 0 to 23 in Dhaka (D8-68).',
  [PlatformSettingKey.DegradedMode]:
    'Degraded mode, on or off, and the notice it put up: changed only by its own switch (DAT-38).',
  [PlatformSettingKey.DegradedFactor]:
    'What degraded mode divides every per-minute rate limit by, 2 to 10 (DAT-38).',
  [PlatformSettingKey.VatBin]:
    "Lytro's VAT registration number (BIN), 9 or 13 digits; invoices carry VAT once all four VAT settings are set (D9-7, LEG-03).",
  [PlatformSettingKey.VatRate]:
    'The VAT rate in per cent, such as 15; prices include it, and an invoice shows the part that is VAT (D9-7).',
  [PlatformSettingKey.VatSellerName]:
    'The name Lytro is registered for VAT under, as its invoices print it (D9-7).',
  [PlatformSettingKey.VatSellerAddress]:
    'The address Lytro is registered for VAT at, as its invoices print it (D9-7).',
  [PlatformSettingKey.PaygFairUse]:
    'Pay-as-you-go fair use: orders from Lytro opened for 7 + 3 TK, the 10 TK activation top-up, and the API charge past the free requests. Off until its screens are live (PYG-30).',
  [PlatformSettingKey.PaygActivationTopUp]:
    "The one top-up, in TK, that opens a pay-as-you-go shop's storefront, landing pages and public key once fair use is on (PF-13).",
  [PlatformSettingKey.PaygApiFreeRequests]:
    "The successful requests a pay-as-you-go shop's own website makes free each cycle, before 1 TK per 1,000 (PF-14).",
  [PlatformSettingKey.ChatBusyMinutes]:
    "Minutes a shop's chat message waits unanswered within hours before Lytro's busy line goes (LC-5).",
  [PlatformSettingKey.ChatHistoryDays]:
    'Days a live chat message is kept before the nightly clean-up deletes it (LC-11).',
  [PlatformSettingKey.ChatPhotoDays]:
    'Days a live chat photo is kept, never longer than the messages (LC-8).',
  [PlatformSettingKey.ChatMessagesPerMinute]:
    'Live chat messages one person may send in a minute (LC-25).',
  [PlatformSettingKey.TutorialsPlaylistUrl]:
    'The YouTube playlist Menu › Tutorials links to at its end; empty for no link (OPERATOR-CONSOLE-DESIGN §10h).',
  [PlatformSettingKey.SellerAppMinVersion]:
    'The oldest seller app version still served, as 1.2.3; an older app shows only its Update screen (SA-16).',
  [PlatformSettingKey.MetaAppId]:
    "Lytro's Meta app ID for Facebook connect; empty switches connect off (FC-40).",
  [PlatformSettingKey.MetaLoginConfigId]:
    'The Business Login configuration ID Meta Business Extension opens with; empty switches connect off (FC-40).',
  [PlatformSettingKey.MetaConnectVisibility]:
    'Who sees Facebook connect: off, listed (only the shops below) or all (FC-40).',
  [PlatformSettingKey.MetaConnectShops]:
    'The shop links that see Facebook connect while it is listed (FC-40).',
  [PlatformSettingKey.AiImportEnabled]:
    'Whether the AI reads Facebook posts on import; off, the free rules read them (FC-42).',
  [PlatformSettingKey.AiImportProvider]: 'The AI that reads Facebook posts on import (FC-42).',
  [PlatformSettingKey.AiImportModel]:
    'The pinned model that reads Facebook posts on import (FC-42).',
  [PlatformSettingKey.AiImportUsdPerMillionIn]:
    "The AI's price per million input tokens, in US dollars, for Lytro's own cost report (FC-60).",
  [PlatformSettingKey.AiImportUsdPerMillionOut]:
    "The AI's price per million output tokens (thinking included), in US dollars (FC-60).",
  [PlatformSettingKey.AiImportBdtPerUsd]: 'Taka per US dollar, for the AI cost report (FC-60).',
  [PlatformSettingKey.AiImportPriceBdt]:
    'What a seller pays for each Facebook post the AI reads, in taka (FC-61).',
  [PlatformSettingKey.AiImportMonthlyCapUsd]:
    "Lytro's monthly cap on AI import spend for every shop together, in US dollars; past it the rules read (FC-65).",
  [PlatformSettingKey.TrustFirstPayments]:
    'Whether a plan or add-on paid by a method on the listener or manual way turns on when the TrxID is typed (TF-D1).',
  [PlatformSettingKey.TrustFirstSince]:
    "The day trust first started: only rejections from then on take a shop's trust away (TF-D6).",
  [PlatformSettingKey.ShopLinkHoldDays]:
    "How many days a shop's old link keeps working after a change, then stops; fixed on each link when it changes (SLC-3, SLC-5).",
  [PlatformSettingKey.ShopLinkChangeWaitDays]:
    "The wait, in days, between a shop's own link changes; the console's changes neither use it nor start it (SLC-6, SLC-16).",
};

// A positive-int check, the only shape any key needs today; slice 7 extends this map, not a switch, as more
// keys with different value shapes arrive (avoids an exhaustive switch with only one real case for now).
const isPositiveInt = (value: unknown): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;
// FACEBOOK-CONNECT-PLAN FC-42: an on/off switch, and an amount of money (zero allowed, or above zero).
const isBoolean = (value: unknown): boolean => typeof value === 'boolean';
const isIsoDate = (value: unknown): boolean =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value)) && value.length <= 40;
const isMoneyAmount = (value: unknown): boolean =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1_000_000;
const isPositiveMoney = (value: unknown): boolean => isMoneyAmount(value) && (value as number) > 0;
const isAppVersion = (value: unknown): boolean => appVersionField.safeParse(value).success;
// FC-40: Meta's IDs are digits; an empty one switches Facebook connect off.
const isMetaIdOrCleared = (value: unknown): boolean =>
  value === '' || metaIdField.safeParse(value).success;
const isMetaConnectVisibility = (value: unknown): boolean =>
  (META_CONNECT_VISIBILITIES as readonly unknown[]).includes(value);
// FC-40: the shops that see it while listed, by their links; at most 200.
const isShopLinkList = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.length <= 200 &&
  value.every((each) => typeof each === 'string' && /^[a-z0-9-]{1,63}$/.test(each));
// LEG-01 (Slice 9.8): only a version whose text is published, so sign-up never records one that has none.
const isTermsVersion = (value: unknown): boolean => isPublishedTermsVersion(value);
const isPrivacyVersion = (value: unknown): boolean => isPublishedPrivacyVersion(value);
// D9-7 (Slice 9.8): Lytro's VAT registration, each cleared with an empty string.
const cleared = (value: unknown): boolean => value === '';
const isVatBinOrCleared = (value: unknown): boolean => cleared(value) || isVatBin(value);
const isVatRateOrCleared = (value: unknown): boolean => cleared(value) || isVatRate(value);
const isSellerNameOrCleared = (value: unknown): boolean =>
  cleared(value) || isPrintedLine(value, VAT_SELLER_NAME_MAX);
const isSellerAddressOrCleared = (value: unknown): boolean =>
  cleared(value) || isPrintedLine(value, VAT_SELLER_ADDRESS_MAX);
// LSN-16: a list of senders, each as an SMS names it.
const isSenderList = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every(
    (sender) =>
      typeof sender === 'string' &&
      sender.trim().length > 0 &&
      sender.length <= LISTENER_SENDER_MAX_LENGTH,
  );
const isOrderLimitMode = (value: unknown): boolean =>
  Object.values<unknown>(OrderLimitMode).includes(value);
// AI-10 (Slice 7.6): an AI Lytro can read with, and a model's name as the AI writes it.
const isAiProvider = (value: unknown): boolean =>
  Object.values<unknown>(AiProvider).includes(value);
const isModelName = (value: unknown): boolean =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9.-]{1,63}$/.test(value);
// MED-12 (Slice 8.6): a percent of the budget, an address, a day every month has, and Cloudflare's price sheet.
const isPercent = (value: unknown): boolean => isPositiveInt(value) && (value as number) <= 100;
const isEmail = (value: unknown): boolean =>
  typeof value === 'string' && emailField.safeParse(value).data === value;
const isBillingDay = (value: unknown): boolean =>
  isPositiveInt(value) && (value as number) <= CLOUDFLARE_BILLING_DAY_MAX;
const isCloudflarePrices = (value: unknown): boolean =>
  cloudflarePricesSchema.safeParse(value).success;
// D8-68 (Slice 8.7): a Bangladeshi mobile number in the local form every page shows, and an hour of a 24-hour clock.
const isLocalMobile = (value: unknown): boolean =>
  typeof value === 'string' && bdMobileNumber(value) === value;
// D8-76 (Slice 8.8): a help number may be cleared, empty meaning not set, as the media alert's address reads it.
const isLocalMobileOrCleared = (value: unknown): boolean => value === '' || isLocalMobile(value);
const isHour = (value: unknown): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= HELP_HOUR_MAX;
// DAT-38 (Slice 9.5): the switch's stored form, and a factor that still lets some requests through.
// PYG-30: pay-as-you-go fair use, off or on.
const isFairUseMode = (value: unknown): boolean =>
  Object.values<unknown>(PaygFairUseMode).includes(value);
const isDegradedMode = (value: unknown): boolean =>
  degradedModeValueSchema.safeParse(value).success;
const isPlaylistOrCleared = (value: unknown): boolean =>
  cleared(value) ||
  (typeof value === 'string' && value.length <= TUTORIAL_PLAYLIST_MAX && isYoutubeLink(value));
const isDegradedFactor = (value: unknown): boolean =>
  isPositiveInt(value) && (value as number) >= 2 && (value as number) <= DEGRADED_FACTOR_MAX;

const VALIDATORS: Record<PlatformSettingKey, (value: unknown) => boolean> = {
  [PlatformSettingKey.TrialDays]: isPositiveInt,
  [PlatformSettingKey.TopUpMinAmount]: isPositiveInt,
  [PlatformSettingKey.TopUpMaxAmount]: isPositiveInt,
  [PlatformSettingKey.GraceDays]: isPositiveInt,
  [PlatformSettingKey.ReadOnlyDays]: isPositiveInt,
  [PlatformSettingKey.LockedDays]: isPositiveInt,
  [PlatformSettingKey.ArchivedDays]: isPositiveInt,
  [PlatformSettingKey.ReservationExpiryMinutes]: isPositiveInt,
  [PlatformSettingKey.MediaImageMaxMb]: isPositiveInt,
  [PlatformSettingKey.MediaVideoMaxMb]: isPositiveInt,
  [PlatformSettingKey.CatalogueListMaxAgeSeconds]: isPositiveInt,
  [PlatformSettingKey.CatalogueListStaleSeconds]: isPositiveInt,
  [PlatformSettingKey.CatalogueDetailMaxAgeSeconds]: isPositiveInt,
  [PlatformSettingKey.CatalogueSearchMaxAgeSeconds]: isPositiveInt,
  [PlatformSettingKey.CatalogueCategoriesMaxAgeSeconds]: isPositiveInt,
  [PlatformSettingKey.PublicRequestsPerVisitorPerMinute]: isPositiveInt,
  [PlatformSettingKey.UsageGracePercent]: isPositiveInt,
  [PlatformSettingKey.FastSpendPercent]: isPositiveInt,
  [PlatformSettingKey.PublicOrdersPerShopPerMinute]: isPositiveInt,
  [PlatformSettingKey.PaymentSessionsPerShopPerMinute]: isPositiveInt,
  [PlatformSettingKey.NewShopPaymentCapAmount]: isPositiveInt,
  [PlatformSettingKey.ListenerOfflineMinutes]: isPositiveInt,
  [PlatformSettingKey.CourierCheckMinAgeHours]: isPositiveInt,
  [PlatformSettingKey.CourierCheckQuietHours]: isPositiveInt,
  [PlatformSettingKey.CourierCheckStopDays]: isPositiveInt,
  [PlatformSettingKey.CourierSyncMinutes]: isPositiveInt,
  [PlatformSettingKey.ListenerMinAppVersion]: isAppVersion,
  [PlatformSettingKey.ListenerSenders]: isSenderList,
  [PlatformSettingKey.NewShopPaymentCapDays]: isPositiveInt,
  [PlatformSettingKey.OrderLimitMode]: isOrderLimitMode,
  [PlatformSettingKey.TermsVersion]: isTermsVersion,
  [PlatformSettingKey.PrivacyVersion]: isPrivacyVersion,
  [PlatformSettingKey.AddressReadProvider]: isAiProvider,
  [PlatformSettingKey.AddressReadModel]: isModelName,
  [PlatformSettingKey.AddressReadsPerShopPerMinute]: isPositiveInt,
  [PlatformSettingKey.FraudChecksPerShopPerMinute]: isPositiveInt,
  [PlatformSettingKey.NotificationRetentionDays]: isPositiveInt,
  [PlatformSettingKey.MediaBudgetUsd]: isPositiveInt,
  [PlatformSettingKey.MediaBudgetAlertPercent]: isPercent,
  [PlatformSettingKey.MediaCostAlertEmail]: isEmail,
  [PlatformSettingKey.CloudflareBillingDay]: isBillingDay,
  [PlatformSettingKey.CloudflarePrices]: isCloudflarePrices,
  [PlatformSettingKey.HelpWhatsapp]: isLocalMobileOrCleared,
  [PlatformSettingKey.HelpPhone]: isLocalMobileOrCleared,
  [PlatformSettingKey.HelpOpensHour]: isHour,
  [PlatformSettingKey.HelpClosesHour]: isHour,
  [PlatformSettingKey.DegradedMode]: isDegradedMode,
  [PlatformSettingKey.DegradedFactor]: isDegradedFactor,
  [PlatformSettingKey.VatBin]: isVatBinOrCleared,
  [PlatformSettingKey.VatRate]: isVatRateOrCleared,
  [PlatformSettingKey.VatSellerName]: isSellerNameOrCleared,
  [PlatformSettingKey.VatSellerAddress]: isSellerAddressOrCleared,
  [PlatformSettingKey.PaygFairUse]: isFairUseMode,
  [PlatformSettingKey.PaygActivationTopUp]: isPositiveInt,
  [PlatformSettingKey.PaygApiFreeRequests]: isPositiveInt,
  [PlatformSettingKey.ChatBusyMinutes]: isPositiveInt,
  [PlatformSettingKey.ChatHistoryDays]: isPositiveInt,
  [PlatformSettingKey.ChatPhotoDays]: isPositiveInt,
  [PlatformSettingKey.ChatMessagesPerMinute]: isPositiveInt,
  [PlatformSettingKey.TutorialsPlaylistUrl]: isPlaylistOrCleared,
  [PlatformSettingKey.SellerAppMinVersion]: isAppVersion,
  [PlatformSettingKey.MetaAppId]: isMetaIdOrCleared,
  [PlatformSettingKey.MetaLoginConfigId]: isMetaIdOrCleared,
  [PlatformSettingKey.MetaConnectVisibility]: isMetaConnectVisibility,
  [PlatformSettingKey.MetaConnectShops]: isShopLinkList,
  [PlatformSettingKey.AiImportEnabled]: isBoolean,
  [PlatformSettingKey.AiImportProvider]: isAiProvider,
  [PlatformSettingKey.AiImportModel]: isModelName,
  [PlatformSettingKey.AiImportUsdPerMillionIn]: isMoneyAmount,
  [PlatformSettingKey.AiImportUsdPerMillionOut]: isMoneyAmount,
  [PlatformSettingKey.AiImportBdtPerUsd]: isPositiveMoney,
  [PlatformSettingKey.AiImportPriceBdt]: isMoneyAmount,
  [PlatformSettingKey.AiImportMonthlyCapUsd]: isMoneyAmount,
  [PlatformSettingKey.TrustFirstPayments]: isBoolean,
  [PlatformSettingKey.TrustFirstSince]: isIsoDate,
  [PlatformSettingKey.ShopLinkHoldDays]: isPositiveInt,
  [PlatformSettingKey.ShopLinkChangeWaitDays]: isPositiveInt,
};

// D8-77: the help line's two hours, each checked against the other.
const HELP_HOURS: readonly PlatformSettingKey[] = [
  PlatformSettingKey.HelpOpensHour,
  PlatformSettingKey.HelpClosesHour,
];

function validate(key: PlatformSettingKey, value: unknown): void {
  if (!VALIDATORS[key](value)) {
    throw new FieldsError([
      {
        field: 'value',
        problem: FieldProblemCode.InvalidFormat,
        messageKey: 'SettingValueInvalid',
      },
    ]);
  }
}

/**
 * Reads and changes platform-wide settings (LIF-26) -- values that aren't a per-use rate (RateService).
 * A change always takes effect for whatever reads the key next (no retroactive effect on anything already
 * decided from the old value, e.g. a trial already running keeps its own `periodEnd`).
 */
@Injectable()
export class PlatformSettingsService {
  private readonly cache = new PlatformSettingsCache();

  constructor(
    @Inject(PLATFORM_SETTINGS_STORE) private readonly store: PlatformSettingsStore,
    @Inject(PlatformAuditService) private readonly platformAudit: PlatformAuditService,
  ) {}

  async current(key: PlatformSettingKey): Promise<PlatformSettingValue | null> {
    const cached = this.cache.get(key);
    if (cached) return cached;
    const value = await this.store.get(key);
    if (value) this.cache.set(key, value);
    return value;
  }

  list(): Promise<PlatformSettingValue[]> {
    return this.store.list();
  }

  async set(
    key: PlatformSettingKey,
    value: unknown,
    operatorId: string,
    reason: string | null = null,
  ): Promise<void> {
    validate(key, value);
    const current = await this.store.get(key);
    // ADM-08: the change and its platform audit entry commit together or not at all.
    await this.store.run(async (tx) => {
      await this.assertHelpHoursInOrder(tx, key, value);
      await this.store.set(tx, key, value, DESCRIPTIONS[key], operatorId);
      await this.platformAudit.recordWithin(tx, {
        actorType: PlatformActorType.Operator,
        actorId: operatorId,
        action: PlatformAuditAction.SettingsChanged,
        targetType: 'setting',
        targetId: null,
        result: AuditResult.Success,
        ip: null,
        summary: { key, oldValue: current?.value ?? null, newValue: value, reason },
      });
    });
    // After the commit, so nothing can read the old value back into the cache in between.
    this.cache.invalidate(key);
  }

  /**
   * D8-77 (Slice 8.8, the owner's answer): the help line closes after it opens, every day, so its hours never run past
   * midnight. Whichever hour is changed is checked against the other's stored value, or its default -- read in the write's
   * transaction under a lock both hours' changes take, so two changes at once can't each pass against the other's old value
   * (the Phase 8 close-out's review C, F4).
   */
  private async assertHelpHoursInOrder(
    tx: Transaction,
    key: PlatformSettingKey,
    value: unknown,
  ): Promise<void> {
    if (!HELP_HOURS.includes(key)) return;
    await this.store.lockTogether(tx, HELP_HOURS);
    const opening = key === PlatformSettingKey.HelpOpensHour;
    // The table, not the cache, so another instance's change since is seen.
    const other = await this.store.getWithin(
      tx,
      opening ? PlatformSettingKey.HelpClosesHour : PlatformSettingKey.HelpOpensHour,
    );
    const otherHour =
      typeof other?.value === 'number'
        ? other.value
        : opening
          ? DEFAULT_HELP_CLOSES_HOUR
          : DEFAULT_HELP_OPENS_HOUR;
    const [opens, closes] = opening ? [value as number, otherHour] : [otherHour, value as number];
    if (closes > opens) return;
    throw new FieldsError([
      {
        field: 'value',
        problem: FieldProblemCode.InvalidFormat,
        messageKey: 'HelpHoursOutOfOrder',
      },
    ]);
  }
}
