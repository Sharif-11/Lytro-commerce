import type { ApiClient } from '@lytronix/api-client';
import type {
  AddonOffer,
  AddonQuote,
  Balance,
  BillingPaymentPage,
  BillingTerm,
  Cancellation,
  Invoice,
  LedgerPage,
  PayView,
  Plan,
  PlanPayment,
  PlanPriceOption,
  RateValue,
  UsageView,
} from './model';

/** Where a payment page was opened from (PlanPaymentPageFrom): the web returns there; the app only records it. */
export type PageFrom = 'plan' | 'balance' | 'addons' | 'billing';

/** What the seller typed on a Send Money or bank screen (paymentSubmissionSchema). */
export interface PayTyped {
  method: string;
  transactionId: string;
  senderNumber?: string;
}

/**
 * The dashboard API calls Lytro's billing screens make (PR F), through the app's session. Every call is the one the
 * dashboard makes for the same screen; the payment page's read and send (`…/pay`) are the app's own, the page's
 * session by the payment's id (SELLER-APP-DESIGN §7f). Never `POST /billing/pay-as-you-go`: there is none.
 */
export class BillingApi {
  constructor(private readonly api: ApiClient) {}

  balance(): Promise<Balance> {
    return this.api.get<Balance>('/balance');
  }

  ledger(cursor: number | null): Promise<LedgerPage> {
    const params = new URLSearchParams({ limit: '50' });
    if (cursor !== null) params.set('cursor', String(cursor));
    return this.api.get<LedgerPage>(`/balance/ledger?${params.toString()}`);
  }

  /** The wallets Lytro takes money by (any session): their marks before a payment is made. */
  platformWallets(): Promise<{ provider: string }[]> {
    return this.api.get<{ provider: string }[]>('/platform-wallets');
  }

  rates(): Promise<RateValue[]> {
    return this.api.get<RateValue[]>('/balance/current-rates');
  }

  payments(page: number): Promise<BillingPaymentPage> {
    return this.api.get<BillingPaymentPage>(`/billing/payments?page=${String(page)}`);
  }

  plans(): Promise<Plan[]> {
    return this.api.get<Plan[]>('/plans');
  }

  terms(): Promise<BillingTerm[]> {
    return this.api.get<BillingTerm[]>('/billing-terms');
  }

  prices(termId: string): Promise<PlanPriceOption[]> {
    return this.api.get<PlanPriceOption[]>(
      `/billing/prices?billingTermId=${encodeURIComponent(termId)}`,
    );
  }

  /** BIL-09: a plan bought or renewed, at the amount the seller saw; a changed amount is refused (AmountChanged). */
  quote(planId: string, termId: string, amount: number): Promise<PlanPayment> {
    return this.api.post<PlanPayment>('/billing/quote', {
      planId,
      billingTermId: termId,
      amount,
    });
  }

  /** From top-up credits, on the seller's tap: the plan is on at once. */
  payFromCredits(paymentId: string): Promise<PlanPayment> {
    return this.api.post<PlanPayment>('/billing/purchase', { paymentId, method: 'balance' });
  }

  quoteUpgrade(planId: string, termId: string, amount: number): Promise<PlanPayment> {
    return this.api.post<PlanPayment>('/billing/upgrade/quote', {
      planId,
      billingTermId: termId,
      amount,
    });
  }

  upgradeFromCredits(paymentId: string): Promise<PlanPayment> {
    return this.api.post<PlanPayment>('/billing/upgrade/confirm', { paymentId, method: 'balance' });
  }

  scheduleDowngrade(planId: string): Promise<unknown> {
    return this.api.post('/billing/downgrade/schedule', { planId });
  }

  cancellation(): Promise<Cancellation> {
    return this.api.get<Cancellation>('/billing/cancellation');
  }

  /** E-09: the subscription stops at the period's end (LIF-01); nothing changes before it. */
  stopAtEnd(): Promise<unknown> {
    return this.api.post('/billing/cancel', {});
  }

  undoStop(): Promise<unknown> {
    return this.api.post('/billing/cancel/undo', {});
  }

  quoteTopUp(amount: number): Promise<PlanPayment> {
    return this.api.post<PlanPayment>('/balance/top-up/quote', { amount });
  }

  /** The payment page opened as the web opens it, so its window (the countdown) starts; the app then draws it itself. */
  openPage(paymentId: string, topUp: boolean, from: PageFrom): Promise<{ url: string }> {
    return this.api.post<{ url: string }>(
      topUp
        ? `/balance/top-up/${encodeURIComponent(paymentId)}/page`
        : `/billing/payments/${encodeURIComponent(paymentId)}/page`,
      { from },
    );
  }

  payView(paymentId: string, topUp: boolean): Promise<PayView> {
    return this.api.get<PayView>(payPath(paymentId, topUp));
  }

  pay(paymentId: string, topUp: boolean, typed: PayTyped): Promise<PayView> {
    return this.api.post<PayView>(payPath(paymentId, topUp), typed);
  }

  /** BIL-19: a request nothing was sent for, closed; nothing is charged. */
  cancelPayment(paymentId: string, topUp: boolean): Promise<unknown> {
    return this.api.post(
      topUp
        ? `/balance/top-up/${encodeURIComponent(paymentId)}/cancel`
        : `/billing/payments/${encodeURIComponent(paymentId)}/cancel`,
      {},
    );
  }

  invoices(): Promise<Invoice[]> {
    return this.api.get<Invoice[]>('/billing/invoices');
  }

  usage(): Promise<UsageView> {
    return this.api.get<UsageView>('/usage');
  }

  addons(): Promise<AddonOffer[]> {
    return this.api.get<AddonOffer[]>('/addons');
  }

  quoteAddon(addonId: string, quantity: number, amount: number): Promise<AddonQuote> {
    return this.api.post<AddonQuote>('/addons/quote', { addonId, quantity, amount, renews: true });
  }

  addonFromCredits(paymentId: string): Promise<unknown> {
    return this.api.post('/addons/purchase', { paymentId, method: 'balance' });
  }
}

function payPath(paymentId: string, topUp: boolean): string {
  const id = encodeURIComponent(paymentId);
  return topUp ? `/balance/top-up/${id}/pay` : `/billing/payments/${id}/pay`;
}
