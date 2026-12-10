import type { ApiClient } from '@lytronix/api-client';
import type { CourierConnection } from '../couriers/model';
import type { FraudRule } from './rules';

/**
 * The calls the dashboard's Settings › Fake order check makes (apps/dashboard/src/api/fraud.ts, couriers.ts,
 * balance.ts), through the app's session: the rule (fraud:read, changed with fraud:manage), whether Steadfast is
 * connected (who may see couriers), and what a check costs (balance:read).
 */
export class FraudRuleApi {
  constructor(private readonly api: ApiClient) {}

  /** GET /fraud-checks/rule (FRD-05). */
  rule(): Promise<FraudRule> {
    return this.api.get<FraudRule>('/fraud-checks/rule');
  }

  /** PUT /fraud-checks/rule (FRD-05, fraud:manage). */
  save(rule: FraudRule): Promise<FraudRule> {
    return this.api.put<FraudRule>('/fraud-checks/rule', rule);
  }

  /** GET /couriers/connections (CRR-03): only whether Steadfast is among them is read here. */
  connections(): Promise<CourierConnection[]> {
    return this.api
      .get<{ connections: CourierConnection[] }>('/couriers/connections')
      .then((found) => found.connections);
  }

  /** GET /balance/current-rates: the fake-order check's own price among Lytro's. */
  rates(): Promise<{ key: string; value: string }[]> {
    return this.api.get<{ key: string; value: string }[]>('/balance/current-rates');
  }
}
