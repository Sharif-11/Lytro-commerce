/** One order as the app sends it, and the Idempotency-Key it goes with. */
export interface OrderAttempt {
  sent: string;
  key: string;
}

/**
 * POST /orders runs once per Idempotency-Key (ORD-01, D4-8). Sending the same order again, after a lost answer or an
 * error the seller fixed elsewhere, keeps its key, so it is never made twice; an order the seller changed gets a new
 * one, because the server refuses a key reused with a different body.
 */
export function attemptFor(
  previous: OrderAttempt | null,
  sent: string,
  newKey: () => string,
): OrderAttempt {
  return previous !== null && previous.sent === sent ? previous : { sent, key: newKey() };
}
