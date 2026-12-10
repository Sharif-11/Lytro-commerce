/**
 * GET /sms/settings, /sms/log and /sms/report as the dashboard reads them (apps/dashboard/src/types/sms.ts; the server's
 * sms-events module, Phase 7 Slices 7.1, 7.2 and 7.7). Money is taka as the server keeps it; the screens show credits.
 */

/** SMS-01: the shop's own SMS events (SmsEvent): five to the shopper, two to the owner. */
export type SmsEvent =
  | 'order_placed'
  | 'payment_verified'
  | 'order_shipped'
  | 'order_delivered'
  | 'order_cancelled'
  | 'new_order_alert'
  | 'payment_to_verify';

/** SMS-07: a log row's kind, an event or one of the codes (SmsLogKind). */
export type SmsLogKind = SmsEvent | 'signin_code' | 'staff_reset_code' | 'shopper_code';

export type SmsLogStatus = 'sent' | 'failed' | 'blocked';

export type SmsBlockedReason = 'insufficient_balance' | 'balance_frozen' | 'spend_cap';

/** SMS-12: an event's estimated cost: per order before the shop has any, else a month from its last 30 days. */
export type SmsEstimate =
  { basis: 'per_order'; cost: string } | { basis: 'last_30_days'; count: number; cost: string };

export interface SmsEventSetting {
  event: SmsEvent;
  recipient: 'shopper' | 'owner';
  on: boolean;
  template: string;
  edited: boolean;
  defaultTemplate: string;
  variables: string[];
  /** SMS-10: the template as the shop's next SMS reads, with sample values. */
  sample: string;
  units: number;
  estimate: SmsEstimate;
}

/** SMS-01's three always-on SMS, in Lytro's words. */
export interface EssentialSms {
  kind: 'shopper_code' | 'staff_reset_code' | 'shop_ready';
  words: string;
  payer: 'balance' | 'free_then_balance' | 'free';
}

export interface SmsSettings {
  events: SmsEventSetting[];
  essentials: EssentialSms[];
  /** Where the owner's two SMS go; null without a phone (O-25). */
  ownerPhone?: string | null;
  smsName: string;
  usesShopName: boolean;
  shopName: string;
  monthlySpendCap: string | null;
  spentThisMonth: string;
  cycleStart: string;
  cycleEnd: string;
  unitSize: number;
  rate: string;
}

/** PATCH /sms/settings: any of the switches, the templates, the SMS name and the cap. */
export interface SmsSettingsChange {
  events?: Partial<Record<SmsEvent, boolean>>;
  templates?: Partial<Record<SmsEvent, string>>;
  smsName?: string | null;
  monthlySpendCap?: number | null;
}

/** SMS-17: one SMS in the shop's log. */
export interface SmsLogRow {
  id: number;
  kind: SmsLogKind;
  toPhone: string;
  units: number;
  cost: string;
  status: SmsLogStatus;
  blockedReason: SmsBlockedReason | null;
  orderId: string | null;
  orderNumber: string | null;
  /** An SMS event's words; a code's are never kept. */
  body: string | null;
  createdAt: string;
}

/** SMS-14: one day's SMS of one kind. */
export interface SmsReportRow {
  day: string;
  kind: SmsLogKind;
  sent: number;
  failed: number;
  blocked: number;
  units: number;
  cost: string;
}

export interface SmsReport {
  dateFrom: string;
  dateTo: string;
  days: SmsReportRow[];
}
