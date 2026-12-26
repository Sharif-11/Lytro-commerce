import { Inject, Injectable } from '@nestjs/common';
import type { Transaction } from '@lytronix/db';
import { InvoiceLineKind, paidByOf, type InvoiceKind } from '@lytronix/validators';
import { NotificationKind } from '@lytronix/validators';
import { dhakaDate } from '../../../common/time';
import { InvoicesService } from '../../payments/services/invoices.service';
import { fromPaisa, toPaisa } from '../../balance/services/money';
import type { InvoiceLine, InvoiceRecord } from '../../payments/types/invoice';
import type { PlanPaymentRecord } from '../../payments/types/plan-payment';
import type { PaymentAddon } from '../types/addon';
import { MessagingService } from '../../shared/messaging/services/messaging.service';
import { StaffService } from '../../staff/services/staff.service';
import type { BillingTermRecord } from '../types/billing-term';
import type { PlanRecord } from '../types/plan';
import { planActiveWords } from './billing-notice-words';
import { BillingTermsService } from './billing-terms.service';
import { AccountNotices } from '../../notifications/services/account-notices';
import { NOTIFICATION_LINKS } from '../../notifications/notification-words';

export interface PlanInvoiceInput {
  kind: InvoiceKind;
  payment: PlanPaymentRecord;
  plan: PlanRecord;
  term: BillingTermRecord;
  /** The term's full price before any upgrade credit -- what the discount is measured from. */
  fullPrice: string;
  periodStart: Date;
  periodEnd: Date;
  shopName: string;
  /** PLN-14, UPG-14: the add-ons the payment renewed or extended to the period's end. */
  addons: readonly PaymentAddon[];
}

/** BIL-12, PLN-14: an add-on's invoice line -- what it is and until when, how many, and what they cost together. */
export function addonLine(
  label: string,
  quantity: number,
  amount: string,
  until: Date,
): InvoiceLine {
  return {
    kind: InvoiceLineKind.Addon,
    description: `${label}, until ${dhakaDate(until)}`,
    quantity,
    amount,
  };
}

/**
 * BIL-12, UPG-15: a plan invoice's lines -- the plan at its term's full price, an upgrade's credit taken off it, and
 * each add-on the payment carried, so the lines add up to what was paid.
 */
function planLines(input: PlanInvoiceInput): InvoiceLine[] {
  const lines: InvoiceLine[] = [
    {
      kind: InvoiceLineKind.Plan,
      description: `${input.plan.name}, ${input.term.labelEn}`,
      quantity: 1,
      amount: input.fullPrice,
    },
  ];
  if (toPaisa(input.payment.creditAmount) > 0n) {
    lines.push({
      kind: InvoiceLineKind.Credit,
      description: 'Credit for the unused part of the current plan',
      quantity: 1,
      amount: fromPaisa(-toPaisa(input.payment.creditAmount)),
    });
  }
  for (const addon of input.addons) {
    lines.push(addonLine(addon.labelEn, addon.quantity, addon.price, input.periodEnd));
  }
  // RF-6: the payment's part that became credits for what the shop holds past the plan.
  const overLimit = input.payment.overLimit?.payTaka ?? '0';
  if (toPaisa(overLimit) > 0n) {
    lines.push({
      kind: InvoiceLineKind.TopUp,
      description: 'Credits for what the shop holds past its plan',
      quantity: 1,
      amount: overLimit,
    });
  }
  return lines;
}

/**
 * BIL-05, BIL-12: the plan-activation half both a purchase/renewal and an upgrade share -- the invoice, stating
 * everything BIL-12 lists as it stands right now, and the owner's notice that the plan is active. Both join the
 * activation's own transaction, so a rolled-back activation leaves no invoice and sends nothing.
 */
@Injectable()
export class PlanInvoicingService {
  constructor(
    @Inject(InvoicesService) private readonly invoices: InvoicesService,
    @Inject(BillingTermsService) private readonly terms: BillingTermsService,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(MessagingService) private readonly sms: MessagingService,
    @Inject(AccountNotices) private readonly notices: AccountNotices,
  ) {}

  async issue(tx: Transaction, input: PlanInvoiceInput): Promise<InvoiceRecord> {
    const { payment, plan, term } = input;
    const owner = await this.staff.ownerContactIn(tx, payment.tenantId);
    const discountAmount = await this.terms.savingFor(
      payment.tenantId,
      plan.id,
      term,
      input.fullPrice,
    );
    const invoice = await this.invoices.issue(
      tx,
      {
        tenantId: payment.tenantId,
        kind: input.kind,
        planSnapshot: plan.limits,
        amount: payment.amount,
        creditAmount: payment.creditAmount,
        prepaidCredit: payment.prepaidCredit,
        overLimitCredit: payment.overLimit?.payTaka ?? '0',
        billingTermLabel: term.labelEn,
        shopName: input.shopName,
        ownerName: owner?.name ?? null,
        planName: plan.name,
        planVersion: plan.version,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        discountAmount,
        // A wallet payment carries the transaction ID the operator verified, a bank transfer its reference; a balance
        // payment has none.
        paymentMethod: paidByOf(payment.transactionId, payment.payMethod),
        paymentReference: payment.transactionId,
        planPaymentId: payment.id,
        recordedByPlatform: payment.recordedByPlatform,
      },
      planLines(input),
    );

    // BIL-05: platform-sent, like every other notice about the owner's own account -- never billed to the shop,
    // never counted toward its free SMS (LIF-10's carve-out).
    const words = planActiveWords({
      planName: plan.name,
      until: dhakaDate(input.periodEnd),
      invoiceNumber: invoice.number,
      amount: invoice.amount,
    });
    // The SMS keeps its English words (KNOWN-GAPS §127); the email goes in the owner's language.
    if (owner?.phone) {
      await this.sms.queueLifecycleNotice(tx, owner.phone, words.en.body, payment.tenantId);
    }
    await this.notices.send(
      tx,
      payment.tenantId,
      NotificationKind.AccountNotice,
      words,
      NOTIFICATION_LINKS.invoices,
    );
    return invoice;
  }
}
