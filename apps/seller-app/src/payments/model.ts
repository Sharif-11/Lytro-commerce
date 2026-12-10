/**
 * The shop's incoming money as the dashboard API gives it (PR D: C-28, C-29, C-69…C-79). Each mirrors the web's own type
 * (apps/dashboard/src/types/payments.ts, couriers.ts), field for field.
 */

/** GET /payments `status` (PAY-19): what waits to be verified is one of the list's statuses. */
export type PaymentListStatus = 'to_verify' | 'verified' | 'rejected' | 'voided' | 'refunded';

/** How the money came (PaymentMethod). */
export type PaymentMethod =
  'bkash' | 'nagad' | 'rocket' | 'upay' | 'bank' | 'cash' | 'cash_on_delivery';

export type PaymentRejectReason = 'no_payment_found' | 'transaction_id_used' | 'other';

/** Why a phone's receipt sent a payment to staff (PaymentReviewReason). */
export type PaymentReviewReason =
  | 'amount'
  | 'sender'
  | 'wallet'
  | 'old_receipt'
  | 'low_balance'
  | 'order_closed'
  | 'transaction_id_used'
  | 'by_hand'
  | 'request_closed';

export type PaymentSessionSource = 'checkout' | 'staff_link';

export type VerificationLevel = 'manual' | 'listener' | 'gateway';

/** `PaymentListItem` (GET /payments): one payment as the shop's list shows it. */
export interface ShopPayment {
  id: string;
  /** `session`: a transaction ID typed on the page, to verify or rejected; `payment`: money in on the order. */
  kind: 'session' | 'payment';
  status: PaymentListStatus;
  /** The order's customer as it names them; null when it names none, or once erased. */
  order: { id: string; orderNumber: string; customerName: string | null };
  method: PaymentMethod;
  amount: string;
  senderNumber: string | null;
  transactionId: string | null;
  at: string;
  /** Typed at checkout or through a staff link; null for money staff recorded or collected. */
  source: PaymentSessionSource | null;
  verificationLevel: VerificationLevel | null;
  decidedBy: { id: string; name: string | null } | null;
  decidedAt: string | null;
  rejectReason: PaymentRejectReason | null;
  note: string | null;
  /** VER-11: from a gateway's test environment; left out of the totals. */
  test: boolean;
  reviewReason: PaymentReviewReason | null;
  /** What the receipt that claims it says arrived. */
  receipt: { amount: string; senderNumber: string | null; receivedAt: string } | null;
}

export interface ShopPaymentsPage {
  payments: ShopPayment[];
  page: number;
  limit: number;
  total: number;
  pages: number;
  /** How much the filter holds, test payments left out. */
  amount: string;
}

/** The list's filter (C-70) and its search, as GET /payments takes them. */
export interface PaymentFilter {
  status?: PaymentListStatus;
  method?: PaymentMethod;
  /** YYYY-MM-DD, Dhaka. */
  dateFrom?: string;
  dateTo?: string;
  q?: string;
}

export type ReceiptStatus = 'matched' | 'unmatched' | 'needs_review' | 'ignored' | 'duplicate';

/** GET /listener/receipts: what a phone read, without what verified nothing. */
export interface PhoneReceipt {
  id: string;
  sender: string;
  method: PaymentMethod | null;
  amount: string | null;
  transactionId: string | null;
  status: ReceiptStatus;
  orderNumber: string | null;
  receivedAt: string;
  senderNumber: string | null;
  deviceId: string | null;
  /** Null once redacted, after 90 days (LSN-17). */
  text: string | null;
}

export interface PhoneReceiptsPage {
  receipts: PhoneReceipt[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}

/** GET /listener/devices (LSN-02, LSN-20): a paired phone. */
export interface ListenerPhone {
  id: string;
  name: string;
  model: string | null;
  pairedAt: string;
  lastSeenAt: string | null;
  /** Seen within the offline window, 30 minutes (LSN-03). */
  online: boolean;
  status: 'active' | 'revoked';
}

export interface ListenerPhones {
  devices: ListenerPhone[];
  active: number;
  limit: number | null;
}

/** GET /payment-methods' row, for whether a wallet listens (the phones' line says nothing to a shop none of whose does). */
export interface ShopPaymentMethod {
  enabled: boolean;
  way: 'automated' | 'listener' | 'manual' | null;
}

/** GET /couriers/payouts (CRR-17): a payout a courier made the shop, its figures as the courier gave them. */
export interface CourierPayout {
  id: string;
  courierKey: string;
  payoutId: string;
  amount: string;
  charges: string | null;
  total: string | null;
  method: string | null;
  paidAt: string;
  madeAt: string | null;
  /** How many parcels it settled, and how many of those Lytro booked. */
  parcels: number;
  ours: number;
}

export interface CourierPayoutPage {
  payouts: CourierPayout[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}

/** One of the shop's orders a payout settled; no courier gives an amount for one parcel. */
export interface CourierPayoutOrder {
  orderId: string;
  orderNumber: string | null;
  cod: string;
  cashCollected: string | null;
  deliveryCharge: string | null;
}

export type CourierPayoutDetail = CourierPayout & { orders: CourierPayoutOrder[] };
