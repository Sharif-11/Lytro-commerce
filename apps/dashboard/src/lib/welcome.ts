import type { MeTenant } from '@/types/me';

// ONBOARDING-FLOW-DESIGN §7.6 (the owner, 2026-12-02): shop first, then the logo, then add.

/** How long the shop may take to draw in the tour before the seller goes on to the product form instead. */
export const WELCOME_LOAD_MS = 10_000;

/**
 * Whether a shop takes the tour: its owner, while it still shows its sample products, on its Lytro address (the frame
 * is the same site as the dashboard; a shop whose own domain already serves goes to the product form, as before).
 */
export function takesWelcome(
  isOwner: boolean,
  tenant: Pick<MeTenant, 'sampleProducts' | 'ownDomain'>,
): boolean {
  return isOwner && tenant.sampleProducts === true && tenant.ownDomain === null;
}
