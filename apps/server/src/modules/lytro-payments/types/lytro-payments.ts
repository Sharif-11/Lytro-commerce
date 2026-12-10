import type {
  AccountMethod,
  GatewayResult,
  PaymentMethod,
  PaymentMethodKind,
  PaymentSessionState,
  PaymentWay,
  PlanPaymentKind,
} from '@lytronix/validators';
import type { ShopperPaymentMethod } from '../../payment-methods/types/payment-methods';
import type { PaymentPageSession } from '../../payment-sessions/types/payment-sessions';

/** ADM-10: Lytro's own checkout for a method, never its keys. */
export interface LytroGatewayView {
  connected: boolean;
  /** The keys are saved but no longer open, so they must be entered again. */
  unreadable: boolean;
  sandbox: boolean;
  number: string | null;
}

/** OPERATOR-CONSOLE-DESIGN §10: one method shops may pay Lytro by. */
export interface LytroPaymentMethodView {
  method: AccountMethod;
  kind: PaymentMethodKind;
  enabled: boolean;
  way: PaymentWay;
  ways: PaymentWay[];
  /** Null where the method has no checkout. */
  gateway: LytroGatewayView | null;
}

export interface LytroBankAccount {
  id: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  branch: string | null;
  routingNumber: string | null;
  swiftCode: string | null;
  instructions: string | null;
  enabled: boolean;
  displayOrder: number;
  createdAt: Date;
}

export interface LytroPaymentMethodsView {
  methods: LytroPaymentMethodView[];
  bankAccounts: LytroBankAccount[];
}

/** WAL-13: what a test of the connection found: bKash's code, never its words. */
export interface LytroGatewayTest {
  ok: boolean;
  code: string | null;
}

/**
 * SELLER-APP-DESIGN §7f (G-40…G-56): the payment page as the seller app draws it natively -- the page's own session for a
 * payment to Lytro, without what only a shopper's page has (the shop, the order, a return address).
 */
export interface LytroPayView {
  paymentId: string;
  kind: PlanPaymentKind;
  /** What is being paid for, in the request's language: "Starter · 1 মাস", "টপ-আপ". */
  label: string;
  amount: string;
  state: PaymentSessionState;
  /** The page's window: the countdown on the Send Money screens. */
  expiresAt: Date;
  method: PaymentMethod | null;
  /** The methods on now, each with its console way and Lytro's account. */
  methods: ShopperPaymentMethod[];
  listenerOnline: boolean;
  idChangesLeft: number;
  gatewayResult: GatewayResult | null;
  submitted: PaymentPageSession['submitted'];
  rejected: { note: string | null } | null;
  review: PaymentPageSession['review'];
  trust: NonNullable<PaymentPageSession['trust']> | null;
  /** The web page itself, for a way the app hands over to (bKash's own checkout); null until it is opened. */
  pageUrl: string | null;
}
