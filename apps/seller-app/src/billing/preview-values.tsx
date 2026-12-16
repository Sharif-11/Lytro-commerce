import { View } from 'react-native';
import { AppBar } from '../hub/ui/kit';
import { color } from '../ui/theme';
import type {
  Balance,
  BillingPayment,
  BillingTerm,
  LedgerEntry,
  PayMethod,
  PayView,
  Plan,
} from './model';
import { feeRatesOf, type PayScreen } from './rules';
import { BillingBody } from './screens/billing';
import { PayBody } from './screens/pay';
import { cardsOf, PlansBody, TakeSheet } from './screens/plans';
import { SendMoneyPage } from './screens/send-money';
import { TopUpSheet, WalletBody } from './screens/wallet';

const nothing = (): void => undefined;
const later = (): Promise<void> => Promise.resolve();

/** The sketch's moment: 10:42 in Dhaka, after G-01's newest row ("21 ডিসে. 12:01"). */
const NOW = new Date('2026-12-23T04:42:00.000Z');
const at = (iso: string): string => new Date(iso).toISOString();

const BALANCE: Balance = {
  amount: '117.95',
  prepaid: '17.95',
  held: '0',
  frozen: false,
  topUpMin: 10,
  topUpMax: 2000,
};

const TOP_UP_CHECKING: BillingPayment = payment('t1', 'top_up', '500', 'checking', {
  method: 'bkash',
});

function payment(
  id: string,
  kind: BillingPayment['kind'],
  amount: string,
  state: BillingPayment['state'],
  extra: Partial<BillingPayment> = {},
): BillingPayment {
  return {
    id,
    kind,
    planId: null,
    billingTermId: null,
    amount,
    state,
    method: null,
    transactionId: null,
    senderNumber: null,
    quotedAt: NOW.toISOString(),
    planName: null,
    billingTerm: null,
    invoice: null,
    addons: [],
    earlierShop: false,
    ...extra,
  };
}

function entry(
  id: number,
  type: string,
  amount: string,
  when: string,
  extra: Partial<LedgerEntry> = {},
): LedgerEntry {
  return {
    id,
    type,
    amount,
    units: null,
    rateUsed: null,
    reference: null,
    balanceAfter: '0',
    createdAt: at(when),
    ...extra,
  };
}

/** G-01's history (the sketch's six rows, in the web's own row words). */
const ENTRIES: LedgerEntry[] = [
  entry(6, 'sms', '-0.55', '2026-12-21T06:01:00Z'),
  entry(5, 'extraction', '-0.50', '2026-12-21T05:40:00Z'),
  entry(4, 'order_fee', '-27.75', '2026-12-20T12:40:00Z'),
  entry(3, 'product_fee', '-10.00', '2026-12-10T06:05:00Z'),
  entry(2, 'top_up', '50.00', '2026-12-03T04:12:00Z', {
    reference: { kind: 'plan_credit', planPaymentId: 'b1' },
  }),
  entry(1, 'top_up', '50.00', '2026-11-25T10:10:00Z', { reference: { planPaymentId: 't0' } }),
];

const HISTORY_PAYMENTS: BillingPayment[] = [
  TOP_UP_CHECKING,
  payment('b1', 'purchase', '149', 'paid', { planName: 'বেসিক', method: 'nagad' }),
  payment('t0', 'top_up', '50', 'paid', { method: 'bkash' }),
];

/** PL-04's (G-02's) history: Basic not renewed, its 1,795 prepaid credits cancelled at midnight on 7 January. */
const CANCELLED: LedgerEntry[] = [
  entry(7, 'adjustment', '-17.95', '2027-01-06T18:00:00Z', {
    reference: { kind: 'prepaid_cancelled' },
  }),
  ...ENTRIES,
];

/**
 * G-01 with the sketch's values: 11,795 credits, a ৳500 top-up being checked. `cancelled`: PL-04 (G-02), Basic not
 * renewed, the shop read-only and its prepaid credits gone.
 */
export function WalletPreview(props: { topUp?: boolean; cancelled?: boolean }): React.JSX.Element {
  const cancelled = props.cancelled === true;
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <WalletBody
        balance={cancelled ? { ...BALANCE, amount: '0', prepaid: '0' } : BALANCE}
        state={cancelled ? 'read_only' : 'active'}
        planName="বেসিক"
        payments={
          cancelled
            ? HISTORY_PAYMENTS.filter((each) => each.state !== 'checking')
            : HISTORY_PAYMENTS
        }
        entries={cancelled ? CANCELLED : ENTRIES}
        hasMore={false}
        // G-02's day: the 8th, so the cancel on the 7th reads "7 জানু. 00:00".
        now={cancelled ? new Date('2027-01-08T04:42:00.000Z') : NOW}
        onMenu={nothing}
        onTopUp={nothing}
        onPlans={nothing}
        onPayment={nothing}
        onMore={nothing}
      />
      {props.topUp ? (
        <TopUpSheet
          open
          balance={BALANCE}
          wallets={['bkash', 'nagad']}
          onClose={nothing}
          onPay={later}
        />
      ) : null}
    </View>
  );
}

const TERMS: BillingTerm[] = [
  { id: 'm1', labelBn: '1 মাস', labelEn: '1 month', months: 1, visible: true, displayOrder: 0 },
  { id: 'm3', labelBn: '3 মাস', labelEn: '3 months', months: 3, visible: true, displayOrder: 1 },
  { id: 'm6', labelBn: '6 মাস', labelEn: '6 months', months: 6, visible: true, displayOrder: 2 },
];

const PLANS: Plan[] = [
  {
    id: 'basic',
    name: 'বেসিক',
    description: null,
    rank: 1,
    forSale: true,
    limits: {},
    features: { usage_fees: true },
    platformFee: '99',
  },
  {
    id: 'starter',
    name: 'Starter',
    description: null,
    rank: 2,
    forSale: true,
    limits: { orders_handled_monthly: 300, products: 150, staff: 2, storage_mb: 2048 },
  },
  {
    id: 'growth',
    name: 'Growth',
    description: null,
    rank: 3,
    forSale: true,
    limits: { orders_handled_monthly: 1000, products: 1000 },
    features: { custom_domain: true },
  },
];

const PRICES = [
  {
    planId: 'basic',
    planName: 'বেসিক',
    move: 'purchase' as const,
    price: '149',
    amount: '149',
    credit: null,
    blockedBy: null,
  },
  {
    planId: 'starter',
    planName: 'Starter',
    move: 'purchase' as const,
    price: '349',
    amount: '349',
    credit: null,
    blockedBy: null,
  },
  {
    planId: 'growth',
    planName: 'Growth',
    move: 'purchase' as const,
    price: '649',
    amount: '649',
    credit: null,
    blockedBy: null,
  },
];

const RATES = feeRatesOf([
  { key: 'payg_order_fee_pct', value: '1.5' },
  { key: 'payg_order_fee_min', value: '20' },
  { key: 'payg_product_fee', value: '10' },
]);

/** G-05 (and G-06 over it) with the sketch's values: the trial's 6 days, Basic first at ৳149 (Pro, below the fold, left out). */
export function PlansPreview(props: { take?: boolean }): React.JSX.Element {
  const cards = cardsOf(PLANS, PRICES, PRICES, 1);
  const basic = cards[0];
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <PreviewBar title="প্ল্যান" />
      <PlansBody
        state="trial"
        planName={null}
        termLabel=""
        periodEnd={new Date(NOW.getTime() + 6 * 24 * 3600 * 1000 - 60_000).toISOString()}
        terms={TERMS}
        termId="m1"
        cards={cards}
        rates={RATES}
        manage
        now={NOW}
        onTerm={nothing}
        onAct={nothing}
      />
      {props.take && basic ? (
        <TakeSheet
          card={basic}
          term={{ ...TERMS[0], labelBn: '১ মাস' } as BillingTerm}
          balance={{ ...BALANCE, amount: '0', prepaid: '0' }}
          wallets={['bkash', 'nagad']}
          onClose={nothing}
          onAmountChanged={nothing}
          onCredits={later}
          onWallet={later}
        />
      ) : null}
    </View>
  );
}

/** G-09 with the sketch's values: Basic on at its TrxID and being checked, its 5,000 credits after the check. */
export function BillingPreview(): React.JSX.Element {
  const trusted = payment('p2', 'purchase', '149', 'checking', {
    planId: 'basic',
    planName: 'বেসিক',
    billingTerm: { labelBn: '১ মাস', labelEn: '1 month', months: 1 },
    method: 'nagad',
    transactionId: 'NG7H2Q9K',
    trustedAt: NOW.toISOString(),
  });
  const paid = payment('p1', 'renewal', '149', 'paid', {
    planId: 'basic',
    planName: 'বেসিক',
    billingTerm: { labelBn: '১ মাস', labelEn: '1 month', months: 1 },
    method: 'bkash',
    invoice: { id: 'i1', number: 42 },
    quotedAt: '2026-11-21T04:00:00Z',
  });
  return (
    <BillingBody
      state="active"
      planName="বেসিক"
      termLabel="মাসিক"
      periodEnd="2027-01-21T04:00:00Z"
      payments={[trusted, paid]}
      creditOf={(each) => (each.id === 'p2' ? '50.00' : null)}
      manage={false}
      cancelledAt={null}
      hasMore={false}
      now={NOW}
      onMore={nothing}
      onPayment={nothing}
      onRenew={nothing}
      onPlans={nothing}
      onStop={nothing}
      onUndo={nothing}
    />
  );
}

const LYTRO_NO = '01811223344';

const METHODS: PayMethod[] = [
  {
    method: 'bkash',
    kind: 'wallet',
    way: 'automated',
    accountName: 'Lytro',
    number: LYTRO_NO,
    bank: null,
  },
  {
    method: 'nagad',
    kind: 'wallet',
    way: 'listener',
    accountName: 'Lytro',
    number: LYTRO_NO,
    bank: null,
  },
  {
    method: 'bank',
    kind: 'bank',
    way: 'manual',
    accountName: 'Lytronix Ltd',
    number: null,
    bank: {
      bankName: 'BRAC Bank',
      accountNumber: '1501204567890001',
      branch: 'গুলশান',
      routingNumber: '060261726',
      swiftCode: 'BRAKBDDH',
      instructions: null,
    },
  },
];

/** The sample: a shop renewing Starter for a month, ৳349 (live today, so the flow doesn't wait on Basic). */
function payView(extra: Partial<PayView> = {}): PayView {
  return {
    paymentId: 'pay',
    kind: 'renewal',
    label: 'Starter · 1 মাস',
    amount: '349',
    state: 'awaiting_payment',
    expiresAt: new Date(NOW.getTime() + (29 * 60 + 40) * 1000).toISOString(),
    method: null,
    methods: METHODS,
    listenerOnline: true,
    idChangesLeft: 3,
    gatewayResult: null,
    submitted: null,
    rejected: null,
    review: null,
    trust: null,
    pageUrl: null,
    ...extra,
  };
}

/** G-40, G-48, G-50 with the sketch's values. */
export function PayPreview(props: { screen: PayScreen }): React.JSX.Element {
  const sent = {
    method: 'nagad',
    transactionId: 'NG7H2Q9K',
    senderNumber: '01711234567',
    submittedAt: new Date(NOW.getTime() - 4000).toISOString(),
  };
  const view =
    props.screen === 'pick'
      ? payView()
      : props.screen === 'checking'
        ? payView({ state: 'checking', method: 'nagad', submitted: sent })
        : payView({
            state: 'checking',
            method: 'nagad',
            label: 'Starter',
            submitted: sent,
            trust: { what: 'plan', on: true, until: '2027-01-08T04:00:00Z', waits: null },
          });
  return (
    <PayBody
      view={view}
      screen={props.screen}
      now={NOW}
      until={null}
      creditNote={props.screen === 'trusted' ? { plan: 'বেসিক', credit: '50.00' } : null}
      onPick={nothing}
      onHand={nothing}
      onSelf={nothing}
      onRetry={nothing}
      onHome={nothing}
      onBilling={nothing}
      onAgain={nothing}
      onBack={nothing}
    />
  );
}

/** G-46 (Nagad), G-46b (bKash) and G-56 (bank), the web payment page's Send Money, with the sketch's values. */
export function SendMoneyPreview(props: { method: 'nagad' | 'bkash' | 'bank' }): React.JSX.Element {
  const method = METHODS.find((each) => each.method === props.method) ?? METHODS[0];
  const view = payView();
  return (
    <SendMoneyPage
      method={method as PayMethod}
      amount={view.amount}
      expiresAt={view.expiresAt}
      now={NOW}
      typed={{ transactionId: '', senderNumber: '' }}
      problem={null}
      busy={false}
      onTyped={nothing}
      onVerify={nothing}
      onBack={nothing}
      onClose={nothing}
      onCopy={nothing}
    />
  );
}

/** A plain bar for a body drawn without its screen (`pageBar`). */
function PreviewBar(props: { title: string }): React.JSX.Element {
  return <AppBar title={props.title} onBack={nothing} />;
}
