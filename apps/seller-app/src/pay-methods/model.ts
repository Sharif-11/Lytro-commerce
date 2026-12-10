/**
 * Payment methods as the server answers them (apps/server/src/modules/payment-methods/types/payment-methods.ts; the
 * dashboard's types/payment-methods.ts), WAL-01…WAL-21. Enums are their string values, as the rest of the app keeps them.
 */

/** A method a shop keeps accounts for (never cash or cash on delivery). */
export type AccountMethod = 'bkash' | 'nagad' | 'rocket' | 'upay' | 'bank';
export type MethodKind = 'wallet' | 'bank';
export type WalletType = 'personal' | 'agent' | 'merchant';
export type PaymentWay = 'automated' | 'listener' | 'manual';

/** `PaymentAccountView` (WAL-01, WAL-14). */
export interface PaymentAccount {
  id: string;
  accountName: string;
  number: string | null;
  accountType: WalletType | null;
  note: string | null;
  bankName: string | null;
  accountNumber: string | null;
  branch: string | null;
  routingNumber: string | null;
  swiftCode: string | null;
  instructions: string | null;
  active: boolean;
  /** WAL-09, WAL-12: never the keys themselves. */
  hasCredentials: boolean;
  credentialsUnreadable: boolean;
  sandbox: boolean;
  automated: boolean;
}

/** One method: whether it is on, how its money is taken and the ways it can be, and its accounts in the shop's order. */
export interface PaymentMethodRow {
  method: AccountMethod;
  kind: MethodKind;
  enabled: boolean;
  levels: string[];
  way: PaymentWay;
  ways: PaymentWay[];
  accounts: PaymentAccount[];
  /** WAL-18, D8-65: Lytro is retiring this type; it keeps working for this shop until it is removed. */
  retiring?: boolean;
}

/** GET /payment-methods. */
export interface PaymentMethodsView {
  methods: PaymentMethodRow[];
  ownerPhoneVerified: boolean;
}

/** An account as the server takes it back (paymentMethodSchemaFor): a wallet's or a bank's. */
export interface WalletAccountInput {
  id?: string;
  accountName: string;
  number: string;
  accountType: WalletType;
  note?: string;
  active?: boolean;
}

export interface BankAccountInput {
  id?: string;
  accountName: string;
  bankName: string;
  accountNumber: string;
  branch?: string;
  routingNumber?: string;
  swiftCode?: string;
  instructions?: string;
  active?: boolean;
}

export type PaymentAccountInput = WalletAccountInput | BankAccountInput;

/** PUT /payment-methods/:method: the method's whole list of accounts, and whether it is on. */
export interface PaymentMethodInput {
  enabled: boolean;
  accounts: PaymentAccountInput[];
}

/** PUT /payment-methods/accounts/:id/gateway: all four keys, sealed and never shown again (WAL-09). */
export interface GatewayKeysInput {
  appKey: string;
  appSecret: string;
  username: string;
  password: string;
  sandbox: boolean;
}

/** WAL-13: what a test of the connection found: the gateway's refusal as a code, never its words. */
export interface GatewayTest {
  ok: boolean;
  code: string | null;
}

/** POST /me/identities/code's answer. */
export interface CodeIssued {
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

/** GET /listener/devices, as far as this page reads it: how many listener phones work now. */
export interface ListenerPhones {
  active: number;
}

/** GET /balance/current-rates: one of Lytro's prices, by its key. */
export interface RateValue {
  key: string;
  value: string;
}
