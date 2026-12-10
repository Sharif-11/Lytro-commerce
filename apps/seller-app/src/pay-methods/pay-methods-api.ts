import type { ApiClient } from '@lytronix/api-client';
import type {
  AccountMethod,
  CodeIssued,
  GatewayKeysInput,
  GatewayTest,
  ListenerPhones,
  PaymentMethodInput,
  PaymentMethodsView,
  PaymentWay,
  RateValue,
} from './model';

/**
 * The dashboard's calls for Settings > Payment methods (apps/dashboard/src/api/payment-methods.ts, identities.ts) and
 * what the page reads beside them (the fees, the listener phones). Reading needs wallets:read; every change is the
 * owner's alone (WAL-07). Most writes answer with the methods as they now are.
 */
export class PayMethodsApi {
  constructor(private readonly api: ApiClient) {}

  view(): Promise<PaymentMethodsView> {
    return this.api.get<PaymentMethodsView>('/payment-methods');
  }

  /** PUT /payment-methods/:method: one method's whole list of accounts, and whether it is on. */
  save(method: AccountMethod, input: PaymentMethodInput): Promise<PaymentMethodsView> {
    return this.api.put<PaymentMethodsView>(`/payment-methods/${method}`, input);
  }

  /** PUT /payment-methods/:method/way: how the shop takes this method's money (PAY-06). */
  way(method: AccountMethod, way: PaymentWay): Promise<PaymentMethodsView> {
    return this.api.put<PaymentMethodsView>(`/payment-methods/${method}/way`, { way });
  }

  /** PUT …/accounts/:id/gateway: all four keys, sealed and never shown again (WAL-09). */
  saveKeys(accountId: string, input: GatewayKeysInput): Promise<{ ok: true }> {
    return this.api.put<{ ok: true }>(
      `/payment-methods/accounts/${encodeURIComponent(accountId)}/gateway`,
      input,
    );
  }

  removeKeys(accountId: string): Promise<{ ok: true }> {
    return this.api.delete<{ ok: true }>(
      `/payment-methods/accounts/${encodeURIComponent(accountId)}/gateway`,
    );
  }

  /** POST …/gateway/test: bKash allows two such calls an hour (WAL-13). */
  testKeys(accountId: string): Promise<GatewayTest> {
    return this.api.post<GatewayTest>(
      `/payment-methods/accounts/${encodeURIComponent(accountId)}/gateway/test`,
    );
  }

  /** POST …/automated: this account takes the method's automated payments (WAL-10). */
  selectAutomated(accountId: string): Promise<PaymentMethodsView> {
    return this.api.post<PaymentMethodsView>(
      `/payment-methods/accounts/${encodeURIComponent(accountId)}/automated`,
    );
  }

  /** The platform's current fees (RAT-15, RAT-16), for the ways' lines. */
  rates(): Promise<RateValue[]> {
    return this.api.get<RateValue[]>('/balance/current-rates');
  }

  /** The listener phones that work now (LSN-03). */
  listenerPhones(): Promise<ListenerPhones> {
    return this.api.get<ListenerPhones>('/listener/devices');
  }

  /** AUTH-26: a code to the phone being added (`+8801…`). */
  requestPhoneCode(phone: string): Promise<CodeIssued> {
    return this.api.post<CodeIssued>('/me/identities/code', { kind: 'phone', value: phone });
  }

  /** The code checked and the phone added; a number on another account is refused with 409 (conflict). */
  verifyPhone(phone: string, code: string): Promise<{ attached: true }> {
    return this.api.post<{ attached: true }>('/me/identities/verify', {
      kind: 'phone',
      value: phone,
      code,
    });
  }
}
