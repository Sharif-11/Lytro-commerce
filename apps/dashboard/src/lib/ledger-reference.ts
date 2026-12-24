/** What a ledger entry's free-form `reference` can point at (apps/server BalanceService writes these). */
export interface LedgerReference {
  orderId?: string;
  productId?: string;
  planPaymentId?: string;
  reason?: string;
  /** An order's fair-use charge (PAYG-FAIR-USE-PLAN PF-2): `phone` or `confirm`. */
  step?: string;
  fromTenantId?: string;
  toTenantId?: string;
  /** FACEBOOK-CONNECT-PLAN FC-81: what an `ai` charge was for (`facebook_import`), and that import. */
  kind?: string;
  runId?: string;
  /** OVER-QUOTA-ORDERS-DESIGN: an unlocked order's number, a renewal fee's limit key, and the MB a storage charge took. */
  orderNumber?: string;
  key?: string;
  mb?: number;
}

function stringField(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  return typeof value === 'string' ? value : undefined;
}

function numberField(record: Record<string, unknown>, key: string): number | undefined {
  const value = record[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** Reads the known string fields off an entry's reference; anything else is ignored, never thrown on. */
export function readLedgerReference(reference: unknown): LedgerReference {
  if (typeof reference !== 'object' || reference === null) return {};
  const record = reference as Record<string, unknown>;
  return {
    orderId: stringField(record, 'orderId'),
    productId: stringField(record, 'productId'),
    planPaymentId: stringField(record, 'planPaymentId'),
    reason: stringField(record, 'reason'),
    step: stringField(record, 'step'),
    fromTenantId: stringField(record, 'fromTenantId'),
    toTenantId: stringField(record, 'toTenantId'),
    kind: stringField(record, 'kind'),
    runId: stringField(record, 'runId'),
    orderNumber: stringField(record, 'orderNumber'),
    key: stringField(record, 'key'),
    mb: numberField(record, 'mb'),
  };
}
