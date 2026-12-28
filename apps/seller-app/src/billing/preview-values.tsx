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
import { credits, feeRatesOf, type PayScreen } from './rules';
import type { PlanPriceOption, UsageFigure } from './model';
import { UsageBody } from './screens/extras';
import { BillingBody } from './screens/billing';
import { PayBody } from './screens/pay';
import { cardsOf, PlansBody, TakeSheet, type PlanCardView } from './screens/plans';
import { SendMoneyPage } from './screens/send-money';
import { ow } from '../over-quota/words';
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

/**
 * G-01's history (the sketch's rows, in the web's own row words): OVER-QUOTA-ORDERS-DESIGN's three unlocks of November's
 * locked orders (1,000 credits each) where the order and product fees were, so 11,795 stays.
 */
const ENTRIES: LedgerEntry[] = [
  entry(8, 'sms', '-0.55', '2026-12-21T06:01:00Z'),
  entry(7, 'extraction', '-0.50', '2026-12-21T05:40:00Z'),
  entry(6, 'quota_unlock', '-10.00', '2026-12-20T12:40:00Z', {
    reference: { orderNumber: '261130-0007' },
  }),
  entry(5, 'quota_unlock', '-10.00', '2026-12-20T12:39:00Z', {
    reference: { orderNumber: '261130-0006' },
  }),
  entry(4, 'quota_unlock', '-10.00', '2026-12-10T06:05:00Z', {
    reference: { orderNumber: '261128-0004' },
  }),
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
  entry(9, 'adjustment', '-17.95', '2027-01-06T18:00:00Z', {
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
    // OVER-QUOTA-ORDERS-DESIGN decision 16: the current Basic, 5 orders a month, 10 products, 1 seat, 50 MB, no fees.
    limits: { orders_handled_monthly: 5, products: 10, staff: 1, storage_mb: 50 },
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

/** G-12's rates (GET /rates): an unlock, a product, an MB and a seat past the plan, SMS and a message read. */
const RATES = feeRatesOf([
  { key: 'quota_unlock', value: '10.00' },
  { key: 'over_limit_product', value: '2.50' },
  { key: 'storage_per_mb', value: '0.50' },
  { key: 'over_limit_seat', value: '49.00' },
  { key: 'sms_per_unit', value: '0.55' },
  { key: 'ai_extraction', value: '0.50' },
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

/**
 * OVER-QUOTA-ORDERS-DESIGN's Basic with what a shop holds past it (`oqDown`, `oqRenew`): 15 products and 80 MB against
 * its 10 and 50 MB, 5 products and 30 MB extra: 1,250 + 1,500 = 2,750 credits a month. Covered by 4,350 top-up credits
 * (decision 23: never the plan's own), the plan's price alone; short (1,240, or none), one payment of ৳177 (৳28 of it
 * for the extra).
 */
function extraOf(covered: boolean, credits: string): NonNullable<PlanPriceOption['overLimit']> {
  return {
    months: 1,
    lines: [
      { key: 'products', extra: 5, amount: '12.50' },
      { key: 'storage_mb', extra: 30, amount: '15.00' },
    ],
    total: '27.50',
    payTaka: covered ? '0.00' : '28.00',
    // Decision 23: the top-up credits the shop holds, the only ones that may pay the fee.
    credits,
  };
}

const STARTER_SHOP: PlanPriceOption[] = [
  {
    planId: 'basic',
    planName: 'বেসিক',
    move: 'downgrade',
    price: '149',
    amount: null,
    credit: null,
    blockedBy: null,
  },
  {
    planId: 'starter',
    planName: 'Starter',
    move: 'renewal',
    price: '349',
    amount: '349',
    credit: null,
    blockedBy: null,
  },
  {
    planId: 'growth',
    planName: 'Growth',
    move: 'upgrade',
    price: '649',
    amount: '320',
    credit: '329',
    blockedBy: null,
  },
];

/** The over-quota sketch's plan screens: OQ-D1…OQ-D3 (a Starter shop, Basic smaller), OQ-R1, OQ-R2, OQ-T1 (the sheet). */
export const OQ_PLAN_PREVIEWS = ['OQ-D1', 'OQ-D2', 'OQ-D3', 'OQ-R1', 'OQ-R2', 'OQ-T1'] as const;
export type OqPlanPreviewId = (typeof OQ_PLAN_PREVIEWS)[number];

/**
 * OQ-D1…OQ-D3: the plans of a Starter shop holding 15 products, 80 MB and 1 seat, its period ending on 9 December:
 * Basic's button on, what stays extra (from the credits, or Basic's payment of ৳177), or (OQ-D2, 10 products and 48 MB)
 * that it all fits. OQ-R1, OQ-R2: Basic's renewal with the extra (from Home's "৳149-এ রিনিউ"); OQ-T1: the first plan after
 * a trial with no credits.
 */
export function OqPlansPreview(props: { id: OqPlanPreviewId }): React.JSX.Element {
  const down = props.id.startsWith('OQ-D');
  const fits = props.id === 'OQ-D2';
  const covered = props.id === 'OQ-D1' || props.id === 'OQ-R1';
  // The top-up credits (decision 23): 4,350 cover the extra; 1,240 don't; the trial's first plan has none.
  const have = props.id === 'OQ-T1' ? '0.00' : covered ? '43.50' : '12.40';
  const prices = STARTER_SHOP.map((option) =>
    option.move === 'downgrade'
      ? { ...option, overLimit: fits ? null : extraOf(covered, have) }
      : option,
  );
  const sheet: PlanCardView | null = down
    ? null
    : {
        plan: PLANS[0] as Plan,
        option: {
          planId: 'basic',
          planName: 'বেসিক',
          move: props.id === 'OQ-T1' ? 'purchase' : 'renewal',
          price: '149',
          amount: covered ? '149' : '177',
          credit: null,
          blockedBy: null,
          overLimit: extraOf(covered, have),
        },
        monthlyPrice: '149',
      };
  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <PreviewBar title="প্ল্যান" />
      {down ? (
        <PlansBody
          state="active"
          planName="Starter"
          termLabel="১ মাস"
          periodEnd="2026-12-09T06:00:00.000Z"
          terms={[]}
          termId="m1"
          cards={cardsOf(PLANS, prices, prices, 1)}
          held={
            fits
              ? { products: 10, storageMb: 48, staff: 1 }
              : { products: 15, storageMb: 80, staff: 1 }
          }
          manage
          now={NOW}
          onTerm={nothing}
          onAct={nothing}
        />
      ) : (
        <PlansBody
          state={props.id === 'OQ-T1' ? 'trial' : 'active'}
          planName="বেসিক"
          termLabel="১ মাস"
          periodEnd="2027-01-03T06:00:00.000Z"
          terms={TERMS}
          termId="m1"
          cards={cardsOf(PLANS, PRICES, PRICES, 1)}
          manage
          now={NOW}
          onTerm={nothing}
          onAct={nothing}
        />
      )}
      {sheet ? (
        <TakeSheet
          card={sheet}
          term={{ ...TERMS[0], labelBn: '১ মাস' } as BillingTerm}
          balance={{ ...BALANCE, amount: have, prepaid: '0' }}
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

const MB = 1024 * 1024;

/**
 * G-12 with the sketch's values: Basic's month, 4 of 5 orders, 8 of 10 products, 36 of 50 MB, and what each job costs
 * past the plan (OVER-QUOTA-ORDERS-DESIGN decisions 16, 18, 22): no order fee, no Listener fee. OQ-U1, OQ-U2: the same
 * with the auto-unlock switch under the orders meter, off and on (OQ-8).
 */
export function UsagePreview(props: { auto?: 'off' | 'on' }): React.JSX.Element {
  const metrics: UsageFigure[] = [
    { metric: 'orders_monthly', used: 4, limit: 5, unit: 'count', perCycle: true },
    { metric: 'products', used: 8, limit: 10, unit: 'count', perCycle: false },
    { metric: 'storage', used: 36 * MB, limit: 50 * MB, unit: 'bytes', perCycle: false },
  ];
  return (
    <UsageBody
      planName="বেসিক"
      usageFees
      from={null}
      to={null}
      metrics={metrics}
      rates={RATES}
      autoUnlock={
        props.auto
          ? {
              on: props.auto === 'on',
              sub:
                props.auto === 'on' ? ow('autoOn', { credits: credits('10.00') }) : ow('autoOff'),
              onChange: nothing,
            }
          : null
      }
      onAddons={nothing}
    />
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
