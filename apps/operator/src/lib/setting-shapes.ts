import { PlatformSettingKey } from '@lytronix/validators';

export type SettingUnit =
  | 'days'
  | 'taka'
  | 'minutes'
  | 'percent'
  | 'perMinute'
  | 'mb'
  | 'seconds'
  | 'choice'
  | 'text'
  | 'list'
  | 'version'
  | 'hours'
  // AI-10: which AI reads a pasted message, and its model's name as the AI writes it.
  | 'ai'
  | 'model'
  // D8-68, D8-76, D8-77 (Slice 8.8): a help number, cleared when empty, and an hour of the help line, every day.
  | 'phone'
  | 'hour'
  // MED-12, D8-58 to D8-61 (Slice 8.8): the alert's address, the budget in dollars, a day of the month, Cloudflare's prices.
  | 'email'
  | 'usd'
  | 'dayOfMonth'
  | 'prices'
  // Slice 9.9 (D9-14): what limited mode divides the per-minute limits by, 2 to 10.
  | 'divisor'
  // Slice 9.9 (D9-7): Lytro's VAT registration -- its BIN, its rate as text ("15"), and the name and address it prints.
  | 'vatBin'
  | 'vatRate'
  | 'vatText'
  // PAYG-FAIR-USE-PLAN (PYG-30): fair use's switch, off or on, and the API's free successful requests a cycle.
  | 'fairUse'
  | 'requests'
  // TRUST-FIRST-PAYMENTS (sketch O7): a switch, on or off.
  | 'onOff';

export interface SettingShape {
  key: string;
  /**
   * Which of the page's seventeen groups it sits in (OPERATOR-CONSOLE-DESIGN §9; v5's four Phase 6 and 7 groups, v7's two,
   * Slice 9.9's limited mode and VAT).
   */
  group: number;
  unit: SettingUnit;
}

export const SETTING_GROUPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17] as const;

/** Slice 9.9 (D9-7): the VAT group, which shows how an invoice will read above its four rows. */
export const VAT_GROUP = 17;

/**
 * LIVE-CHAT-PLAN LC-5, LC-8, LC-11, LC-25: the live chat's four rules. They have a page of their own (Settings → Live
 * chat, `/settings/chat`, beside its quick replies), so the main page's seventeen groups leave them out.
 */
export const CHAT_GROUP = 18;

/**
 * SHOP-LINK-CHANGE-DESIGN SLC-3, SLC-5, SLC-6 (sketch `slc-op-settings`): how long an old link keeps working and the wait
 * between a shop's own changes, in their own "Shop links" group after the seventeen, which the jump chips leave out as
 * the sketch draws them.
 */
export const SHOP_LINK_GROUP = 19;

/** D8-76: a setting stored empty is one not set, such as a help number never given or cleared. */
export const isUnset = (value: unknown): boolean =>
  value === null || value === undefined || value === '';

const { TrialDays, TopUpMinAmount, TopUpMaxAmount, GraceDays, ReadOnlyDays, LockedDays } =
  PlatformSettingKey;

/** Every platform setting: its place on the page and what its number counts. The one list Settings and Today read. */
export const SETTING_SHAPES: readonly SettingShape[] = [
  { key: TrialDays, group: 1, unit: 'days' },
  { key: TopUpMinAmount, group: 1, unit: 'taka' },
  { key: TopUpMaxAmount, group: 1, unit: 'taka' },
  // PAYG-FAIR-USE-PLAN (PYG-30, PF-13, PF-14): the switch, the activation top-up and the API's free requests.
  { key: PlatformSettingKey.PaygFairUse, group: 1, unit: 'fairUse' },
  { key: PlatformSettingKey.PaygActivationTopUp, group: 1, unit: 'taka' },
  { key: PlatformSettingKey.PaygApiFreeRequests, group: 1, unit: 'requests' },
  { key: GraceDays, group: 2, unit: 'days' },
  { key: ReadOnlyDays, group: 2, unit: 'days' },
  { key: LockedDays, group: 2, unit: 'days' },
  { key: PlatformSettingKey.ArchivedDays, group: 2, unit: 'days' },
  { key: PlatformSettingKey.ReservationExpiryMinutes, group: 3, unit: 'minutes' },
  { key: PlatformSettingKey.OrderLimitMode, group: 3, unit: 'choice' },
  { key: PlatformSettingKey.UsageGracePercent, group: 4, unit: 'percent' },
  { key: PlatformSettingKey.FastSpendPercent, group: 4, unit: 'percent' },
  { key: PlatformSettingKey.PublicRequestsPerVisitorPerMinute, group: 4, unit: 'perMinute' },
  { key: PlatformSettingKey.PublicOrdersPerShopPerMinute, group: 4, unit: 'perMinute' },
  { key: PlatformSettingKey.PaymentSessionsPerShopPerMinute, group: 4, unit: 'perMinute' },
  { key: PlatformSettingKey.NewShopPaymentCapAmount, group: 5, unit: 'taka' },
  { key: PlatformSettingKey.NewShopPaymentCapDays, group: 5, unit: 'days' },
  { key: PlatformSettingKey.TrustFirstPayments, group: 5, unit: 'onOff' },
  { key: PlatformSettingKey.ListenerOfflineMinutes, group: 6, unit: 'minutes' },
  { key: PlatformSettingKey.ListenerMinAppVersion, group: 6, unit: 'text' },
  { key: PlatformSettingKey.ListenerSenders, group: 6, unit: 'list' },
  { key: PlatformSettingKey.MediaImageMaxMb, group: 7, unit: 'mb' },
  { key: PlatformSettingKey.MediaVideoMaxMb, group: 7, unit: 'mb' },
  { key: PlatformSettingKey.CatalogueListMaxAgeSeconds, group: 8, unit: 'seconds' },
  { key: PlatformSettingKey.CatalogueListStaleSeconds, group: 8, unit: 'seconds' },
  { key: PlatformSettingKey.CatalogueDetailMaxAgeSeconds, group: 8, unit: 'seconds' },
  { key: PlatformSettingKey.CatalogueSearchMaxAgeSeconds, group: 8, unit: 'seconds' },
  { key: PlatformSettingKey.CatalogueCategoriesMaxAgeSeconds, group: 8, unit: 'seconds' },
  { key: PlatformSettingKey.TermsVersion, group: 9, unit: 'version' },
  { key: PlatformSettingKey.PrivacyVersion, group: 9, unit: 'version' },
  // CRR-14, CRR-15 (Phase 6): keeping calls to couriers down.
  { key: PlatformSettingKey.CourierCheckMinAgeHours, group: 10, unit: 'hours' },
  { key: PlatformSettingKey.CourierCheckQuietHours, group: 10, unit: 'hours' },
  { key: PlatformSettingKey.CourierCheckStopDays, group: 10, unit: 'days' },
  { key: PlatformSettingKey.CourierSyncMinutes, group: 10, unit: 'minutes' },
  // AI-10, ORD-33 (Slice 7.6): reading delivery details from a message.
  { key: PlatformSettingKey.AddressReadProvider, group: 11, unit: 'ai' },
  { key: PlatformSettingKey.AddressReadModel, group: 11, unit: 'model' },
  { key: PlatformSettingKey.AddressReadsPerShopPerMinute, group: 11, unit: 'perMinute' },
  // FRD-07 (Slice 7.5).
  { key: PlatformSettingKey.FraudChecksPerShopPerMinute, group: 12, unit: 'perMinute' },
  // NTF-01, D7-39 (Slice 7.3).
  { key: PlatformSettingKey.NotificationRetentionDays, group: 13, unit: 'days' },
  // D8-4, D8-68 (Slice 8.7): the help line every page shows.
  { key: PlatformSettingKey.HelpWhatsapp, group: 14, unit: 'phone' },
  { key: PlatformSettingKey.HelpPhone, group: 14, unit: 'phone' },
  { key: PlatformSettingKey.HelpOpensHour, group: 14, unit: 'hour' },
  { key: PlatformSettingKey.HelpClosesHour, group: 14, unit: 'hour' },
  // MED-12, D8-58 to D8-61 (Slice 8.6): what Cloudflare charges for media, and the alert.
  { key: PlatformSettingKey.MediaBudgetUsd, group: 15, unit: 'usd' },
  { key: PlatformSettingKey.MediaBudgetAlertPercent, group: 15, unit: 'percent' },
  { key: PlatformSettingKey.MediaCostAlertEmail, group: 15, unit: 'email' },
  { key: PlatformSettingKey.CloudflareBillingDay, group: 15, unit: 'dayOfMonth' },
  { key: PlatformSettingKey.CloudflarePrices, group: 15, unit: 'prices' },
  // DAT-38, D9-14 (Slice 9.9): the console's "Limited mode" (degraded mode); its switch is on Today.
  { key: PlatformSettingKey.DegradedFactor, group: 16, unit: 'divisor' },
  // D9-7, LEG-03 (Slice 9.9): Lytro's VAT registration; invoices carry VAT once all four are set.
  { key: PlatformSettingKey.VatBin, group: VAT_GROUP, unit: 'vatBin' },
  { key: PlatformSettingKey.VatRate, group: VAT_GROUP, unit: 'vatRate' },
  { key: PlatformSettingKey.VatSellerName, group: VAT_GROUP, unit: 'vatText' },
  { key: PlatformSettingKey.VatSellerAddress, group: VAT_GROUP, unit: 'vatText' },
  // LIVE-CHAT-PLAN (the owner, 2026-11-27): the busy line, how long messages and photos stay, and the flood guard.
  { key: PlatformSettingKey.ChatBusyMinutes, group: CHAT_GROUP, unit: 'minutes' },
  { key: PlatformSettingKey.ChatHistoryDays, group: CHAT_GROUP, unit: 'days' },
  { key: PlatformSettingKey.ChatPhotoDays, group: CHAT_GROUP, unit: 'days' },
  { key: PlatformSettingKey.ChatMessagesPerMinute, group: CHAT_GROUP, unit: 'perMinute' },
  // SHOP-LINK-CHANGE-DESIGN (the owner, 2026-12-29: both set here): whole days, 30 and 90 until changed.
  { key: PlatformSettingKey.ShopLinkHoldDays, group: SHOP_LINK_GROUP, unit: 'days' },
  { key: PlatformSettingKey.ShopLinkChangeWaitDays, group: SHOP_LINK_GROUP, unit: 'days' },
];

/** Slice 9.9: the four VAT settings, by the order the page shows them. */
export const VAT_KEYS: readonly string[] = SETTING_SHAPES.filter(
  (shape) => shape.group === VAT_GROUP,
).map((shape) => shape.key);

export function settingUnitOf(key: string): SettingUnit | undefined {
  return SETTING_SHAPES.find((shape) => shape.key === key)?.unit;
}
