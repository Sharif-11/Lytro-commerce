import { Inject, Injectable } from '@nestjs/common';
import { PAYMENT_METHOD_NAMES, PaymentWay, PlanPaymentKind } from '@lytronix/validators';
import { MINUTE_MS } from '../../../common/time';
import { ListenerDevices } from '../../listener/services/listener-devices';
import { PlanPaymentsService } from '../../payments/services/plan-payments.service';
import type { PlanPaymentRecord } from '../../payments/types/plan-payment';
import { TenantService } from '../../tenancy/services/tenant.service';
import { LytroPaymentMethods } from './lytro-payment-methods';

/** TRUST-FIRST-PAYMENTS TF-D10: how long Lytro's phone has to see a trusted payment's SMS before the console is told. */
export const TRUST_SMS_WAIT_MS = 15 * MINUTE_MS;

/** One push to Lytro's people about a payment, as the console's own push sends it. */
export interface OperatorPushMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
}

const KIND_WORDS: Readonly<Record<PlanPaymentKind, string>> = {
  [PlanPaymentKind.Purchase]: 'কেনা',
  [PlanPaymentKind.Renewal]: 'রিনিউ',
  [PlanPaymentKind.Upgrade]: 'আপগ্রেড',
  [PlanPaymentKind.Addon]: 'অ্যাড-অন',
  [PlanPaymentKind.TopUp]: 'টপ-আপ',
};

/**
 * TF-D10, TF-23 to TF-26: a trusted payment on the listener way whose SMS Lytro's phone, online, hasn't seen within 15
 * minutes of its TrxID is flagged "SMS পাওয়া যায়নি", and Lytro's people get one push for it. The plan stays on; a later
 * match clears the flag as it verifies. An offline phone raises no flag, and a method checked by hand never does.
 */
@Injectable()
export class TrustSmsCheck {
  constructor(
    @Inject(PlanPaymentsService) private readonly payments: PlanPaymentsService,
    @Inject(LytroPaymentMethods) private readonly methods: LytroPaymentMethods,
    @Inject(ListenerDevices) private readonly phones: ListenerDevices,
    @Inject(TenantService) private readonly tenants: TenantService,
  ) {}

  /** Flags what is due at `now`; the pushes to send, one for each payment it flagged. */
  async flagDue(now: Date): Promise<OperatorPushMessage[]> {
    const due = await this.payments.smsCheckDue(new Date(now.getTime() - TRUST_SMS_WAIT_MS));
    if (due.length === 0) return [];
    const { devices } = await this.phones.listForLytro();
    if (!devices.some((device) => device.online)) return [];
    const offered = await this.methods.offered();
    const pushes: OperatorPushMessage[] = [];
    for (const payment of due) {
      const way = offered.find((row) => row.method === payment.payMethod)?.way ?? null;
      if (way !== PaymentWay.Listener) continue;
      if (!(await this.payments.flagSmsMissing(payment.id, now))) continue;
      pushes.push(await this.pushFor(payment));
    }
    return pushes;
  }

  private async pushFor(payment: PlanPaymentRecord): Promise<OperatorPushMessage> {
    const info = await this.tenants.runStandalone((tx) =>
      this.tenants.findBillingInfo(tx, payment.tenantId),
    );
    const shop = info?.shopName ?? '';
    const wallet = payment.payMethod ? PAYMENT_METHOD_NAMES[payment.payMethod].en : '';
    const amount = Number(payment.amount).toLocaleString('en-US', { maximumFractionDigits: 2 });
    return {
      title: `SMS পাওয়া যায়নি · ${shop}`,
      body:
        `৳${amount} ${wallet} ${KIND_WORDS[payment.kind]}, TrxID ${payment.transactionId ?? ''}। ` +
        '15 মিনিটে লিসেনারে কোনো SMS মেলেনি। প্ল্যান চালু আছে; স্টেটমেন্ট দেখে অ্যাপ্রুভ বা রিজেক্ট করুন।',
      url: `/queue/${payment.id}`,
      tag: `sms-missing-${payment.id}`,
    };
  }
}
