import { ApiKeyPurpose } from '@lytronix/validators';
import type { UnnamedAddOns } from '../../orders/services/order-pricing';
import type { AuthenticatedKey } from '../types/public-api';

/**
 * MNU-02 (the owner, 2026-12-21): what an add-on group a shopper's item does not name takes, for its estimate and its
 * order alike. On the Lytro storefront nothing: a shopper there pays only for what they ticked. A key the shop made for
 * its own site keeps the group's defaults, as its documentation says.
 */
export function unnamedAddOnsFor(
  key: Pick<AuthenticatedKey, 'purpose'> | undefined,
): UnnamedAddOns {
  return key?.purpose === ApiKeyPurpose.Storefront ? 'none' : 'defaults';
}
