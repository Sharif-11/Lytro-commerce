import type { InvoiceLine } from '@lytronix/db';
import type { InvoiceKind, PaidByMethod, PlanLimits } from '@lytronix/validators';

export type { InvoiceLine };

export interface InvoiceRecord {
  id: string;
  tenantId: string;
  number: number;
  kind: InvoiceKind;
  /** Null on an add-on's own invoice (PLN-14), which names no plan. */
  planSnapshot: PlanLimits | null;
  amount: string;
  creditAmount: string;
  /** PREPAID-PLAN PP-5/PP-8: the part of `amount` given as prepaid credits; the rest is Lytro's fee. */
  prepaidCredit: string;
  billingTermLabel: string | null;
  // BIL-12: copied at issue. Null only on invoices issued before these fields existed.
  shopName: string | null;
  ownerName: string | null;
  /** Slice 9.9 (Mushak-6.3's buyer): the shop's business address at issue; null when it had none. */
  shopAddress: string | null;
  planName: string | null;
  planVersion: number | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  discountAmount: string;
  paymentMethod: PaidByMethod | null;
  paymentReference: string | null;
  /** BIL-19: the payment it is the receipt of; null on invoices issued before it was recorded. */
  planPaymentId: string | null;
  /** ADM-14: marked "recorded by the platform". */
  recordedByPlatform: boolean;
  /** ADM-15, D8-49: on a credit note, the invoice it takes back. */
  reversesInvoiceId: string | null;
  /** D9-7 (Slice 9.8): the VAT it carries, all five or none -- none until Lytro is registered, and when paid from the balance. */
  sellerName: string | null;
  sellerAddress: string | null;
  sellerBin: string | null;
  vatRate: string | null;
  vatAmount: string | null;
  issuedAt: Date;
  /** BIL-12, PLN-14: what it is for, line by line; none on invoices issued before lines existed. */
  lines: InvoiceLine[];
}
